<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The activity log is the single source of truth (append-only). Every statistic is derived from it.
 * (user_id, idempotency_key) is unique, so a client retry after a dropped connection never duplicates.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('client_id');                       // id generated on the device
            $table->string('idempotency_key', 191);
            $table->string('type', 16);                      // dhikr | quran | prayer | fast | deed | set_complete | undo
            $table->string('item_id', 64)->index();
            $table->integer('count');                        // signed: corrections are negative
            $table->date('local_date');                      // the user's day (time zone + day-start hour applied on device)
            $table->string('period', 8);
            $table->string('tz', 64);
            $table->string('set_id', 64)->nullable();
            $table->uuid('session_id')->nullable();
            $table->uuid('target_client_id')->nullable();    // for type=undo
            $table->json('meta')->nullable();
            $table->timestamp('occurred_at');
            $table->timestamps();
            $table->unique(['user_id', 'idempotency_key']);
            $table->index(['user_id', 'local_date']);
        });

        Schema::create('dhikr_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('item_id', 64);
            $table->unsignedInteger('target')->nullable();
            $table->boolean('target_is_prescribed')->default(false);
            $table->unsignedInteger('count')->default(0);
            $table->string('status', 12);
            $table->timestamp('started_at');
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();
        });

        Schema::create('daily_stats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('local_date');
            $table->json('stats');            // derived; rebuildable with `php artisan ghiraas:rebuild-stats`
            $table->timestamps();
            $table->unique(['user_id', 'local_date']);
        });

        Schema::create('goals', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('item_id', 64);
            $table->string('metric', 8);
            $table->unsignedInteger('target');
            $table->string('period', 12);
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->boolean('active')->default(true);
            $table->string('plan_id')->nullable();
            $table->timestamps();
        });

        Schema::create('khatmah_plans', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->date('start_date');
            $table->unsignedSmallInteger('target_days');
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('bookmarks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('surah');
            $table->unsignedSmallInteger('ayah');
            $table->string('kind', 10); // bookmark | favorite
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('favorites', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('item_id', 64);
            $table->timestamps();
            $table->unique(['user_id', 'item_id']);
        });

        Schema::create('personal_duas', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->text('text');
            $table->string('category', 32);
            $table->timestamps();
        });

        Schema::create('backups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->longText('payload');      // the client's JSON backup (user data only)
            $table->unsignedInteger('size');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['backups', 'personal_duas', 'favorites', 'bookmarks', 'khatmah_plans', 'goals', 'daily_stats', 'dhikr_sessions', 'activity_logs'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
