<?php

declare(strict_types=1);

use App\Support\DoualaTime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::get('/health', function () {
        return response()->json([
            'status' => 'ok',
            'service' => config('djokhouse.name'),
            'version' => '0.1.0',
            'timezone_storage' => config('app.timezone'),
            'timezone_display' => config('djokhouse.timezone_display'),
            'currency' => config('djokhouse.currency'),
            'timestamp_utc' => DoualaTime::nowUtc()->toIso8601String(),
        ]);
    })->name('api.v1.health');

    Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
        return $request->user();
    })->name('api.v1.user');
});
