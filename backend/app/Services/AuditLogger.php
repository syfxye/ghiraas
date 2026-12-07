<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;

class AuditLogger
{
    public function log(?User $actor, string $action, string $entity, string $entityId, mixed $before = null, mixed $after = null): void
    {
        AuditLog::create([
            'actor_id' => $actor?->id,
            'role' => $actor?->role ?? 'system',
            'action' => $action,
            'entity' => $entity,
            'entity_id' => $entityId,
            'before' => $before,
            'after' => $after,
            'ip' => request()?->ip(),
        ]);
    }
}
