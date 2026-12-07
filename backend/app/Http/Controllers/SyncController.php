<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Offline-first sync of the append-only activity log.
 * The client sends batches of events; each event carries an idempotency key that is stored once per user
 * (unique index). Replays after a dropped connection are reported as "duplicates" and change nothing.
 */
class SyncController extends Controller
{
    private const TYPES = ['dhikr', 'quran', 'prayer', 'fast', 'deed', 'set_complete', 'undo'];

    public function push(Request $request): JsonResponse
    {
        $data = $request->validate([
            'events' => ['required', 'array', 'max:500'],
            'events.*.id' => ['required', 'uuid'],
            'events.*.idempotencyKey' => ['required', 'string', 'max:191'],
            'events.*.type' => ['required', 'in:'.implode(',', self::TYPES)],
            'events.*.itemId' => ['required', 'string', 'max:64'],
            'events.*.count' => ['required', 'integer', 'between:-100000,1000000'],
            'events.*.localDate' => ['required', 'date_format:Y-m-d'],
            'events.*.period' => ['required', 'in:morning,day,evening,night'],
            'events.*.createdAt' => ['required', 'date'],
            'events.*.tz' => ['required', 'timezone'],
            'events.*.setId' => ['nullable', 'string', 'max:64'],
            'events.*.sessionId' => ['nullable', 'uuid'],
            'events.*.targetId' => ['nullable', 'uuid'],
            'events.*.meta' => ['nullable', 'array'],
        ]);

        $userId = $request->user()->id;
        $keys = array_column($data['events'], 'idempotencyKey');
        $existing = ActivityLog::where('user_id', $userId)->whereIn('idempotency_key', $keys)->pluck('idempotency_key')->all();
        $existing = array_flip($existing);

        $accepted = [];
        $duplicates = [];
        foreach ($data['events'] as $e) {
            if (isset($existing[$e['idempotencyKey']])) {
                $duplicates[] = $e['idempotencyKey'];
                continue;
            }
            try {
                ActivityLog::create([
                    'user_id' => $userId,
                    'client_id' => $e['id'],
                    'idempotency_key' => $e['idempotencyKey'],
                    'type' => $e['type'],
                    'item_id' => $e['itemId'],
                    'count' => $e['count'],
                    'local_date' => $e['localDate'],
                    'period' => $e['period'],
                    'tz' => $e['tz'],
                    'set_id' => $e['setId'] ?? null,
                    'session_id' => $e['sessionId'] ?? null,
                    'target_client_id' => $e['targetId'] ?? null,
                    'meta' => $e['meta'] ?? null,
                    'occurred_at' => Carbon::parse($e['createdAt']),
                ]);
                $accepted[] = $e['idempotencyKey'];
                $existing[$e['idempotencyKey']] = true;
            } catch (QueryException $ex) {
                // a concurrent request inserted the same key first — unique index makes this safe
                if (str_contains(strtolower($ex->getMessage()), 'unique') || $ex->getCode() === '23000' || $ex->getCode() === '23505') {
                    $duplicates[] = $e['idempotencyKey'];
                } else {
                    throw $ex;
                }
            }
        }

        return response()->json(['accepted' => $accepted, 'duplicates' => $duplicates]);
    }

    /** Pull events recorded on other devices since a cursor (server id). */
    public function pull(Request $request): JsonResponse
    {
        $after = (int) $request->query('after', 0);
        $rows = ActivityLog::where('user_id', $request->user()->id)->where('id', '>', $after)->orderBy('id')->limit(1000)->get();

        return response()->json([
            'events' => $rows->map(fn (ActivityLog $l) => [
                'id' => $l->client_id, 'idempotencyKey' => $l->idempotency_key, 'type' => $l->type, 'itemId' => $l->item_id,
                'count' => $l->count, 'localDate' => $l->local_date->format('Y-m-d'), 'period' => $l->period, 'tz' => $l->tz,
                'setId' => $l->set_id, 'sessionId' => $l->session_id, 'targetId' => $l->target_client_id, 'meta' => $l->meta,
                'createdAt' => $l->occurred_at->toIso8601String(),
            ]),
            'cursor' => $rows->last()?->id ?? $after,
        ]);
    }
}
