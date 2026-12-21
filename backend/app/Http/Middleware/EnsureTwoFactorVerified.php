<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforce la 2FA TOTP pour les rôles critiques (DG, Admin Système, Comptable)
 * et vérifie le challenge pour tout utilisateur ayant activé la 2FA.
 */
final class EnsureTwoFactorVerified
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return $next($request);
        }

        if (! $user->is_active || $user->trashed()) {
            return response()->json([
                'message' => __('auth_djk.account_inactive'),
                'code' => 'ACCOUNT_INACTIVE',
            ], 403);
        }

        // 1. Rôle critique sans 2FA activée → enrolment obligatoire
        if ($user->requiresTwoFactor() && ! $user->hasTwoFactorEnabled()) {
            return response()->json([
                'message' => __('auth_djk.two_factor_setup_required'),
                'code' => 'TWO_FACTOR_SETUP_REQUIRED',
            ], 403);
        }

        // 2. Utilisateur avec 2FA activée → vérification session ou ability token
        if ($user->hasTwoFactorEnabled()) {
            $token = $user->currentAccessToken();

            if ($token instanceof PersonalAccessToken) {
                if (! $token->can('2fa:verified')) {
                    return response()->json([
                        'message' => __('auth_djk.two_factor_required'),
                        'code' => 'TWO_FACTOR_REQUIRED',
                    ], 403);
                }
            } elseif ($request->hasSession() && ! $request->session()->get('two_factor_verified')) {
                return response()->json([
                    'message' => __('auth_djk.two_factor_required'),
                    'code' => 'TWO_FACTOR_REQUIRED',
                ], 403);
            }
        }

        return $next($request);
    }
}
