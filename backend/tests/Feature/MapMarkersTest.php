<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CommercialZone;
use App\Models\Property;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class MapMarkersTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_map_markers_returns_filtered_properties_services_and_zones(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        Property::query()->create([
            'reference' => 'DJK-BIEN-2026-0001',
            'name' => 'Terrain Bonamoussadi',
            'ownership_type' => 'own',
            'property_type' => 'land',
            'status' => 'available',
            'city' => 'Douala',
            'neighborhood' => 'Bonamoussadi',
            'latitude' => 4.0921,
            'longitude' => 9.7405,
            'area_sqm' => 500,
        ]);

        Property::query()->create([
            'reference' => 'DJK-BIEN-2026-0002',
            'name' => 'Terrain Sans GPS',
            'ownership_type' => 'own',
            'property_type' => 'land',
            'status' => 'available',
            'city' => 'Yaoundé',
        ]);

        CommercialZone::query()->create([
            'name' => 'Zone Akwa',
            'city' => 'Douala',
            'latitude' => 4.0511,
            'longitude' => 9.7085,
            'is_active' => true,
        ]);

        $this->actingAs($dg)
            ->postJson('/api/v1/map/services', [
                'name' => 'Siège DjoKhouse Douala',
                'type' => 'headquarters',
                'city' => 'Douala',
                'district' => 'Bonapriso',
                'latitude' => 4.0289,
                'longitude' => 9.6987,
            ])
            ->assertCreated();

        $res = $this->actingAs($dg)
            ->getJson('/api/v1/map/markers?city=Douala')
            ->assertOk();

        $this->assertSame(1, $res->json('summary.properties_count'));
        $this->assertSame(1, $res->json('summary.services_count'));
        $this->assertSame(1, $res->json('summary.zones_count'));
        $this->assertSame(1, $res->json('summary.unmapped_properties_count'));
    }
}
