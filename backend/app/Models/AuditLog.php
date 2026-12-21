<?php

declare(strict_types=1);

namespace App\Models;

use LogicException;
use Spatie\Activitylog\Models\Activity;

/**
 * Journal d'audit strictement immuable (append-only) — CDC section 7 & CA-03.
 */
final class AuditLog extends Activity
{
    protected $table = 'audit_logs';

    protected static function booted(): void
    {
        self::updating(function (): void {
            throw new LogicException('Audit logs are strictly immutable and cannot be modified.');
        });

        self::deleting(function (): void {
            throw new LogicException('Audit logs are strictly immutable and cannot be deleted.');
        });
    }
}
