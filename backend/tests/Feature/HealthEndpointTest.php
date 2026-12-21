<?php

declare(strict_types=1);

namespace Tests\Feature;

use Tests\TestCase;

final class HealthEndpointTest extends TestCase
{
    public function test_health_endpoint_returns_expected_contract(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertOk()
            ->assertJson([
                'status' => 'ok',
                'timezone_storage' => 'UTC',
                'timezone_display' => 'Africa/Douala',
                'currency' => 'XAF',
            ])
            ->assertJsonStructure([
                'status',
                'service',
                'version',
                'timezone_storage',
                'timezone_display',
                'currency',
                'timestamp_utc',
            ]);
    }
}
