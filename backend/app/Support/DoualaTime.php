<?php

declare(strict_types=1);

namespace App\Support;

use Carbon\CarbonImmutable;
use DateTimeInterface;

/**
 * Conversion stricte UTC <-> Africa/Douala (UTC+1) — RG-03.
 */
final class DoualaTime
{
    public const STORAGE_TIMEZONE = 'UTC';

    public const DISPLAY_TIMEZONE = 'Africa/Douala';

    public static function nowUtc(): CarbonImmutable
    {
        return CarbonImmutable::now(self::STORAGE_TIMEZONE);
    }

    public static function toDisplay(DateTimeInterface $date): CarbonImmutable
    {
        return CarbonImmutable::instance($date)->setTimezone(self::DISPLAY_TIMEZONE);
    }

    public static function formatDisplay(DateTimeInterface $date, bool $withTime = false): string
    {
        $pattern = $withTime ? 'd/m/Y H:i' : 'd/m/Y';

        return self::toDisplay($date)->format($pattern);
    }
}
