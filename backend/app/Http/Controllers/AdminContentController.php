<?php

namespace App\Http\Controllers;

use App\Models\Announcement;
use App\Models\AuditLog;
use App\Models\ContentReview;
use App\Models\DhikrItem;
use App\Models\Hadith;
use App\Models\User;
use App\Models\VirtueRule;
use App\Services\AuditLogger;
use App\Services\ContentPublicationGate;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Content workflow for editors, reviewers and admins. Every change is audited. */
class AdminContentController extends Controller
{
    private const ENTITIES = ['hadith' => Hadith::class, 'item' => DhikrItem::class, 'rule' => VirtueRule::class];

    public function __construct(private ContentPublicationGate $gate, private AuditLogger $audit) {}

    private function model(string $entity): string
    {
        abort_unless(isset(self::ENTITIES[$entity]), 404);

        return self::ENTITIES[$entity];
    }

    public function index(Request $request, string $entity): JsonResponse
    {
        $class = $this->model($entity);
        $col = (new $class)->statusColumn();
        $q = $class::query();
        if ($s = $request->query('status')) $q->where($col, $s);

        return response()->json(['data' => $q->orderBy('id')->paginate(100)->through(fn ($r) => $r->toClient())]);
    }

    public function queue(): JsonResponse
    {
        $out = [];
        foreach (self::ENTITIES as $entity => $class) {
            $col = (new $class)->statusColumn();
            foreach ($class::whereIn($col, ['draft', 'pending_review'])->get() as $r) {
                $out[] = ['entity' => $entity, 'row' => $r->toClient()];
            }
        }

        return response()->json(['data' => $out]);
    }

    /** Create or edit hadith / items. Editing live content by a non-admin sends it back to review. */
    public function save(Request $request, string $entity, ?string $id = null): JsonResponse
    {
        abort_if($entity === 'rule', 422, 'قواعد الفضل تُدار عبر ملف المحتوى وتمر بالمراجعة.');
        $class = $this->model($entity);
        $data = $entity === 'hadith'
            ? $request->validate([
                'id' => [$id ? 'prohibited' : 'required', 'string', 'max:64', 'unique:hadiths,id'],
                'text' => ['required', 'string'], 'narrator' => ['required', 'string', 'max:191'],
                'refs' => ['required', 'array', 'min:1'], 'refs.*.book' => ['required', 'exists:books,id'], 'refs.*.number' => ['required', 'string', 'max:32'],
                'source_label' => ['required', 'string'], 'source_url' => ['nullable', 'url'], 'grade' => ['required', 'string'],
                'grader' => ['required', 'string'], 'disagreement' => ['nullable', 'string'], 'excerpt' => ['boolean'],
            ])
            : $request->validate([
                'id' => [$id ? 'prohibited' : 'required', 'string', 'max:64', 'unique:dhikr_items,id'],
                'kind' => ['required', Rule::in(['dhikr', 'dua', 'deed', 'prayer', 'fast'])], 'title' => ['required', 'string', 'max:191'],
                'text' => ['nullable', 'string'], 'category' => ['required', 'string', 'max:32'], 'counterable' => ['boolean'],
                'meaning' => ['nullable', 'string'], 'virtue' => ['nullable', 'string'], 'hadith_ids' => ['array'], 'hadith_ids.*' => ['exists:hadiths,id'],
                'conditions' => ['nullable', 'string'], 'virtue_tags' => ['array'], 'dua_categories' => ['array'],
            ]);

        $user = $request->user();
        /** @var Model $row */
        $row = $id ? $class::findOrFail($id) : new $class(['id' => $data['id']]);
        $before = $id ? $row->toClient() : null;
        $row->fill($data);
        $col = $row->statusColumn();
        if (! $id) {
            $row->{$col} = 'draft';
        } elseif ($user->role !== 'admin' && in_array($row->{$col}, ['published', 'verified', 'disputed'], true)) {
            $row->{$col} = 'pending_review';
        }
        $row->save();
        $this->audit->log($user, $id ? 'edit' : 'create', $entity, $row->id, $before, $row->toClient());
        Cache::flush();

        return response()->json(['data' => $row->toClient()], $id ? 200 : 201);
    }

    public function transition(Request $request, string $entity, string $id): JsonResponse
    {
        $class = $this->model($entity);
        $data = $request->validate(['to' => ['required', Rule::in(Hadith::STATUSES)], 'note' => ['nullable', 'string', 'max:2000']]);
        /** @var User $user */
        $user = $request->user();
        $row = $class::findOrFail($id);
        $from = $row->currentStatus();
        $to = $data['to'];

        if (! in_array($to, $this->gate->allowed($user, $from), true)) {
            return response()->json(['message' => 'هذا الانتقال غير مسموح لدورك.'], 403);
        }
        if ($to === 'rejected' && ! trim((string) ($data['note'] ?? ''))) {
            return response()->json(['message' => 'سبب الرفض مطلوب.'], 422);
        }
        $problems = $this->gate->problems($row, $to);
        if ($problems) {
            return response()->json(['message' => 'بوابة النشر', 'problems' => $problems], 422);
        }

        DB::transaction(function () use ($row, $from, $to, $user, $entity, $data) {
            $row->{$row->statusColumn()} = $to;
            if ($row instanceof Hadith && in_array($to, ['verified', 'published', 'disputed'], true)) {
                $row->reviewed_by = $user->name;
                $row->verification_date = now()->toDateString();
            }
            $row->save();
            ContentReview::create(['entity' => $entity, 'entity_id' => $row->id, 'from_status' => $from, 'to_status' => $to, 'reviewer_id' => $user->id, 'note' => $data['note'] ?? null]);
            $this->audit->log($user, "status:$from->$to", $entity, $row->id, ['status' => $from], ['status' => $to]);
            if (in_array($to, ['published', 'rejected'], true) || $from === 'published') {
                DB::table('content_versions')->insert(['version' => now()->format('Y-m-d.His'), 'created_at' => now(), 'updated_at' => now()]);
            }
        });
        Cache::flush();

        return response()->json(['data' => $row->fresh()->toClient()]);
    }

    public function audit(Request $request): JsonResponse
    {
        $q = AuditLog::query()->latest('created_at');
        if ($e = $request->query('entity_id')) $q->where('entity_id', $e);

        return response()->json(['data' => $q->paginate(100)]);
    }

    public function setRole(Request $request, User $user): JsonResponse
    {
        $data = $request->validate(['role' => ['required', Rule::in(User::ROLES)]]);
        abort_if($user->id === $request->user()->id, 422, 'لا يمكنك تغيير دورك بنفسك.');
        $before = $user->role;
        $user->forceFill(['role' => $data['role']])->save();
        $this->audit->log($request->user(), 'role', 'user', (string) $user->id, ['role' => $before], ['role' => $data['role']]);

        return response()->json(['user' => $user->toApi()]);
    }

    public function announce(Request $request): JsonResponse
    {
        $data = $request->validate(['text' => ['required', 'string', 'max:200'], 'starts_at' => ['nullable', 'date'], 'ends_at' => ['nullable', 'date', 'after:starts_at']]);
        $a = Announcement::create([...$data, 'created_by' => $request->user()->id]);
        $this->audit->log($request->user(), 'announce', 'announcement', (string) $a->id, null, $a->toArray());

        return response()->json(['data' => $a], 201);
    }
}
