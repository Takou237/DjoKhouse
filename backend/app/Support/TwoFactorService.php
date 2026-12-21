<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\User;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Support\Str;
use PragmaRX\Google2FA\Google2FA;

/**
 * Service de double authentification TOTP (Google Authenticator, Microsoft Authenticator, Authy)
 * avec codes de secours à usage unique stockés hachés.
 */
final class TwoFactorService
{
    public function __construct(
        private readonly Google2FA $google2fa = new Google2FA,
    ) {}

    public function generateSecret(): string
    {
        return $this->google2fa->generateSecretKey(32);
    }

    public function otpAuthUrl(User $user, string $secret): string
    {
        return $this->google2fa->getQRCodeUrl(
            company: (string) config('djokhouse.name', 'DjoKhouse SARL'),
            holder: $user->email,
            secret: $secret,
        );
    }

    public function renderQrSvg(string $otpAuthUrl, int $size = 200): string
    {
        $renderer = new ImageRenderer(
            new RendererStyle($size),
            new SvgImageBackEnd,
        );

        return (new Writer($renderer))->writeString($otpAuthUrl);
    }

    public function verifyCode(string $secret, string $code): bool
    {
        $normalized = preg_replace('/\s+/', '', $code) ?? '';
        if (! preg_match('/^\d{6}$/', $normalized)) {
            return false;
        }

        return (bool) $this->google2fa->verifyKey($secret, $normalized, 1);
    }

    /**
     * Génère 8 codes de secours lisibles et retourne [codes_clairs, codes_hachés].
     *
     * @return array{plain:list<string>, hashed:list<string>}
     */
    public function generateRecoveryCodes(int $count = 8): array
    {
        $plain = [];
        $hashed = [];

        for ($i = 0; $i < $count; $i++) {
            $code = strtoupper(Str::random(5).'-'.Str::random(5));
            $plain[] = $code;
            $hashed[] = hash('sha256', $code);
        }

        return ['plain' => $plain, 'hashed' => $hashed];
    }

    /**
     * Consomme un code de secours s'il est valide. Retourne true et met à jour l'utilisateur.
     */
    public function consumeRecoveryCode(User $user, string $inputCode): bool
    {
        $normalized = strtoupper(trim($inputCode));
        $inputHash = hash('sha256', $normalized);

        /** @var list<string> $stored */
        $stored = $user->two_factor_recovery_codes ?? [];
        $remaining = [];
        $matched = false;

        foreach ($stored as $hash) {
            if (! $matched && hash_equals($hash, $inputHash)) {
                $matched = true;

                continue;
            }
            $remaining[] = $hash;
        }

        if ($matched) {
            $user->forceFill(['two_factor_recovery_codes' => $remaining])->save();
        }

        return $matched;
    }
}
