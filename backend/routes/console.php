<?php

use App\Models\User;
use App\Services\DailyStatsBuilder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

/** Rebuild the derived daily_stats cache from activity_logs (the source of truth). */
Artisan::command('ghiraas:rebuild-stats {user? : user id; all users when omitted}', function (DailyStatsBuilder $builder) {
    $ids = $this->argument('user') ? [(int) $this->argument('user')] : User::pluck('id')->all();
    foreach ($ids as $id) {
        $n = $builder->rebuild($id);
        $this->info("user $id: $n days");
    }
})->purpose('Rebuild daily statistics from the activity log');

Schedule::command('ghiraas:rebuild-stats')->dailyAt('03:30');
