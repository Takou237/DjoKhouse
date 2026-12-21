<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\RolesAndPermissions;
use App\Support\TwoFactorService;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

final class AuthAndTwoFactorTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['djokhouse.two_factor_enforced' => true]);
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_dg_without_2fa_is_forced_to_enroll_before_accessing_protected_routes(): void
    {
        $dg = User::factory()->create(['password' => 'StrongPass@2026!']);
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $login = $this->withHeaders(['Origin' => 'http://localhost:3000'])
            ->postJson('/api/v1/auth/login', [
                'email' => $dg->email,
                'password' => 'StrongPass@2026!',
            ]);

        $login->assertOk()
            ->assertJson([
                'two_factor_setup_required' => true,
                'two_factor_required' => false,
            ]);

        // Route protégée bloquée tant que la 2FA n'est pas configurée (CA-02)
        $this->withHeaders(['Origin' => 'http://localhost:3000'])
            ->getJson('/api/v1/users')
            ->assertForbidden()
            ->assertJson(['code' => 'TWO_FACTOR_SETUP_REQUIRED']);
    }

    public function test_totp_enrollment_challenge_and_recovery_code_flow(): void
    {
        $accountant = User::factory()->create(['password' => 'ComptaPass@2026!']);
        $accountant->assignRole(RolesAndPermissions::ROLE_ACCOUNTANT);

        $spa = ['Origin' => 'http://localhost:3000'];

        // 1. Login
        $this->withHeaders($spa)->postJson('/api/v1/auth/login', [
            'email' => $accountant->email,
            'password' => 'ComptaPass@2026!',
        ])->assertOk()->assertJson(['two_factor_setup_required' => true]);

        // 2. Setup 2FA
        $setup = $this->withHeaders($spa)->postJson('/api/v1/auth/2fa/setup')->assertOk();
        $secret = (string) $setup->json('secret');
        $this->assertNotEmpty($secret);
        $this->assertStringContainsString('<svg', (string) $setup->json('qr_svg'));

        // 3. Confirm with valid TOTP code
        $google2fa = new Google2FA;
        $validCode = $google2fa->getCurrentOtp($secret);

        $confirm = $this->withHeaders($spa)->postJson('/api/v1/auth/2fa/confirm', [
            'code' => $validCode,
        ])->assertOk();

        $recoveryCodes = $confirm->json('recovery_codes');
        $this->assertCount(8, $recoveryCodes);
        $this->assertTrue($accountant->fresh()->hasTwoFactorEnabled());

        // 4. Logout & re-login -> 2FA challenge required
        $this->withHeaders($spa)->postJson('/api/v1/auth/logout')->assertOk();

        $this->withHeaders($spa)->postJson('/api/v1/auth/login', [
            'email' => $accountant->email,
            'password' => 'ComptaPass@2026!',
        ])->assertOk()->assertJson([
            'two_factor_setup_required' => false,
            'two_factor_required' => true,
        ]);

        // 5. Challenge with one-time recovery code works once, fails the second time
        $firstRecovery = $recoveryCodes[0];
        $this->withHeaders($spa)->postJson('/api/v1/auth/2fa/challenge', [
            'code' => $firstRecovery,
        ])->assertOk()->assertJson(['used_recovery_code' => true]);

        $twoFactor = new TwoFactorService;
        $this->assertFalse($twoFactor->consumeRecoveryCode($accountant->fresh(), $firstRecovery));
    }

    public function test_account_locks_temporarily_after_five_failed_login_attempts(): void
    {
        $user = User::factory()->create(['password' => 'ValidPass@2026!']);
        $user->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'WrongPassword!',
            ])->assertUnauthorized();
        }

        $this->assertTrue($user->fresh()->isLocked());

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'ValidPass@2026!',
        ])->assertStatus(423)->assertJson(['code' => 'ACCOUNT_LOCKED']);
    }
}
