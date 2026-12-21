<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Property;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class PropertyManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_property_manager_can_create_hierarchy_and_auto_reference(): void
    {
        $manager = User::factory()->create();
        $manager->assignRole(RolesAndPermissions::ROLE_PROPERTY_MANAGER);

        $buildingRes = $this->actingAs($manager)
            ->postJson('/api/v1/properties', [
                'name' => 'Immeuble Bonapriso A',
                'ownership_type' => 'own',
                'property_type' => 'building',
                'status' => 'available',
                'city' => 'Douala',
                'neighborhood' => 'Bonapriso',
                'area_sqm' => 620,
                'amenities' => ['generator' => true, 'parking' => true, 'security' => true],
            ])
            ->assertCreated();

        $buildingId = $buildingRes->json('id');
        $this->assertStringStartsWith('DJK-BIEN-', (string) $buildingRes->json('reference'));

        $unitRes = $this->actingAs($manager)
            ->postJson('/api/v1/properties', [
                'parent_id' => $buildingId,
                'name' => 'Appartement A2',
                'ownership_type' => 'own',
                'property_type' => 'apartment',
                'status' => 'rented',
                'city' => 'Douala',
                'neighborhood' => 'Bonapriso',
                'floor' => '2e étage',
                'rooms' => 4,
                'bedrooms' => 3,
                'bathrooms' => 2,
                'area_sqm' => 145,
                'reference_rent_xaf' => 450000,
            ])
            ->assertCreated();

        $this->assertNotSame($buildingRes->json('reference'), $unitRes->json('reference'));

        $this->actingAs($manager)
            ->getJson("/api/v1/properties/{$buildingId}/tree")
            ->assertOk()
            ->assertJsonPath('node.id', $buildingId)
            ->assertJsonPath('node.children.0.name', 'Appartement A2');
    }

    public function test_accountant_is_read_only_on_properties_rbac(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $accountant = User::factory()->create();
        $accountant->assignRole(RolesAndPermissions::ROLE_ACCOUNTANT);

        $created = $this->actingAs($dg)
            ->postJson('/api/v1/properties', [
                'name' => 'Terrain Akwa',
                'ownership_type' => 'mandate',
                'owner_name' => 'M. Kamga',
                'property_type' => 'land',
                'status' => 'for_sale',
                'city' => 'Douala',
                'reference_sale_price_xaf' => 85000000,
            ])
            ->assertCreated();

        $id = $created->json('id');

        $this->actingAs($accountant)->getJson('/api/v1/properties')->assertOk();
        $this->actingAs($accountant)->getJson("/api/v1/properties/{$id}")->assertOk();
        $this->actingAs($accountant)->postJson('/api/v1/properties', [
            'name' => 'Blocked',
            'ownership_type' => 'own',
            'property_type' => 'land',
            'status' => 'available',
            'city' => 'Yaoundé',
        ])->assertForbidden();
        $this->actingAs($accountant)->putJson("/api/v1/properties/{$id}", ['name' => 'Hacked'])->assertForbidden();
        $this->actingAs($accountant)->postJson("/api/v1/properties/{$id}/archive", ['reason' => 'Test'])->assertForbidden();
    }

    public function test_status_change_archive_restore_and_timeline(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $id = $this->actingAs($dg)
            ->postJson('/api/v1/properties', [
                'name' => 'Villa Bastos',
                'ownership_type' => 'own',
                'property_type' => 'house',
                'status' => 'available',
                'city' => 'Yaoundé',
                'neighborhood' => 'Bastos',
            ])
            ->assertCreated()
            ->json('id');

        $this->actingAs($dg)
            ->postJson("/api/v1/properties/{$id}/status", [
                'status' => 'rented',
                'reason' => 'Signature bail commercial',
            ])
            ->assertOk()
            ->assertJsonPath('status', 'rented');

        $this->actingAs($dg)
            ->getJson("/api/v1/properties/{$id}/timeline")
            ->assertOk()
            ->assertJsonFragment(['type' => 'status_changed']);

        $this->actingAs($dg)
            ->postJson("/api/v1/properties/{$id}/archive", ['reason' => 'Double saisie'])
            ->assertOk();

        $this->assertSoftDeleted('properties', ['id' => $id]);

        $this->actingAs($dg)
            ->postJson("/api/v1/properties/{$id}/restore")
            ->assertOk();

        $this->assertDatabaseHas('properties', ['id' => $id, 'deleted_at' => null]);
    }

    public function test_filters_and_media_upload(): void
    {
        Storage::fake('local');

        $manager = User::factory()->create();
        $manager->assignRole(RolesAndPermissions::ROLE_PROPERTY_MANAGER);

        $id = $this->actingAs($manager)
            ->postJson('/api/v1/properties', [
                'name' => 'Entrepôt Bonabéri',
                'ownership_type' => 'own',
                'property_type' => 'warehouse',
                'status' => 'available',
                'city' => 'Douala',
                'neighborhood' => 'Bonabéri',
                'area_sqm' => 1200,
                'reference_rent_xaf' => 1500000,
            ])
            ->assertCreated()
            ->json('id');

        $this->actingAs($manager)
            ->getJson('/api/v1/properties?city=Douala&property_type=warehouse&min_area=1000')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        $file = UploadedFile::fake()->image('facade.jpg', 800, 600);
        $mediaRes = $this->actingAs($manager)
            ->post("/api/v1/properties/{$id}/media", [
                'file' => $file,
                'category' => 'photo',
                'title' => 'Façade principale',
                'is_primary' => true,
            ])
            ->assertCreated()
            ->assertJsonPath('category', 'photo')
            ->assertJsonPath('is_primary', true);

        $mediaId = $mediaRes->json('id');
        $this->assertNotNull(Property::query()->find($id));

        $this->actingAs($manager)
            ->deleteJson("/api/v1/properties/{$id}/media/{$mediaId}")
            ->assertNoContent();
    }
}
