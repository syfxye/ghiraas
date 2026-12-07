<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Book;
use App\Models\Hadith;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ContentWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Book::create(['id' => 'muslim', 'name' => 'صحيح مسلم']);
        Book::create(['id' => 'tirmidhi', 'name' => 'جامع الترمذي']);
    }

    private function user(string $role): User
    {
        $u = User::factory()->create();
        $u->forceFill(['role' => $role])->save();

        return $u;
    }

    private function hadith(array $over = []): Hadith
    {
        return Hadith::create(array_merge([
            'id' => 'h_test', 'text' => 'نص', 'narrator' => 'أبو هريرة', 'refs' => [['book' => 'muslim', 'number' => '2691']],
            'source_label' => 'صحيح مسلم (2691)', 'grade' => 'صحيح', 'grader' => 'مسلم', 'status' => 'pending_review',
        ], $over));
    }

    public function test_pending_content_is_never_public(): void
    {
        $this->hadith();
        $this->getJson('/api/v1/content/bundle')->assertOk()->assertJsonCount(0, 'hadiths.hadiths');
    }

    public function test_weak_hadith_is_blocked_by_the_publication_gate(): void
    {
        $this->hadith(['grade' => 'ضعيف', 'grader' => 'الألباني', 'refs' => [['book' => 'tirmidhi', 'number' => '1']]]);
        Sanctum::actingAs($this->user('reviewer'));
        $this->postJson('/api/v1/admin/content/hadith/h_test/transition', ['to' => 'verified'])->assertUnprocessable()->assertJsonPath('message', 'بوابة النشر');
        $this->assertSame('pending_review', Hadith::find('h_test')->status);
    }

    public function test_roles_and_audit(): void
    {
        $this->hadith();
        Sanctum::actingAs($this->user('user'));
        $this->getJson('/api/v1/admin/queue')->assertForbidden();

        Sanctum::actingAs($this->user('editor'));
        $this->postJson('/api/v1/admin/content/hadith/h_test/transition', ['to' => 'published'])->assertForbidden();

        Sanctum::actingAs($this->user('reviewer'));
        $this->postJson('/api/v1/admin/content/hadith/h_test/transition', ['to' => 'verified'])->assertOk();
        $this->postJson('/api/v1/admin/content/hadith/h_test/transition', ['to' => 'published'])->assertOk();
        $this->assertSame('published', Hadith::find('h_test')->status);
        $this->assertSame(2, AuditLog::where('entity_id', 'h_test')->count());

        $this->getJson('/api/v1/content/bundle')->assertJsonCount(1, 'hadiths.hadiths');
    }

    public function test_rejection_requires_a_reason(): void
    {
        $this->hadith();
        Sanctum::actingAs($this->user('reviewer'));
        $this->postJson('/api/v1/admin/content/hadith/h_test/transition', ['to' => 'rejected'])->assertUnprocessable();
        $this->postJson('/api/v1/admin/content/hadith/h_test/transition', ['to' => 'rejected', 'note' => 'الإسناد منقطع'])->assertOk();
    }

    public function test_role_cannot_be_mass_assigned_at_registration(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'x', 'email' => 'x@example.test', 'password' => 'password123', 'password_confirmation' => 'password123', 'role' => 'admin',
        ])->assertCreated()->assertJsonPath('user.role', 'user');
    }
}
