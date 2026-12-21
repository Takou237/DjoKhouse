<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Contract;
use App\Models\ContractTemplate;
use App\Models\FinancialAccount;
use App\Models\Transaction;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\ContractTemplatesSeeder;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsAndTaxRatesSeeder;
use Database\Seeders\TreasurySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class ContractManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([
            RolesAndPermissionsSeeder::class,
            SettingsAndTaxRatesSeeder::class,
            ContractTemplatesSeeder::class,
            TreasurySeeder::class,
        ]);
    }

    public function test_bilingual_templates_are_seeded(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $fr = $this->actingAs($dg)->getJson('/api/v1/contract-templates?locale=fr')->assertOk()->json('data');
        $en = $this->actingAs($dg)->getJson('/api/v1/contract-templates?locale=en')->assertOk()->json('data');

        $this->assertCount(8, $fr);
        $this->assertCount(8, $en);
    }

    public function test_accountant_is_read_only_on_contracts_ca01(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $accountant = User::factory()->create();
        $accountant->assignRole(RolesAndPermissions::ROLE_ACCOUNTANT);

        $contractId = $this->actingAs($dg)->postJson('/api/v1/contracts', [
            'type' => 'lease_furnished',
            'locale' => 'fr',
            'title' => 'Bail Bonapriso A1',
            'rent_amount_xaf' => 350000,
            'deposit_amount_xaf' => 700000,
        ])->assertCreated()->json('id');

        // Accountant can view
        $this->actingAs($accountant)->getJson('/api/v1/contracts')->assertOk();
        $this->actingAs($accountant)->getJson("/api/v1/contracts/{$contractId}")->assertOk();

        // Accountant gets 403 on create / update / validate / archive
        $this->actingAs($accountant)->postJson('/api/v1/contracts', [
            'type' => 'lease_furnished',
            'title' => 'Forbidden',
        ])->assertForbidden();
        $this->actingAs($accountant)->putJson("/api/v1/contracts/{$contractId}", ['title' => 'No'])->assertForbidden();
        $this->actingAs($accountant)->postJson("/api/v1/contracts/{$contractId}/validate")->assertForbidden();
        $this->actingAs($accountant)->postJson("/api/v1/contracts/{$contractId}/archive", ['reason' => 'No'])->assertForbidden();
    }

    public function test_pdf_draft_has_no_stamp_and_validated_pdf_is_stamped_ca04(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $tpl = ContractTemplate::query()->where('code', 'lease_commercial_fr')->firstOrFail();

        $created = $this->actingAs($dg)->postJson('/api/v1/contracts', [
            'template_id' => $tpl->id,
            'type' => 'lease_commercial',
            'locale' => 'fr',
            'title' => 'Bail Commercial Akwa',
            'start_date' => '2027-01-01',
            'end_date' => '2028-12-31',
            'rent_amount_xaf' => 500000,
            'deposit_amount_xaf' => 1000000,
            'special_clauses' => '<script>alert("xss")</script>Clause propre',
        ])->assertCreated()->json();

        $contractId = $created['id'];
        $this->assertFalse($created['is_stamped']);
        $this->assertStringNotContainsString('<script>', $created['rendered_preview_html']);
        $this->assertStringContainsString('&lt;script&gt;', $created['rendered_preview_html']);

        $contract = Contract::query()->findOrFail($contractId);
        $this->assertStringStartsWith('DJK-CTR-', $contract->reference);
        Storage::disk('local')->assertExists($contract->pdf_path);

        // Validate by DG -> PDF regenerated officially stamped
        $validated = $this->actingAs($dg)->postJson("/api/v1/contracts/{$contractId}/validate")
            ->assertOk()
            ->assertJsonPath('status', 'validated')
            ->assertJsonPath('is_stamped', true)
            ->json();

        $this->assertNotNull($validated['pdf_url']);

        // Upload signed scan -> status becomes active
        $this->actingAs($dg)->postJson("/api/v1/contracts/{$contractId}/signed-scan", [
            'file' => UploadedFile::fake()->create('signed.pdf', 120, 'application/pdf'),
        ])->assertOk()->assertJsonPath('status', 'active');
    }

    public function test_validating_sale_mandate_books_commission_to_treasury(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $created = $this->actingAs($dg)->postJson('/api/v1/contracts', [
            'type' => 'sale_mandate',
            'locale' => 'fr',
            'title' => 'Mandat de vente Immeuble ANTIC',
            'total_amount_xaf' => 100000000,
            'commission_rate_bps' => 1000, // 10 %
        ])->assertCreated()->json();

        $response = $this->actingAs($dg)
            ->postJson("/api/v1/contracts/{$created['id']}/validate")
            ->assertOk()
            ->assertJsonPath('status', 'validated')
            ->assertJsonPath('commission_booked_xaf', 10000000);

        $tx = Transaction::query()
            ->where('contract_id', $created['id'])
            ->where('type', 'income')
            ->first();

        $this->assertNotNull($tx);
        $this->assertSame(10000000, $tx->amount_xaf);
        $this->assertSame('own', $tx->scope);
        $this->assertSame('validated', $tx->status);

        $cashAccount = FinancialAccount::query()->where('type', 'cash')->firstOrFail();
        $this->assertSame(10000000, $cashAccount->currentBalanceXaf());

        // Archiving / deleting the contract removes the commission from cash
        $this->actingAs($dg)
            ->postJson("/api/v1/contracts/{$created['id']}/archive", [
                'reason' => 'Annulation du mandat',
            ])
            ->assertOk()
            ->assertJsonPath('commission_reversed_xaf', 10000000);

        $this->assertSame(0, $cashAccount->fresh()->currentBalanceXaf());
        $this->assertSoftDeleted('transactions', ['id' => $tx->id]);

        // Restoring the contract restores the commission back to cash
        $this->actingAs($dg)
            ->postJson("/api/v1/contracts/{$created['id']}/restore")
            ->assertOk();

        $this->assertSame(10000000, $cashAccount->fresh()->currentBalanceXaf());
    }
}
