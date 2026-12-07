<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['app' => 'ghiraas-api', 'docs' => '/api/v1']));
