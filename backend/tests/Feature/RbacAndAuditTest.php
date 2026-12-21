<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use LogicException;
use Tests\TestCase;

final class RbacAndAuditTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_all_seven_roles_from_cdc_table_1_are_seeded(): void
    {
        $expected = [
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ADMIN_SYSTEM,
            RolesAndPermissions::ROLE_ACCOUNTANT,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
            RolesAndPermissions::ROLE_PROJECT_MANAGER,
            RolesAndPermissions::ROLE_COMMERCIAL,
            RolesAndPermissions::ROLE_ASSISTANT,
        ];

        foreach ($expected as $role) {
            $this->assertDatabaseHas('roles', ['name' => $role]);
        }
    }

    public function test_accountant_cannot_modify_contracts_or_access_audit_logs_ca01(): void
    {
        $accountant = User::factory()->create();
        $accountant->assignRole(RolesAndPermissions::ROLE_ACCOUNTANT);

        $this->assertTrue($accountant->hasPermissionTo('contracts.view'));
        $this->assertFalse($accountant->hasPermissionTo('contracts.update'));
        $this->assertFalse($accountant->hasPermissionTo('contracts.create'));
        $this->assertFalse($accountant->hasPermissionTo('audit.view'));

        $this->actingAs($accountant, 'sanctum')
            ->getJson('/api/v1/audit-logs')
            ->assertForbidden();
    }

    public function test_dg_can_view_audit_logs_and_logs_are_strictly_immutable_ca03(): void
    {
        $dg = User::factory()->create([
            'two_factor_secret' => 'ABCDEFGHIJKLMNOP',
            'two_factor_confirmed_at' => now(),
        ]);
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $entry = AuditLogger::log('custom_test', 'Test immutabilité audit', $dg, $dg, [
            'old' => ['status' => 'draft'],
            'new' => ['status' => 'validated'],
        ]);

        $this->withHeaders(['Origin' => 'http://localhost:3000'])
            ->withSession(['two_factor_verified' => true])
            ->actingAs($dg, 'web')
            ->getJson('/api/v1/audit-logs')
            ->assertOk()
            ->assertJsonFragment(['event' => 'custom_test']);

        // Tentative de modification interdite
        $this->expectException(LogicException::class);
        $entry->update(['description' => 'Tampered']);
    }

    public function test_audit_log_cannot_be_deleted(): void
    {
        $entry = AuditLogger::log('delete_test', 'Immutable row');

        $this->expectException(LogicException::class);
        $entry->delete();
    }

    public function test_user_archiving_requires_reason_and_dg_can_restore(): void
    {
        $dg = User::factory()->create([
            'two_factor_secret' => 'ABCDEFGHIJKLMNOP',
            'two_factor_confirmed_at' => now(),
        ]);
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $target = User::factory()->create();
        $target->assignRole(RolesAndPermissions::ROLE_ASSISTANT);

        $spa = ['Origin' => 'http://localhost:3000'];

        // Sans motif -> 422
        $this->withHeaders($spa)
            ->withSession(['two_factor_verified' => true])
            ->actingAs($dg, 'web')
            ->deleteJson("/api/v1/users/{$target->id}")
            ->assertUnprocessable();

        // Avec motif -> soft delete
        $this->withHeaders($spa)
            ->withSession(['two_factor_verified' => true])
            ->actingAs($dg, 'web')
            ->deleteJson("/api/v1/users/{$target->id}", ['reason' => 'Fin de contrat'])
            ->assertOk();

        $this->assertSoftDeleted('users', ['id' => $target->id]);
        $this->assertSame('Fin de contrat', User::withTrashed()->find($target->id)?->archive_reason);

        // Restauration par la DG
        $this->withHeaders($spa)
            ->withSession(['two_factor_verified' => true])
            ->actingAs($dg, 'web')
            ->postJson("/api/v1/users/{$target->id}/restore")
            ->assertOk();

        $this->assertNull($target->fresh()?->deleted_at);
        $this->assertDatabaseHas('audit_logs', ['event' => 'user_archived']);
        $this->assertDatabaseHas('audit_logs', ['event' => 'user_restored']);
        $this->assertGreaterThan(0, AuditLog::query()->count());
    }
}
