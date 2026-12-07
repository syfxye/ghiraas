<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Derived cache of per-day statistics. Never authoritative — rebuilt from activity_logs. */
class DailyStat extends Model
{
    protected $fillable = ['user_id', 'local_date', 'stats'];

    protected function casts(): array
    {
        return ['stats' => 'array', 'local_date' => 'date:Y-m-d'];
    }
}
