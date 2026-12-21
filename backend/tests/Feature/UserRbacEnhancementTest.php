<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\CommercialZone;
use App\Models\Project;
use App\Models\ServiceLocation;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class UserRbacEnhancementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_new_module_permissions_are_seeded(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        foreach ([
            'events.view',
            'zones.view',
            'prospects.view',
            'prospects.convert',
            'map.view',
            'reports.validate',
            'attendance.manage',
            'quotes.convert',
            'invoices.validate',
            'land_registry.view',
        ] as $permission) {
            $this->assertTrue($dg->hasPermissionTo($permission), "DG should have {$permission}");
        }
    }

    public function test_dg_can_update_user_direct_permissions_and_assignments_with_audit_log(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $target = User::factory()->create();
        $target->assignRole(RolesAndPermissions::ROLE_ASSISTANT);

        $zone = CommercialZone::query()->create([
            'name' => 'Zone Akwa',
            'city' => 'Douala',
            'quarters' => ['Akwa'],
            'is_active' => true,
        ]);

        $location = ServiceLocation::query()->create([
            'name' => 'Agence Bonanjo',
            'type' => 'agency',
            'city' => 'Douala',
            'address' => 'Boulevard de la Liberté',
            'latitude' => 4.0483,
            'longitude' => 9.7043,
            'is_active' => true,
        ]);

        $project = Project::query()->create([
            'reference' => 'DJK-PRJ-2026-0099',
            'title' => 'Résidence DjoKhouse Test',
            'type' => 'construction',
            'status' => 'study',
            'created_by' => $dg->id,
        ]);

        $response = $this->actingAs($dg)->patchJson("/api/v1/users/{$target->id}", [
            'roles' => [RolesAndPermissions::ROLE_COMMERCIAL],
            'direct_permissions' => ['reports.validate', 'attendance.manage'],
            'commercial_zone_id' => $zone->id,
            'service_location_id' => $location->id,
            'project_id' => $project->id,
        ])->assertOk();

        $response
            ->assertJsonPath('data.roles.0', RolesAndPermissions::ROLE_COMMERCIAL)
            ->assertJsonPath('data.commercial_zone_id', $zone->id)
            ->assertJsonPath('data.commercial_zone_name', 'Zone Akwa')
            ->assertJsonPath('data.service_location_id', $location->id)
            ->assertJsonPath('data.service_location_name', 'Agence Bonanjo')
            ->assertJsonPath('data.project_id', $project->id);

        $direct = $response->json('data.direct_permissions');
        $this->assertContains('reports.validate', $direct);
        $this->assertContains('attendance.manage', $direct);

        $this->assertTrue($target->fresh()->hasPermissionTo('reports.validate'));

        $audit = AuditLog::query()
            ->where('event', 'user_updated')
            ->where('subject_id', $target->id)
            ->latest('id')
            ->first();

        $this->assertNotNull($audit);
        $this->assertSame($zone->id, $audit->properties['new_assignments']['commercial_zone_id'] ?? null);
        $this->assertContains('reports.validate', $audit->properties['new_direct_permissions'] ?? []);
    }
}
