<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\TreasurySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class DashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([
            RolesAndPermissionsSeeder::class,
            TreasurySeeder::class,
        ]);
    }

    public function test_dg_receives_global_kpis_and_monthly_cashflow(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $this->actingAs($dg)
            ->getJson('/api/v1/dashboard/kpis')
            ->assertOk()
            ->assertJsonPath('permissions_scope.finance', true)
            ->assertJsonPath('permissions_scope.properties', true)
            ->assertJsonCount(6, 'monthly_cashflow');
    }

    public function test_project_manager_does_not_receive_finance_scope(): void
    {
        $pm = User::factory()->create();
        $pm->assignRole(RolesAndPermissions::ROLE_PROJECT_MANAGER);

        $this->actingAs($pm)
            ->getJson('/api/v1/dashboard/kpis')
            ->assertOk()
            ->assertJsonPath('permissions_scope.finance', false)
            ->assertJsonPath('permissions_scope.projects', true)
            ->assertJsonCount(0, 'monthly_cashflow');
    }
}
