<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\FinancialAccount;
use App\Models\FinancialCategory;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\TreasurySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class TreasuryManagementTest extends TestCase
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

    public function test_balances_and_internal_transfer_exclude_ca_expenses_ca05(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $cash = FinancialAccount::query()->where('type', 'cash')->firstOrFail();
        $bank = FinancialAccount::query()->where('type', 'bank')->firstOrFail();
        $rentCat = FinancialCategory::query()->where('code', 'INC-RENT-HAB')->firstOrFail();
        $opsCat = FinancialCategory::query()->where('code', 'EXP-OPS-OFFICE')->firstOrFail();

        // 1. Income: 500 000 XAF in cash
        $this->actingAs($dg)->postJson('/api/v1/treasury/transactions', [
            'type' => 'income',
            'account_id' => $cash->id,
            'category_id' => $rentCat->id,
            'payment_method' => 'cash',
            'amount_xaf' => 500000,
            'transaction_date' => '2026-12-21',
            'label' => 'Loyer Décembre',
        ])->assertCreated();

        // 2. Expense with mandatory receipt (RG-07)
        $this->actingAs($dg)->postJson('/api/v1/treasury/transactions', [
            'type' => 'expense',
            'account_id' => $cash->id,
            'category_id' => $opsCat->id,
            'payment_method' => 'cash',
            'amount_xaf' => 100000,
            'transaction_date' => '2026-12-21',
            'label' => 'Fournitures bureau',
        ])->assertUnprocessable();

        $this->actingAs($dg)->postJson('/api/v1/treasury/transactions', [
            'type' => 'expense',
            'account_id' => $cash->id,
            'category_id' => $opsCat->id,
            'payment_method' => 'cash',
            'amount_xaf' => 100000,
            'transaction_date' => '2026-12-21',
            'label' => 'Fournitures bureau',
            'receipt' => UploadedFile::fake()->create('facture.pdf', 50, 'application/pdf'),
        ])->assertCreated();

        // 3. Internal transfer: 250 000 XAF from cash -> bank (RG-06)
        $this->actingAs($dg)->postJson('/api/v1/treasury/transfers', [
            'from_account_id' => $cash->id,
            'to_account_id' => $bank->id,
            'amount_xaf' => 250000,
            'transaction_date' => '2026-12-21',
            'label' => 'Versement banque',
        ])->assertCreated();

        // Cash = 500k - 100k - 250k = 150k | Bank = 250k | Total = 400k
        $this->assertSame(150000, $cash->fresh()->currentBalanceXaf());
        $this->assertSame(250000, $bank->fresh()->currentBalanceXaf());

        // CA-05: Report & totals EXCLUDE internal transfers
        $report = $this->actingAs($dg)->getJson('/api/v1/treasury/report')->assertOk()->json();
        $this->assertSame(500000, $report['totals']['income_xaf']);
        $this->assertSame(100000, $report['totals']['expense_xaf']);
        $this->assertSame(400000, $report['totals']['net_xaf']);

        // CSV Export works
        $this->actingAs($dg)->get('/api/v1/treasury/report/export')->assertOk();
    }

    public function test_rbac_property_manager_rent_only_and_no_transfer(): void
    {
        $pm = User::factory()->create();
        $pm->assignRole(RolesAndPermissions::ROLE_PROPERTY_MANAGER);

        $cash = FinancialAccount::query()->where('type', 'cash')->firstOrFail();
        $bank = FinancialAccount::query()->where('type', 'bank')->firstOrFail();
        $rentCat = FinancialCategory::query()->where('code', 'INC-RENT-HAB')->firstOrFail();
        $opsCat = FinancialCategory::query()->where('code', 'EXP-OPS-OFFICE')->firstOrFail();

        // Allowed: record rent income (saved as pending)
        $this->actingAs($pm)->postJson('/api/v1/treasury/transactions', [
            'type' => 'income',
            'account_id' => $cash->id,
            'category_id' => $rentCat->id,
            'payment_method' => 'cash',
            'amount_xaf' => 200000,
            'transaction_date' => '2026-12-21',
            'label' => 'Encaissement loyer',
        ])->assertCreated()->assertJsonPath('status', 'pending');

        // Forbidden: expense & transfer
        $this->actingAs($pm)->postJson('/api/v1/treasury/transactions', [
            'type' => 'expense',
            'account_id' => $cash->id,
            'category_id' => $opsCat->id,
            'payment_method' => 'cash',
            'amount_xaf' => 50000,
            'transaction_date' => '2026-12-21',
            'label' => 'Interdit',
        ])->assertForbidden();

        $this->actingAs($pm)->postJson('/api/v1/treasury/transfers', [
            'from_account_id' => $cash->id,
            'to_account_id' => $bank->id,
            'amount_xaf' => 50000,
            'transaction_date' => '2026-12-21',
            'label' => 'Interdit',
        ])->assertForbidden();
    }
}
