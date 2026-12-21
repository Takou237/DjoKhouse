<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Property;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class LandRegistryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_dg_can_manage_land_dossier_lifecycle(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $property = Property::query()->create([
            'reference' => 'DJK-BIEN-2026-0001',
            'name' => 'Lotissement Kribi Plage',
            'ownership_type' => 'own',
            'property_type' => 'land',
            'status' => 'for_sale',
            'city' => 'Kribi',
            'neighborhood' => 'Mpalla',
            'area_sqm' => 5000,
            'land_title_number' => 'TF-4521/OCEAN',
            'created_by' => $dg->id,
        ]);

        $created = $this->actingAs($dg)->postJson('/api/v1/land-dossiers', [
            'property_id' => $property->id,
            'title' => 'Dossier TF Kribi Plage',
            'land_title_number' => 'TF-4521/OCEAN',
            'lot_number' => 'Îlot A / Lot 12',
            'conservation_office' => 'Océan - Kribi',
            'area_sqm' => 5000,
            'legal_status' => 'subdivision_in_progress',
            'development_stage' => 'demarcation_vrd',
            'notary_name' => 'Me Kamga',
            'notary_step' => 'technical_file',
            'acquisition_price_xaf' => 25000000,
        ])->assertCreated()->json();

        $this->assertStringStartsWith('DJK-FON-', $created['reference']);
        $this->assertSame('demarcation_vrd', $created['development_stage']);

        $this->actingAs($dg)->putJson("/api/v1/land-dossiers/{$created['id']}", [
            'legal_status' => 'tf_established',
            'development_stage' => 'marketing',
            'notary_step' => 'mutation_tf',
        ])->assertOk()
            ->assertJsonPath('legal_status', 'tf_established')
            ->assertJsonPath('development_stage', 'marketing')
            ->assertJsonPath('notary_step', 'mutation_tf');

        $this->actingAs($dg)->getJson('/api/v1/land-dossiers')
            ->assertOk()
            ->assertJsonPath('summary.total', 1)
            ->assertJsonPath('summary.tf_established', 1);

        $this->actingAs($dg)->postJson("/api/v1/land-dossiers/{$created['id']}/archive", [
            'reason' => 'Clôture du lotissement',
        ])->assertOk();

        $this->actingAs($dg)->postJson("/api/v1/land-dossiers/{$created['id']}/restore")
            ->assertOk()
            ->assertJsonPath('deleted_at', null);
    }
}
