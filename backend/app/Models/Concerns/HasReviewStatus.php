<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Builder;

trait HasReviewStatus
{
    /** Statuses shown to ordinary users. Draft, pending_review and rejected are never returned. */
    public const VISIBLE = ['published', 'verified', 'disputed'];

    public const STATUSES = ['draft', 'pending_review', 'verified', 'disputed', 'published', 'rejected'];

    public function statusColumn(): string
    {
        return property_exists($this, 'statusColumn') ? $this->statusColumn : 'status';
    }

    public function scopeVisible(Builder $q): Builder
    {
        return $q->whereIn($this->statusColumn(), self::VISIBLE);
    }

    public function currentStatus(): string
    {
        return $this->{$this->statusColumn()};
    }
}
