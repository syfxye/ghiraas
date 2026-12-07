<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\DailyStat;

/**
 * Rebuilds the derived daily_stats cache from the activity log (source of truth).
 * Mirrors frontend/src/lib/stats.ts::computeDaily for the server-side reports.
 */
class DailyStatsBuilder
{
    public const GROUPS = [
        'tasbih' => ['subhanallah', 'subhan_wabihamdih', 'subhan_azim_wabihamdih', 'kalimatan', 'juwayriya', 'baqiyat'],
        'tahmid' => ['alhamdulillah', 'baqiyat'],
        'tahlil' => ['la_ilaha_illallah', 'tahlil_full', 'baqiyat', 'tamam_mia', 'after_prayer_tahlil'],
        'takbir' => ['allahu_akbar', 'baqiyat'],
        'salawat' => ['salawat', 'salawat_ibrahimiyya'],
        'istighfar' => ['astaghfirullah', 'astaghfirullah_watub', 'istighfar_hayy', 'rabbighfir_li', 'sayyid_istighfar', 'after_prayer_istighfar'],
    ];

    /** @return array<string, array> date → stats */
    public function compute(int $userId, ?string $from = null, ?string $to = null): array
    {
        $q = ActivityLog::query()->effective($userId)->orderBy('occurred_at');
        if ($from) $q->where('local_date', '>=', $from);
        if ($to) $q->where('local_date', '<=', $to);

        $days = [];
        $pages = [];
        $sessions = [];
        foreach ($q->cursor() as $l) {
            $d = $l->local_date->format('Y-m-d');
            $s = &$days[$d];
            $s ??= ['dhikr' => 0, 'istighfar' => 0, 'tasbih' => 0, 'tahmid' => 0, 'tahlil' => 0, 'takbir' => 0, 'salawat' => 0, 'ikhlas' => 0,
                'quranAyahs' => 0, 'quranLetters' => 0, 'setsCompleted' => [], 'fard' => [], 'rawatibRakaat' => 0, 'rawatibSlots' => [],
                'nawafil' => [], 'fasts' => [], 'deeds' => [], 'byItem' => []];
            switch ($l->type) {
                case 'dhikr':
                    $s['dhikr'] += $l->count;
                    $s['byItem'][$l->item_id] = ($s['byItem'][$l->item_id] ?? 0) + $l->count;
                    foreach (self::GROUPS as $g => $ids) if (in_array($l->item_id, $ids, true)) $s[$g] += $l->count;
                    if ($l->item_id === 'ikhlas') $s['ikhlas'] += $l->count;
                    if ($l->session_id) $sessions[$d][$l->session_id] = true;
                    break;
                case 'quran':
                    $m = $l->meta ?? [];
                    $s['quranAyahs'] += (int) ($m['ayahs'] ?? 0);
                    $s['quranLetters'] += (int) ($m['letters'] ?? $l->count);
                    foreach ($m['pages'] ?? [] as $p) $pages[$d][$p] = true;
                    break;
                case 'set_complete':
                    if ($l->set_id && ! in_array($l->set_id, $s['setsCompleted'], true)) $s['setsCompleted'][] = $l->set_id;
                    break;
                case 'prayer':
                    $m = $l->meta ?? [];
                    if ($l->item_id === 'fard_prayers' && isset($m['prayer'])) $s['fard'] = array_values(array_unique([...$s['fard'], $m['prayer']]));
                    elseif ($l->item_id === 'rawatib' && isset($m['slot']) && ! in_array($m['slot'], $s['rawatibSlots'], true)) {
                        $s['rawatibSlots'][] = $m['slot'];
                        $s['rawatibRakaat'] += $l->count;
                    } elseif (! in_array($l->item_id, ['fard_prayers', 'rawatib'], true)) $s['nawafil'] = array_values(array_unique([...$s['nawafil'], $l->item_id]));
                    break;
                case 'fast':
                    $s['fasts'] = array_values(array_unique([...$s['fasts'], $l->item_id]));
                    break;
                case 'deed':
                    $s['deeds'][] = $l->item_id;
                    break;
            }
            unset($s);
        }
        foreach ($days as $d => &$s) {
            foreach (['dhikr', 'istighfar', 'tasbih', 'tahmid', 'tahlil', 'takbir', 'salawat', 'ikhlas'] as $k) $s[$k] = max(0, $s[$k]);
            $s['ikhlasGroups'] = intdiv($s['ikhlas'], 10);
            $s['quranPages'] = count($pages[$d] ?? []);
            $s['sessions'] = count($sessions[$d] ?? []);
        }

        return $days;
    }

    public function rebuild(int $userId): int
    {
        $days = $this->compute($userId);
        DailyStat::where('user_id', $userId)->delete();
        foreach ($days as $date => $stats) {
            DailyStat::create(['user_id' => $userId, 'local_date' => $date, 'stats' => $stats]);
        }

        return count($days);
    }
}
