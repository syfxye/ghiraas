<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SyncTest extends TestCase
{
    use RefreshDatabase;

    private function event(array $over = []): array
    {
        return array_merge([
            'id' => (string) Str::uuid(), 'idempotencyKey' => (string) Str::uuid(), 'type' => 'dhikr', 'itemId' => 'subhanallah',
            'count' => 33, 'localDate' => '2026-12-07', 'period' => 'morning', 'createdAt' => '2026-12-07T05:00:00Z', 'tz' => 'Asia/Riyadh',
        ], $over);
    }

    public function test_replaying_a_batch_never_duplicates(): void
    {
        Sanctum::actingAs($user = User::factory()->create());
        $batch = [$this->event(), $this->event(['count' => -1])];

        $this->postJson('/api/v1/sync/events', ['events' => $batch])->assertOk()->assertJsonCount(2, 'accepted');
        $this->postJson('/api/v1/sync/events', ['events' => $batch])->assertOk()->assertJsonCount(0, 'accepted')->assertJsonCount(2, 'duplicates');

        $this->assertSame(2, ActivityLog::where('user_id', $user->id)->count());
        $this->assertSame(32, (int) ActivityLog::where('user_id', $user->id)->sum('count'));
    }

    public function test_same_key_for_two_users_is_independent(): void
    {
        $e = $this->event();
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/sync/events', ['events' => [$e]])->assertJsonCount(1, 'accepted');
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/sync/events', ['events' => [$e]])->assertJsonCount(1, 'accepted');
    }

    public function test_requires_authentication_and_validates_events(): void
    {
        $this->postJson('/api/v1/sync/events', ['events' => [$this->event()]])->assertUnauthorized();
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/sync/events', ['events' => [$this->event(['type' => 'hasanat'])]])->assertUnprocessable();
        $this->postJson('/api/v1/sync/events', ['events' => [$this->event(['tz' => 'Mars/Base'])]])->assertUnprocessable();
    }

    public function test_undo_entries_are_excluded_from_stats(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $a = $this->event(['count' => 10]);
        $undo = $this->event(['type' => 'undo', 'count' => 0, 'targetId' => $a['id']]);
        $this->postJson('/api/v1/sync/events', ['events' => [$a, $this->event(['count' => 5]), $undo]])->assertOk();

        $this->getJson('/api/v1/me/stats')->assertOk()->assertJsonPath('days.2026-12-07.tasbih', 5);
    }

    public function test_users_cannot_read_each_others_data(): void
    {
        Sanctum::actingAs($a = User::factory()->create());
        $this->postJson('/api/v1/sync/events', ['events' => [$this->event()]]);
        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/sync/events')->assertOk()->assertJsonCount(0, 'events');
        $this->getJson('/api/v1/me/stats')->assertOk()->assertJsonPath('days', []);
    }
}
