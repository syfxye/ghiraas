<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Backup;
use App\Services\AuditLogger;
use App\Services\DailyStatsBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/** The user's own data: statistics, export, backups, account deletion. Private by default. */
class AccountController extends Controller
{
    public function stats(Request $request, DailyStatsBuilder $builder): JsonResponse
    {
        $data = $request->validate(['from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from']]);

        return response()->json([
            'days' => $builder->compute($request->user()->id, $data['from'] ?? null, $data['to'] ?? null),
            'note' => 'سجل لأعمال أبلغ المستخدم عن أدائها؛ ليس حساباً للأجر.',
        ]);
    }

    /** Full export of the user's own records (GDPR-style data portability). */
    public function export(Request $request): JsonResponse
    {
        $u = $request->user();

        return response()->json([
            'app' => 'ghiraas', 'exportedAt' => now()->toIso8601String(), 'user' => $u->toApi(),
            'activity' => ActivityLog::where('user_id', $u->id)->orderBy('id')->get()->makeHidden(['user_id']),
        ]);
    }

    public function storeBackup(Request $request): JsonResponse
    {
        $request->validate(['backup' => ['required', 'array'], 'backup.app' => ['required', 'in:ghiraas'], 'backup.kind' => ['required', 'in:backup']]);
        $payload = json_encode($request->input('backup'), JSON_UNESCAPED_UNICODE);
        abort_if(strlen($payload) > 20 * 1024 * 1024, 413, 'النسخة الاحتياطية أكبر من الحد المسموح.');
        $b = Backup::create(['user_id' => $request->user()->id, 'payload' => $payload, 'size' => strlen($payload)]);
        // keep the 5 most recent backups
        Backup::where('user_id', $request->user()->id)->orderByDesc('id')->skip(5)->take(PHP_INT_MAX)->get()->each->delete();

        return response()->json(['id' => $b->id, 'size' => $b->size, 'created_at' => $b->created_at], 201);
    }

    public function listBackups(Request $request): JsonResponse
    {
        return response()->json(['data' => Backup::where('user_id', $request->user()->id)->orderByDesc('id')->get(['id', 'size', 'created_at'])]);
    }

    public function showBackup(Request $request, int $id): JsonResponse
    {
        $b = Backup::where('user_id', $request->user()->id)->findOrFail($id);

        return response()->json(json_decode($b->payload, true));
    }

    /** Permanent deletion of the account and all its records; requires the password. */
    public function destroy(Request $request, AuditLogger $audit): JsonResponse
    {
        $request->validate(['password' => ['required', 'string']]);
        $user = $request->user();
        if (! Hash::check($request->input('password'), $user->password)) {
            throw ValidationException::withMessages(['password' => ['كلمة المرور غير صحيحة.']]);
        }
        DB::transaction(function () use ($user, $audit) {
            $audit->log(null, 'account_deleted', 'user', (string) $user->id);
            $user->tokens()->delete();
            $user->delete(); // cascades to activity_logs, goals, backups, …
        });

        return response()->json(null, 204);
    }
}
