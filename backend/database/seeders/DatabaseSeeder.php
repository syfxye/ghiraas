<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(ContentSeeder::class);

        // Optional first admin, only when explicitly configured. The password is never hard-coded.
        if (($email = env('GHIRAAS_ADMIN_EMAIL')) && ! User::where('email', $email)->exists()) {
            $password = env('GHIRAAS_ADMIN_PASSWORD') ?: Str::password(20);
            $admin = User::create(['name' => 'Admin', 'email' => $email, 'password' => $password]);
            $admin->forceFill(['role' => 'admin'])->save();
            if (! env('GHIRAAS_ADMIN_PASSWORD')) {
                $this->command?->warn("Admin created ($email). Generated password: $password — change it after first login.");
            }
        }
    }
}
