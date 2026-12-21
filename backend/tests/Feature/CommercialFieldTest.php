<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class CommercialFieldTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_zone_creation_assignment_and_event_lifecycle(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $sales = User::factory()->create(['name' => 'Paul Commercial']);
        $sales->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $zoneRes = $this->actingAs($dg)->postJson('/api/v1/commercial-zones', [
            'name' => 'Douala Nord',
            'city' => 'Douala',
            'districts' => 'Bonamoussadi, Makepe, Logpom',
            'latitude' => 4.0833,
            'longitude' => 9.7333,
        ])->assertCreated();

        $zoneId = (int) $zoneRes->json('id');

        $this->actingAs($dg)->postJson("/api/v1/commercial-zones/{$zoneId}/members", [
            'user_id' => $sales->id,
            'monthly_prospect_target' => 25,
            'monthly_sales_target_xaf' => 5000000,
        ])->assertOk()
            ->assertJsonPath('assignments.0.user_id', $sales->id);

        $eventRes = $this->actingAs($dg)->postJson('/api/v1/events', [
            'title' => 'Journée Portes Ouvertes Makepe',
            'type' => 'open_house',
            'status' => 'upcoming',
            'starts_at' => '2027-01-15T09:00:00Z',
            'city' => 'Douala',
            'venue' => 'Résidence DjoKhouse Makepe',
            'latitude' => 4.089,
            'longitude' => 9.741,
            'zone_id' => $zoneId,
            'budget_planned_xaf' => 500000,
            'prospect_target' => 50,
            'team_user_ids' => [$sales->id],
        ])->assertCreated();

        $eventId = (int) $eventRes->json('id');
        $this->assertStringStartsWith('DJK-EVT-', (string) $eventRes->json('reference'));
        $this->assertCount(1, $eventRes->json('team'));

        $this->actingAs($dg)->postJson("/api/v1/events/{$eventId}/status", [
            'status' => 'in_progress',
        ])->assertOk()->assertJsonPath('status', 'in_progress');

        $this->actingAs($dg)->getJson('/api/v1/events?status=in_progress')
            ->assertOk()
            ->assertJsonPath('counts.in_progress', 1)
            ->assertJsonCount(1, 'data');

        $this->actingAs($dg)->getJson('/api/v1/commercial-performances')
            ->assertOk()
            ->assertJsonFragment(['name' => 'Paul Commercial', 'events_count' => 1]);

        $this->actingAs($dg)->postJson("/api/v1/events/{$eventId}/archive", [
            'reason' => 'Clôture archive annuelle',
        ])->assertOk()->assertJsonPath('archived', true);
    }

    public function test_accountant_cannot_create_commercial_event(): void
    {
        $accountant = User::factory()->create();
        $accountant->assignRole(RolesAndPermissions::ROLE_ACCOUNTANT);

        $this->actingAs($accountant)->postJson('/api/v1/events', [
            'title' => 'Interdit',
            'starts_at' => '2027-01-15T09:00:00Z',
        ])->assertForbidden();
    }
}
