<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CommercialZone;
use App\Models\CommercialZoneAssignment;
use App\Models\Prospect;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class ProspectManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_prospect_lifecycle_and_conversion_preserves_history(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $created = $this->actingAs($dg)
            ->postJson('/api/v1/prospects', [
                'display_name' => 'Jean Mbarga',
                'phone' => '+237 699 00 11 22',
                'city' => 'Douala',
                'district' => 'Bonamoussadi',
                'source' => 'event',
                'interest_type' => 'buy',
                'budget_xaf' => 25000000,
                'notes' => 'Intéressé par un terrain titré.',
            ])
            ->assertCreated();

        $prospectId = (int) $created->json('id');
        $this->assertStringStartsWith('DJK-PRO-', (string) $created->json('reference'));

        // Statut perdu exige un motif
        $this->actingAs($dg)
            ->postJson('/api/v1/prospects/'.$prospectId.'/status', [
                'status' => 'lost',
            ])
            ->assertStatus(422);

        $this->actingAs($dg)
            ->postJson('/api/v1/prospects/'.$prospectId.'/status', [
                'status' => 'negotiation',
                'comment' => 'Offre discutée.',
            ])
            ->assertOk()
            ->assertJsonPath('status', 'negotiation');

        $this->actingAs($dg)
            ->postJson('/api/v1/prospects/'.$prospectId.'/activities', [
                'type' => 'call',
                'content' => 'Appel de relance effectué, RDV confirmé.',
            ])
            ->assertCreated();

        $converted = $this->actingAs($dg)
            ->postJson('/api/v1/prospects/'.$prospectId.'/convert', [
                'target_category' => 'buyer',
            ])
            ->assertOk();

        $clientId = (int) $converted->json('client.id');
        $this->assertGreaterThan(0, $clientId);
        $this->assertSame('converted', $converted->json('prospect.status'));
        $this->assertContains('buyer', $converted->json('client.categories'));

        $this->assertDatabaseHas('client_notes', [
            'client_id' => $clientId,
            'channel' => 'call',
        ]);
    }

    public function test_commercial_sees_only_own_and_zone_prospects_while_dg_sees_all(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $comA = User::factory()->create();
        $comA->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $comB = User::factory()->create();
        $comB->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $zoneA = CommercialZone::query()->create([
            'name' => 'Zone Akwa',
            'city' => 'Douala',
            'districts' => 'Akwa',
            'is_active' => true,
        ]);

        CommercialZoneAssignment::query()->create([
            'zone_id' => $zoneA->id,
            'user_id' => $comA->id,
        ]);

        $pZoneA = Prospect::query()->create([
            'reference' => 'DJK-PRO-2026-0001',
            'display_name' => 'Prospect Zone A',
            'status' => 'new',
            'source' => 'zone',
            'interest_type' => 'rent',
            'budget_xaf' => 300000,
            'assigned_to' => $comB->id,
            'commercial_zone_id' => $zoneA->id,
        ]);

        $pOther = Prospect::query()->create([
            'reference' => 'DJK-PRO-2026-0002',
            'display_name' => 'Prospect Autre Zone',
            'status' => 'new',
            'source' => 'website',
            'interest_type' => 'buy',
            'budget_xaf' => 15000000,
            'assigned_to' => $comB->id,
        ]);

        $listA = $this->actingAs($comA)->getJson('/api/v1/prospects')->assertOk();
        $idsA = collect($listA->json('data'))->pluck('id')->all();
        $this->assertContains($pZoneA->id, $idsA);
        $this->assertNotContains($pOther->id, $idsA);

        $this->actingAs($comA)->getJson('/api/v1/prospects/'.$pOther->id)->assertForbidden();

        $listDg = $this->actingAs($dg)->getJson('/api/v1/prospects')->assertOk();
        $this->assertCount(2, $listDg->json('data'));
    }

    public function test_accountant_is_read_only_on_prospects(): void
    {
        $accountant = User::factory()->create();
        $accountant->assignRole(RolesAndPermissions::ROLE_ACCOUNTANT);

        $this->actingAs($accountant)->getJson('/api/v1/prospects')->assertOk();

        $this->actingAs($accountant)
            ->postJson('/api/v1/prospects', [
                'display_name' => 'Interdit',
            ])
            ->assertForbidden();
    }
}
