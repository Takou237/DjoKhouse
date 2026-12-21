<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Setting;
use App\Models\TaxRate;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsAndTaxRatesSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class SettingsAndTaxRatesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([
            RolesAndPermissionsSeeder::class,
            SettingsAndTaxRatesSeeder::class,
        ]);
    }

    public function test_defaults_and_cameroon_tax_rates_are_seeded(): void
    {
        $this->assertSame('DjoKhouse SARL', Setting::getValue('company.name'));
        $this->assertSame(250000, Setting::getValue('workflow.double_validation_threshold_xaf'));

        $vat = TaxRate::activeOn('vat', '2026-12-21', 'commercial_lease');
        $wht = TaxRate::activeOn('withholding', '2026-12-21', 'commercial_lease');

        $this->assertNotNull($vat);
        $this->assertSame(1925, $vat->rate_bps);
        $this->assertSame('19.25', $vat->percentageString());

        $this->assertNotNull($wht);
        $this->assertSame(1000, $wht->rate_bps);
        $this->assertSame('10.00', $wht->percentageString());
    }

    public function test_tax_rates_resolve_historically_by_effective_date(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        // Ajout d'un nouveau taux de TVA au 1er janvier 2027 (simulation loi de finances)
        $this->actingAs($dg)
            ->postJson('/api/v1/tax-rates', [
                'tax_type' => 'vat',
                'label_fr' => 'TVA 2027',
                'label_en' => '2027 VAT',
                'rate_bps' => 2000,
                'effective_from' => '2027-01-01',
                'effective_to' => null,
                'applies_to' => 'commercial_lease',
            ])
            ->assertCreated()
            ->assertJson(['percentage' => '20.00']);

        $this->assertSame('19.25', TaxRate::activeOn('vat', '2026-12-31', 'commercial_lease')?->percentageString());
        $this->assertSame('20.00', TaxRate::activeOn('vat', '2027-01-01', 'commercial_lease')?->percentageString());
    }

    public function test_dg_can_update_settings_and_audit_log_is_written(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $response = $this->actingAs($dg)
            ->putJson('/api/v1/settings', [
                'settings' => [
                    ['key' => 'company.rccm', 'value' => 'RC/DLA/2026/B/1234'],
                    ['key' => 'workflow.double_validation_threshold_xaf', 'value' => 500000],
                ],
            ])
            ->assertOk();

        $this->assertSame('RC/DLA/2026/B/1234', $response->json('settings')['company.rccm'] ?? null);

        $this->assertSame('RC/DLA/2026/B/1234', Setting::getValue('company.rccm'));
        $this->assertSame(500000, Setting::getValue('workflow.double_validation_threshold_xaf'));
        $this->assertTrue(AuditLog::query()->where('event', 'settings_updated')->exists());
    }

    public function test_non_authorized_role_cannot_modify_settings_or_tax_rates(): void
    {
        $commercial = User::factory()->create();
        $commercial->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $this->actingAs($commercial)
            ->putJson('/api/v1/settings', [
                'settings' => [['key' => 'company.name', 'value' => 'Hacked']],
            ])
            ->assertForbidden();

        $this->actingAs($commercial)
            ->postJson('/api/v1/tax-rates', [
                'tax_type' => 'vat',
                'label_fr' => 'Test',
                'label_en' => 'Test',
                'rate_bps' => 500,
                'effective_from' => '2027-01-01',
                'applies_to' => 'commercial_lease',
            ])
            ->assertForbidden();
    }

    public function test_dg_can_upload_logo_to_private_storage(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $file = UploadedFile::fake()->image('logo.png', 200, 200);

        $res = $this->actingAs($dg)
            ->post('/api/v1/settings/assets/logo', ['file' => $file], ['Accept' => 'application/json'])
            ->assertOk();

        $path = (string) $res->json('path');
        $this->assertNotEmpty($path);
        Storage::disk('local')->assertExists($path);
        $this->assertSame($path, Setting::getValue('company.logo_path'));
    }
}
