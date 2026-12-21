<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Client;
use App\Models\FinancialAccount;
use App\Models\Transaction;
use App\Models\User;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsAndTaxRatesSeeder;
use Database\Seeders\TreasurySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class OwnerStatementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([
            RolesAndPermissionsSeeder::class,
            SettingsAndTaxRatesSeeder::class,
            TreasurySeeder::class,
        ]);
    }

    public function test_crg_computes_exact_net_payable_and_books_commission_and_payout_ca05(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $owner = Client::query()->create([
            'reference' => 'DJK-CLI-2026-0001',
            'is_company' => false,
            'display_name' => 'Jean Mbarga',
            'first_name' => 'Jean',
            'last_name' => 'Mbarga',
            'categories' => ['owner'],
            'created_by' => $dg->id,
        ]);

        $bank = FinancialAccount::query()->where('type', 'bank')->firstOrFail();

        // Loyer mandant encaissé : 1 000 000 FCFA
        Transaction::query()->create([
            'reference' => SequenceGenerator::next('transaction'),
            'type' => 'income',
            'account_id' => $bank->id,
            'scope' => 'mandant',
            'owner_id' => $owner->id,
            'payment_method' => 'bank_transfer',
            'amount_xaf' => 1000000,
            'transaction_date' => '2026-12-05',
            'label' => 'Loyer Décembre Villa Bonapriso',
            'status' => 'validated',
            'validated_by' => $dg->id,
            'validated_at' => now('UTC'),
            'created_by' => $dg->id,
        ]);

        // Dépense imputée propriétaire : 150 000 FCFA
        Transaction::query()->create([
            'reference' => SequenceGenerator::next('transaction'),
            'type' => 'expense',
            'account_id' => $bank->id,
            'scope' => 'mandant',
            'owner_id' => $owner->id,
            'payment_method' => 'cash',
            'amount_xaf' => 150000,
            'transaction_date' => '2026-12-10',
            'label' => 'Réparation plomberie',
            'status' => 'validated',
            'validated_by' => $dg->id,
            'validated_at' => now('UTC'),
            'created_by' => $dg->id,
        ]);

        // Honoraires 10% = 100 000, Retenues = 50 000
        // Net = 1 000 000 - 100 000 - 150 000 - 50 000 = 700 000 FCFA
        $created = $this->actingAs($dg)->postJson('/api/v1/owner-statements', [
            'owner_id' => $owner->id,
            'period_start' => '2026-12-01',
            'period_end' => '2026-12-31',
            'period_label' => 'Décembre 2026',
            'management_fee_bps' => 1000,
            'withholdings_xaf' => 50000,
        ])->assertCreated()->json();

        $this->assertStringStartsWith('DJK-CRG-', $created['reference']);
        $this->assertSame(1000000, $created['gross_rent_collected_xaf']);
        $this->assertSame(100000, $created['management_fee_xaf']);
        $this->assertSame(150000, $created['expenses_deducted_xaf']);
        $this->assertSame(50000, $created['withholdings_xaf']);
        $this->assertSame(700000, $created['net_payable_xaf']);
        $this->assertNotNull($created['pdf_url']);

        // Validation DG -> génère l'écriture de commission (100 000 FCFA, scope own)
        $validated = $this->actingAs($dg)
            ->postJson("/api/v1/owner-statements/{$created['id']}/validate", [
                'account_id' => $bank->id,
            ])
            ->assertOk()
            ->assertJsonPath('status', 'validated')
            ->json();

        $this->assertNotNull($validated['commission_transaction_id']);
        $commTx = Transaction::query()->findOrFail($validated['commission_transaction_id']);
        $this->assertSame('own', $commTx->scope);
        $this->assertSame(100000, $commTx->amount_xaf);

        // Paiement du reversement net -> génère l'écriture expense mandant (700 000 FCFA)
        $paid = $this->actingAs($dg)
            ->postJson("/api/v1/owner-statements/{$created['id']}/pay", [
                'account_id' => $bank->id,
                'payment_method' => 'bank_transfer',
            ])
            ->assertOk()
            ->assertJsonPath('status', 'paid')
            ->json();

        $this->assertNotNull($paid['payout_transaction_id']);
        $payoutTx = Transaction::query()->findOrFail($paid['payout_transaction_id']);
        $this->assertSame('mandant', $payoutTx->scope);
        $this->assertSame(700000, $payoutTx->amount_xaf);
    }
}
