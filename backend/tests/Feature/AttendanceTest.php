<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class AttendanceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_employee_can_check_in_once_and_check_out(): void
    {
        $emp = User::factory()->create();
        $emp->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $this->actingAs($emp)
            ->postJson('/api/v1/attendance/check-in', [
                'work_mode' => 'field',
                'note' => 'Descente Bonamoussadi',
            ])
            ->assertCreated()
            ->assertJsonPath('status', 'field_mission');

        // Anti-doublon
        $this->actingAs($emp)
            ->postJson('/api/v1/attendance/check-in', ['work_mode' => 'office'])
            ->assertStatus(409);

        $this->actingAs($emp)
            ->postJson('/api/v1/attendance/check-out')
            ->assertOk();

        // Commercial ne peut pas voir la vue équipe RH/DG
        $this->actingAs($emp)
            ->getJson('/api/v1/attendance')
            ->assertForbidden();

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $this->actingAs($dg)
            ->getJson('/api/v1/attendance')
            ->assertOk()
            ->assertJsonPath('stats.total', 1);
    }
}
