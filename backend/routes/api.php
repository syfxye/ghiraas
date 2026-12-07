<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AdminContentController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ContentController;
use App\Http\Controllers\SyncController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // public content (published / verified / disputed only)
    Route::get('content/version', [ContentController::class, 'version']);
    Route::get('content/bundle', [ContentController::class, 'bundle']);
    Route::get('announcements', [ContentController::class, 'announcements']);

    // auth
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('auth/register', [AuthController::class, 'register']);
        Route::post('auth/login', [AuthController::class, 'login']);
        Route::post('auth/forgot-password', [AuthController::class, 'forgotPassword']);
        Route::post('auth/reset-password', [AuthController::class, 'resetPassword']);
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/logout', [AuthController::class, 'logout']);

        // the user's own data — always scoped to $request->user()
        Route::middleware('throttle:120,1')->post('sync/events', [SyncController::class, 'push']);
        Route::get('sync/events', [SyncController::class, 'pull']);
        Route::get('me/stats', [AccountController::class, 'stats']);
        Route::get('me/export', [AccountController::class, 'export']);
        Route::get('me/backups', [AccountController::class, 'listBackups']);
        Route::post('me/backups', [AccountController::class, 'storeBackup']);
        Route::get('me/backups/{id}', [AccountController::class, 'showBackup'])->whereNumber('id');
        Route::delete('account', [AccountController::class, 'destroy']);

        // content workflow
        Route::prefix('admin')->group(function () {
            Route::middleware('role:editor,reviewer,admin')->group(function () {
                Route::get('queue', [AdminContentController::class, 'queue']);
                Route::get('content/{entity}', [AdminContentController::class, 'index']);
                Route::post('content/{entity}/{id}/transition', [AdminContentController::class, 'transition']);
                Route::get('audit', [AdminContentController::class, 'audit']);
            });
            Route::middleware('role:editor,admin')->group(function () {
                Route::post('content/{entity}', [AdminContentController::class, 'save']);
                Route::put('content/{entity}/{id}', [AdminContentController::class, 'save']);
            });
            Route::middleware('role:admin')->group(function () {
                Route::put('users/{user}/role', [AdminContentController::class, 'setRole']);
                Route::post('announcements', [AdminContentController::class, 'announce']);
            });
        });
    });
});
