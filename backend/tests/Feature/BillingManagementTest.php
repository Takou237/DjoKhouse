<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Client;
use App\Models\FinancialAccount;
use App\Models\Invoice;
use App\Models\Transaction;
use App\Models\User;
use App\Services\BillingCalculator;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsAndTaxRatesSeeder;
use Database\Seeders\TreasurySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class BillingManagementTest extends TestCase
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

    public function test_billing_calculator_matches_cdc_cameroon_tax_example(): void
    {
        $calc = BillingCalculator::compute(
            [['unit_price_xaf' => 500000, 'quantity' => 1]],
            0,
            true,
            true,
            '2026-12-21',
        );

        $this->assertSame(500000, $calc['subtotal_xaf']);
        $this->assertSame(96250, $calc['vat_amount_xaf']);
        $this->assertSame(596250, $calc['total_ttc_xaf']);
        $this->assertSame(50000, $calc['withholding_amount_xaf']);
        $this->assertSame(546250, $calc['net_payable_xaf']);
    }

    public function test_quote_creation_conversion_and_pdf(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $client = Client::query()->create([
            'reference' => 'DJK-CLI-2026-0001',
            'is_company' => false,
            'display_name' => 'Jean Kamga',
            'categories' => ['prospect'],
            'phone' => '+237 699 00 11 22',
            'created_by' => $dg->id,
        ]);

        $quoteRes = $this->actingAs($dg)->postJson('/api/v1/quotes', [
            'title' => 'Devis location local commercial Bonanjo',
            'client_id' => $client->id,
            'issue_date' => '2026-12-21',
            'apply_vat' => true,
            'apply_withholding' => true,
            'items' => [
                ['label' => 'Loyer mensuel local commercial', 'unit_price_xaf' => 500000, 'quantity' => 1],
            ],
        ])->assertCreated();

        $quoteId = (int) $quoteRes->json('id');
        $this->assertStringStartsWith('DJK-DEV-', (string) $quoteRes->json('reference'));
        $this->assertSame(546250, $quoteRes->json('net_payable_xaf'));

        $this->actingAs($dg)->get('/api/v1/quotes/'.$quoteId.'/pdf')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        $convertRes = $this->actingAs($dg)->postJson('/api/v1/quotes/'.$quoteId.'/convert')
            ->assertCreated();

        $invoiceId = (int) $convertRes->json('invoice_id');
        $this->assertStringStartsWith('DJK-FAC-', (string) $convertRes->json('invoice_reference'));

        $this->assertDatabaseHas('quotes', [
            'id' => $quoteId,
            'status' => 'converted',
            'converted_invoice_id' => $invoiceId,
        ]);

        $this->assertDatabaseHas('invoices', [
            'id' => $invoiceId,
            'quote_id' => $quoteId,
            'net_payable_xaf' => 546250,
            'status' => 'unpaid',
            'validation_status' => 'pending',
        ]);
    }

    public function test_invoice_validation_partial_payment_receipt_and_treasury_booking(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $account = FinancialAccount::query()->firstOrFail();

        $invRes = $this->actingAs($dg)->postJson('/api/v1/invoices', [
            'title' => 'Facture acquisition lot Makepe',
            'client_name' => 'Marie Ndongo',
            'client_phone' => '+237 677 11 22 33',
            'invoice_date' => '2026-12-21',
            'apply_vat' => false,
            'apply_withholding' => false,
            'items' => [
                ['label' => 'Lot terrain 500 m²', 'unit_price_xaf' => 1000000, 'quantity' => 1],
            ],
        ])->assertCreated();

        $invoiceId = (int) $invRes->json('id');

        // Reject requires reason, then validate
        $this->actingAs($dg)->postJson('/api/v1/invoices/'.$invoiceId.'/reject', ['reason' => 'Vérifier le prix'])
            ->assertOk()
            ->assertJsonPath('validation_status', 'rejected');

        $this->actingAs($dg)->postJson('/api/v1/invoices/'.$invoiceId.'/validate')
            ->assertOk()
            ->assertJsonPath('validation_status', 'validated');

        // Partial payment
        $pay1 = $this->actingAs($dg)->postJson('/api/v1/invoices/'.$invoiceId.'/payments', [
            'amount_xaf' => 400000,
            'payment_method' => 'mtn_momo',
            'treasury_account_id' => $account->id,
            'reference' => 'MOMO-123456',
            'book_to_treasury' => true,
        ])->assertCreated();

        $paymentId = (int) $pay1->json('payment_id');
        $this->assertStringStartsWith('DJK-REC-', (string) $pay1->json('receipt_number'));
        $this->assertSame('partial', $pay1->json('invoice.status'));
        $this->assertSame(600000, $pay1->json('invoice.balance_due_xaf'));

        $this->assertDatabaseHas('transactions', [
            'account_id' => $account->id,
            'type' => 'income',
            'amount_xaf' => 400000,
        ]);

        // Overpayment rejected
        $this->actingAs($dg)->postJson('/api/v1/invoices/'.$invoiceId.'/payments', [
            'amount_xaf' => 700000,
            'payment_method' => 'cash',
        ])->assertStatus(422);

        // Final payment closes invoice
        $pay2 = $this->actingAs($dg)->postJson('/api/v1/invoices/'.$invoiceId.'/payments', [
            'amount_xaf' => 600000,
            'payment_method' => 'cash',
            'treasury_account_id' => $account->id,
            'book_to_treasury' => true,
        ])->assertCreated();

        $this->assertSame('paid', $pay2->json('invoice.status'));
        $this->assertSame(0, $pay2->json('invoice.balance_due_xaf'));

        // PDF endpoints
        $this->actingAs($dg)->get('/api/v1/invoices/'.$invoiceId.'/pdf')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        $this->actingAs($dg)->get('/api/v1/invoices/'.$invoiceId.'/payments/'.$paymentId.'/receipt')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        $this->assertSame(2, Transaction::query()->where('amount_xaf', '>', 0)->where('label', 'like', '%'.Invoice::find($invoiceId)->reference.'%')->count());
    }

    public function test_commercial_cannot_validate_invoice(): void
    {
        $commercial = User::factory()->create();
        $commercial->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $invRes = $this->actingAs($commercial)->postJson('/api/v1/invoices', [
            'title' => 'Facture terrain test',
            'client_name' => 'Client Test',
            'apply_vat' => false,
            'items' => [
                ['label' => 'Réservation lot', 'unit_price_xaf' => 200000, 'quantity' => 1],
            ],
        ])->assertCreated();

        $invoiceId = (int) $invRes->json('id');

        $this->actingAs($commercial)->postJson('/api/v1/invoices/'.$invoiceId.'/validate')
            ->assertForbidden();
    }
}
