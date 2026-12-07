<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Append-only audit trail of every content and role change. */
class AuditLog extends Model
{
    public const UPDATED_AT = null;
    protected $fillable = ['actor_id', 'role', 'action', 'entity', 'entity_id', 'before', 'after', 'ip'];

    protected function casts(): array
    {
        return ['before' => 'array', 'after' => 'array'];
    }
}
