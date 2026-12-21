<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class ClientManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_company_requires_rccm_and_niu(): void
    {
        $commercial = User::factory()->create();
        $commercial->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $this->actingAs($commercial)
            ->postJson('/api/v1/clients', [
                'is_company' => true,
                'categories' => ['owner'],
                'company_name' => 'SCI Bonapriso',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['rccm', 'niu']);

        $res = $this->actingAs($commercial)
            ->postJson('/api/v1/clients', [
                'is_company' => true,
                'categories' => ['owner', 'partner'],
                'company_name' => 'SCI Bonapriso',
                'legal_form' => 'SCI',
                'rccm' => 'RC/DLA/2026/B/9001',
                'niu' => 'M012600009001A',
                'city' => 'Douala',
            ])
            ->assertCreated();

        $this->assertStringStartsWith('DJK-CLI-', (string) $res->json('reference'));
        $this->assertSame('SCI Bonapriso', $res->json('display_name'));
    }

    public function test_accountant_is_read_only_on_clients_and_can_export(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $accountant = User::factory()->create();
        $accountant->assignRole(RolesAndPermissions::ROLE_ACCOUNTANT);

        $clientId = $this->actingAs($dg)
            ->postJson('/api/v1/clients', [
                'is_company' => false,
                'categories' => ['tenant'],
                'first_name' => 'Jean',
                'last_name' => 'Mbarga',
                'phone' => '+237690000001',
                'city' => 'Yaoundé',
            ])
            ->assertCreated()
            ->json('id');

        $this->actingAs($accountant)->getJson('/api/v1/clients')->assertOk();
        $this->actingAs($accountant)->getJson("/api/v1/clients/{$clientId}")->assertOk();
        $this->actingAs($accountant)->get('/api/v1/clients/export')->assertOk();
        $this->actingAs($accountant)->postJson('/api/v1/clients', [
            'is_company' => false,
            'categories' => ['prospect'],
            'first_name' => 'Blocked',
            'last_name' => 'User',
        ])->assertForbidden();
    }

    public function test_contacts_guarantors_documents_notes_and_archive(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $tenantId = $this->actingAs($dg)
            ->postJson('/api/v1/clients', [
                'is_company' => false,
                'categories' => ['tenant'],
                'first_name' => 'Marie',
                'last_name' => 'Ngo',
            ])
            ->assertCreated()
            ->json('id');

        $guarantorId = $this->actingAs($dg)
            ->postJson('/api/v1/clients', [
                'is_company' => false,
                'categories' => ['guarantor'],
                'first_name' => 'Paul',
                'last_name' => 'Tchuente',
            ])
            ->assertCreated()
            ->json('id');

        $this->actingAs($dg)
            ->postJson("/api/v1/clients/{$tenantId}/contacts", [
                'full_name' => 'Marie Ngo',
                'mobile_money_operator' => 'mtn',
                'mobile_money_number' => '670000000',
                'is_primary' => true,
            ])
            ->assertCreated();

        $this->actingAs($dg)
            ->postJson("/api/v1/clients/{$tenantId}/guarantors", [
                'guarantor_id' => $guarantorId,
                'relationship' => 'Oncle',
            ])
            ->assertCreated();

        $doc = UploadedFile::fake()->create('cni.pdf', 120, 'application/pdf');
        $this->actingAs($dg)
            ->post("/api/v1/clients/{$tenantId}/documents", [
                'file' => $doc,
                'doc_type' => 'cni',
                'title' => 'CNI Marie Ngo',
                'expires_at' => now()->addDays(10)->format('Y-m-d'),
            ])
            ->assertCreated()
            ->assertJsonPath('is_expiring_soon', true);

        $this->actingAs($dg)
            ->postJson("/api/v1/clients/{$tenantId}/notes", [
                'channel' => 'call',
                'content' => 'Visite confirmée vendredi 10h.',
            ])
            ->assertCreated();

        $this->actingAs($dg)
            ->postJson("/api/v1/clients/{$tenantId}/archive", ['reason' => 'Clôture dossier'])
            ->assertOk();

        $this->assertSoftDeleted('clients', ['id' => $tenantId]);

        $this->actingAs($dg)
            ->postJson("/api/v1/clients/{$tenantId}/restore")
            ->assertOk();
    }
}
