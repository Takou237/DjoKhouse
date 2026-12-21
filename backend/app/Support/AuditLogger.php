<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Helper centralisé d'audit applicatif append-only (zéro UPDATE après INSERT).
 */
final class AuditLogger
{
    /**
     * @param  array<string, mixed>  $properties
     */
    public static function log(
        string $event,
        string $description,
        ?Model $subject = null,
        ?User $causer = null,
        array $properties = [],
        ?Request $request = null,
        string $logName = 'system',
    ): AuditLog {
        $req = $request ?? (app()->bound('request') ? request() : null);
        $actor = $causer ?? (Auth::user() instanceof User ? Auth::user() : null);
        $ip = $req?->ip();
        $userAgent = $req ? mb_substr((string) $req->userAgent(), 0, 500) : null;
        $roleName = $actor?->primaryRoleName();

        $logger = activity($logName)
            ->event($event)
            ->withProperties($properties)
            ->tap(function (AuditLog $activity) use ($ip, $userAgent, $roleName): void {
                $activity->setAttribute('ip_address', $ip);
                $activity->setAttribute('user_agent', $userAgent);
                $activity->setAttribute('role_name', $roleName);
            });

        if ($subject) {
            $logger->performedOn($subject);
        }

        if ($actor) {
            $logger->causedBy($actor);
        }

        /** @var AuditLog $entry */
        $entry = $logger->log($description);

        return $entry;
    }
}
