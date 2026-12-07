<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** Append-only. Rows are never updated or deleted by the app; undo = a new row of type "undo". */
class ActivityLog extends Model
{
    protected $fillable = [
        'user_id', 'client_id', 'idempotency_key', 'type', 'item_id', 'count', 'local_date', 'period', 'tz',
        'set_id', 'session_id', 'target_client_id', 'meta', 'occurred_at',
    ];

    protected function casts(): array
    {
        return ['meta' => 'array', 'count' => 'integer', 'local_date' => 'date:Y-m-d', 'occurred_at' => 'datetime'];
    }

    /** Entries that have not been voided by an "undo" entry, excluding the undo entries themselves. */
    public function scopeEffective(Builder $q, int $userId): Builder
    {
        return $q->where('user_id', $userId)
            ->where('type', '!=', 'undo')
            ->whereNotIn('client_id', fn ($s) => $s->select('target_client_id')->from('activity_logs')
                ->where('user_id', $userId)->where('type', 'undo')->whereNotNull('target_client_id'));
    }
}
