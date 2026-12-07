<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // user | editor | reviewer | admin
            $table->string('role', 16)->default('user')->after('password')->index();
            $table->string('timezone', 64)->default('UTC')->after('role');
        });

        Schema::create('user_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('day_start_hour')->default(0);
            $table->unsignedTinyInteger('week_start')->default(6);
            $table->json('reminders')->nullable();
            $table->boolean('share_hides_personal')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_settings');
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['role', 'timezone']));
    }
};
