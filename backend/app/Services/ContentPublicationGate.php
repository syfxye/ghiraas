<?php

namespace App\Services;

use App\Models\DhikrItem;
use App\Models\Hadith;
use App\Models\User;
use App\Models\VirtueRule;
use Illuminate\Database\Eloquent\Model;

/**
 * Server-side twin of frontend/src/lib/publication.ts. Content cannot become verified, disputed or
 * published unless its sharia data is complete. Weak or fabricated hadith are never published in the
 * virtue system.
 */
class ContentPublicationGate
{
    private const LIVE = ['published', 'verified', 'disputed'];

    /** role → from → allowed targets */
    private const TRANSITIONS = [
        'user' => [],
        'editor' => ['draft' => ['pending_review'], 'rejected' => ['draft']],
        'reviewer' => [
            'pending_review' => ['verified', 'rejected', 'disputed'],
            'verified' => ['published', 'rejected'],
            'disputed' => ['published', 'rejected'],
        ],
        'admin' => [
            'draft' => ['pending_review'],
            'pending_review' => ['verified', 'rejected', 'disputed'],
            'verified' => ['published', 'rejected'],
            'disputed' => ['published', 'rejected', 'pending_review'],
            'published' => ['pending_review'],
            'rejected' => ['draft'],
        ],
    ];

    public function allowed(User $user, string $from): array
    {
        return self::TRANSITIONS[$user->role][$from] ?? [];
    }

    /** @return string[] problems that block the move to $to (empty = allowed) */
    public function problems(Model $row, string $to): array
    {
        if (! in_array($to, self::LIVE, true)) {
            return [];
        }

        return match (true) {
            $row instanceof Hadith => $this->hadithProblems($row, $to),
            $row instanceof DhikrItem => $this->itemProblems($row),
            $row instanceof VirtueRule => $this->ruleProblems($row),
            default => ['نوع محتوى غير معروف'],
        };
    }

    public function hadithProblems(Hadith $h, string $to): array
    {
        $p = [];
        if (! trim((string) $h->text)) $p[] = 'نص الحديث مطلوب';
        if (! trim((string) $h->narrator)) $p[] = 'الراوي مطلوب';
        $refs = $h->refs ?? [];
        if (! $refs || collect($refs)->contains(fn ($r) => empty($r['book']) || ! preg_match('/\d/', (string) ($r['number'] ?? '')))) {
            $p[] = 'المصدر ورقم الحديث مطلوبان';
        }
        if (! trim((string) $h->grade)) $p[] = 'درجة الحديث مطلوبة';
        if (! trim((string) $h->grader)) $p[] = 'اسم من حكم على الحديث مطلوب';
        if (preg_match('/ضعيف|موضوع|منكر|لا أصل/u', (string) $h->grade)) $p[] = 'لا يُنشر الحديث الضعيف أو الموضوع في نظام الفضائل';
        if ($to === 'disputed' && ! trim((string) $h->disagreement)) $p[] = 'الحديث المختلف فيه يجب أن يُبيَّن فيه الخلاف';

        return $p;
    }

    public function itemProblems(DhikrItem $it): array
    {
        $p = [];
        if (! trim((string) $it->title)) $p[] = 'العنوان مطلوب';
        if (! trim((string) $it->text) && ! $it->quran_ref && ! in_array($it->kind, ['deed', 'prayer', 'fast', 'quran'], true)) {
            $p[] = 'النص أو المرجع القرآني مطلوب';
        }
        if (trim((string) $it->virtue) && ! ($it->hadith_ids || $it->quran_ref)) $p[] = 'لا يُذكر فضل دون دليل';
        foreach ($it->hadith_ids ?? [] as $id) {
            $h = Hadith::find($id);
            if (! $h) $p[] = "الحديث {$id} غير موجود";
            elseif (! in_array($h->status, self::LIVE, true)) $p[] = "الحديث «{$h->source_label}» لم يُعتمد بعد";
        }

        return $p;
    }

    public function ruleProblems(VirtueRule $r): array
    {
        $p = [];
        $h = $r->hadith_id ? Hadith::find($r->hadith_id) : null;
        if (! $h) $p[] = 'قاعدة الأجر يجب أن ترتبط بحديث';
        elseif (! in_array($h->status, self::LIVE, true)) $p[] = 'الحديث المرتبط لم يُعتمد بعد';
        if ($r->rule_type === 'per_group' && ! $r->group_size) $p[] = 'حجم المجموعة مطلوب';
        if (str_contains((string) $r->rule_type, 'threshold') && ! $r->threshold) $p[] = 'الحد المطلوب مفقود';
        if (! trim((string) $r->calc_note)) $p[] = 'بيان طريقة الحساب مطلوب';

        return $p;
    }
}
