<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Sharia content library. Every row carries a review status; only published / verified / disputed
 * rows are returned to users (see App\Models\Concerns\HasReviewStatus::scopeVisible).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('books', function (Blueprint $table) {
            $table->string('id', 32)->primary();
            $table->string('name');
            $table->string('author')->nullable();
            $table->string('numbering')->nullable();
            $table->string('url')->nullable();
            $table->timestamps();
        });

        Schema::create('hadiths', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->text('text');
            $table->string('narrator');
            $table->json('refs');                 // [{book, number}]
            $table->string('source_label');
            $table->string('source_url')->nullable();
            $table->string('grade');
            $table->string('grader');
            $table->text('disagreement')->nullable();
            $table->boolean('excerpt')->default(false);
            $table->string('status', 20)->default('draft')->index();
            $table->date('verification_date')->nullable();
            $table->string('reviewed_by')->nullable();
            $table->timestamps();
        });

        Schema::create('categories', function (Blueprint $table) {
            $table->string('id', 64)->primary();  // item:tasbih, dua:karb, virtue:ghiras
            $table->string('group', 16)->index();
            $table->string('title');
            $table->timestamps();
        });

        Schema::create('dhikr_items', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('kind', 16)->index();
            $table->string('title');
            $table->text('text')->nullable();
            $table->json('quran_ref')->nullable(); // Quranic text is never stored here — only a reference into Tanzil
            $table->string('category', 32)->index();
            $table->boolean('counterable')->default(false);
            $table->text('meaning')->nullable();
            $table->text('virtue')->nullable();
            $table->json('hadith_ids');
            $table->json('prescribed_count')->nullable();
            $table->string('prescribed_time')->nullable();
            $table->text('conditions')->nullable();
            $table->json('virtue_tags');
            $table->json('dua_categories');
            $table->string('log_as', 64)->nullable();
            $table->string('review_status', 20)->default('draft')->index();
            $table->text('scholarly_disagreement')->nullable();
            $table->date('verification_date')->nullable();
            $table->timestamps();
        });

        Schema::create('virtue_rules', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('item_id', 64)->index();
            $table->string('rule_type', 24);
            $table->unsignedInteger('group_size')->nullable();
            $table->string('group_scope', 8)->nullable();
            $table->unsignedInteger('threshold')->nullable();
            $table->string('reward_type', 16);
            $table->unsignedInteger('reward_quantity')->nullable();
            $table->string('reward_unit')->nullable();
            $table->string('hadith_id', 64);
            $table->string('symbol', 16)->nullable();
            $table->text('conditions')->nullable();
            $table->text('calc_note');
            $table->string('status', 20)->default('draft')->index();
            $table->date('verification_date')->nullable();
            $table->timestamps();
            $table->foreign('hadith_id')->references('id')->on('hadiths');
        });

        Schema::create('adhkar_sets', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('title');
            $table->string('time');
            $table->string('icon', 32);
            $table->json('items'); // [{itemId, count, hadithId, note?}] — order matters
            $table->timestamps();
        });

        Schema::create('content_reviews', function (Blueprint $table) {
            $table->id();
            $table->string('entity', 16);
            $table->string('entity_id', 64)->index();
            $table->string('from_status', 20);
            $table->string('to_status', 20);
            $table->foreignId('reviewer_id')->constrained('users');
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('content_versions', function (Blueprint $table) {
            $table->id();
            $table->string('version', 32)->unique();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['content_versions', 'content_reviews', 'adhkar_sets', 'virtue_rules', 'dhikr_items', 'categories', 'hadiths', 'books'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
