<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\TwoFactorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

final class AuthController extends Controller
{
    public function __construct(
        private readonly TwoFactorService $twoFactor,
    ) {}

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::withTrashed()->where('email', $credentials['email'])->first();

        if ($user && $user->isLocked()) {
            AuditLogger::log('login_blocked_locked', 'Tentative de connexion sur compte verrouillé', $user, $user, [], $request, 'auth');

            return response()->json([
                'message' => __('auth_djk.account_locked'),
                'code' => 'ACCOUNT_LOCKED',
                'locked_until' => $user->locked_until?->toIso8601String(),
            ], 423);
        }

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            if ($user) {
                $attempts = $user->failed_login_attempts + 1;
                $updates = ['failed_login_attempts' => $attempts];
                if ($attempts >= 5) {
                    $updates['locked_until'] = now()->addMinutes(15);
                }
                $user->forceFill($updates)->save();
            }

            AuditLogger::log('login_failed', 'Échec de connexion', $user, null, [
                'email' => $credentials['email'],
            ], $request, 'auth');

            return response()->json([
                'message' => __('auth_djk.invalid_credentials'),
                'code' => 'INVALID_CREDENTIALS',
            ], 401);
        }

        if (! $user->is_active || $user->trashed()) {
            AuditLogger::log('login_blocked_inactive', 'Tentative de connexion sur compte inactif/archivé', $user, $user, [], $request, 'auth');

            return response()->json([
                'message' => __('auth_djk.account_inactive'),
                'code' => 'ACCOUNT_INACTIVE',
            ], 403);
        }

        // Succès mot de passe → reset compteur d'échecs
        $user->forceFill([
            'failed_login_attempts' => 0,
            'locked_until' => null,
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->save();

        // Support SPA session cookie (recommandé)
        if ($request->hasSession()) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();
            $request->session()->put('two_factor_verified', false);
        }

        $needsSetup = $user->requiresTwoFactor() && ! $user->hasTwoFactorEnabled();
        $needsChallenge = $user->hasTwoFactorEnabled();

        // Si aucune 2FA active ni obligatoire, session directement vérifiée
        if (! $needsSetup && ! $needsChallenge && $request->hasSession()) {
            $request->session()->put('two_factor_verified', true);
        }

        AuditLogger::log('login_success', 'Connexion réussie', $user, $user, [
            'two_factor_setup_required' => $needsSetup,
            'two_factor_required' => $needsChallenge,
        ], $request, 'auth');

        return response()->json([
            'user' => new UserResource($user->load('roles', 'permissions')),
            'two_factor_setup_required' => $needsSetup,
            'two_factor_required' => $needsChallenge,
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $verified = ! $user->hasTwoFactorEnabled()
            || ($request->hasSession() && (bool) $request->session()->get('two_factor_verified'));

        return response()->json([
            'user' => new UserResource($user->load('roles', 'permissions')),
            'two_factor_verified' => $verified,
            'two_factor_setup_required' => $user->requiresTwoFactor() && ! $user->hasTwoFactorEnabled(),
            'two_factor_required' => $user->hasTwoFactorEnabled() && ! $verified,
        ]);
    }

    public function setupTwoFactor(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $secret = $this->twoFactor->generateSecret();

        $user->forceFill([
            'two_factor_secret' => $secret,
            'two_factor_confirmed_at' => null,
        ])->save();

        $otpAuthUrl = $this->twoFactor->otpAuthUrl($user, $secret);
        $qrSvg = $this->twoFactor->renderQrSvg($otpAuthUrl, 220);

        AuditLogger::log('2fa_setup_initiated', 'Initialisation de la configuration 2FA TOTP', $user, $user, [], $request, 'auth');

        return response()->json([
            'secret' => $secret,
            'otpauth_url' => $otpAuthUrl,
            'qr_svg' => $qrSvg,
        ]);
    }

    public function confirmTwoFactor(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string'],
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! $user->two_factor_secret || ! $this->twoFactor->verifyCode($user->two_factor_secret, $data['code'])) {
            AuditLogger::log('2fa_confirm_failed', 'Échec confirmation 2FA', $user, $user, [], $request, 'auth');

            return response()->json([
                'message' => __('auth_djk.two_factor_invalid_code'),
                'code' => 'TWO_FACTOR_INVALID_CODE',
            ], 422);
        }

        $recovery = $this->twoFactor->generateRecoveryCodes(8);

        $user->forceFill([
            'two_factor_confirmed_at' => now(),
            'two_factor_recovery_codes' => $recovery['hashed'],
        ])->save();

        if ($request->hasSession()) {
            $request->session()->put('two_factor_verified', true);
        }

        AuditLogger::log('2fa_enabled', 'Double authentification 2FA activée', $user, $user, [], $request, 'auth');

        return response()->json([
            'message' => __('auth_djk.two_factor_enabled'),
            'recovery_codes' => $recovery['plain'],
            'user' => new UserResource($user->load('roles', 'permissions')),
        ]);
    }

    public function challengeTwoFactor(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string'],
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! $user->hasTwoFactorEnabled() || ! $user->two_factor_secret) {
            return response()->json([
                'message' => __('auth_djk.two_factor_setup_required'),
                'code' => 'TWO_FACTOR_SETUP_REQUIRED',
            ], 422);
        }

        $isTotp = $this->twoFactor->verifyCode($user->two_factor_secret, $data['code']);
        $usedRecovery = ! $isTotp && $this->twoFactor->consumeRecoveryCode($user, $data['code']);

        if (! $isTotp && ! $usedRecovery) {
            AuditLogger::log('2fa_failed', 'Code 2FA invalide lors du challenge', $user, $user, [], $request, 'auth');

            return response()->json([
                'message' => __('auth_djk.two_factor_invalid_code'),
                'code' => 'TWO_FACTOR_INVALID_CODE',
            ], 422);
        }

        if ($request->hasSession()) {
            $request->session()->put('two_factor_verified', true);
        }

        AuditLogger::log('2fa_verified', $usedRecovery ? '2FA validée par code de secours' : '2FA validée par TOTP', $user, $user, [
            'used_recovery_code' => $usedRecovery,
        ], $request, 'auth');

        return response()->json([
            'message' => 'OK',
            'used_recovery_code' => $usedRecovery,
            'user' => new UserResource($user->load('roles', 'permissions')),
        ]);
    }

    public function disableTwoFactor(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->requiresTwoFactor()) {
            return response()->json([
                'message' => __('auth_djk.two_factor_cannot_disable'),
                'code' => 'TWO_FACTOR_MANDATORY',
            ], 422);
        }

        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        AuditLogger::log('2fa_disabled', 'Double authentification 2FA désactivée', $user, $user, [], $request, 'auth');

        return response()->json([
            'message' => __('auth_djk.two_factor_disabled'),
        ]);
    }

    public function updateLocale(Request $request): JsonResponse
    {
        $data = $request->validate([
            'locale' => ['required', 'in:fr,en'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $user->update(['locale' => $data['locale']]);

        return response()->json([
            'locale' => $user->locale,
        ]);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'confirmed', Password::min(10)->mixedCase()->numbers()->symbols()],
        ]);

        /** @var User $user */
        $user = $request->user();
        $user->forceFill(['password' => $data['password']])->save();

        AuditLogger::log('password_changed', 'Mot de passe modifié par l’utilisateur', $user, $user, [], $request, 'auth');

        return response()->json(['message' => 'OK']);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user instanceof User) {
            AuditLogger::log('logout', 'Déconnexion', $user, $user, [], $request, 'auth');
        }

        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json([
            'message' => __('auth_djk.logged_out'),
        ]);
    }
}
