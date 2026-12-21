<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * Consultation en lecture seule stricte du journal d'audit (CA-03).
 */
final class AuditLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        Gate::authorize('audit.view');

        $query = AuditLog::query()->with('causer:id,name,email');

        if ($logName = (string) $request->query('log_name', '')) {
            $query->where('log_name', $logName);
        }

        if ($event = (string) $request->query('event', '')) {
            $query->where('event', $event);
        }

        if ($causerId = $request->query('causer_id')) {
            $query->where('causer_id', (int) $causerId);
        }

        if ($dateFrom = (string) $request->query('date_from', '')) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }

        if ($dateTo = (string) $request->query('date_to', '')) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('description', 'like', "%{$search}%")
                    ->orWhere('event', 'like', "%{$search}%")
                    ->orWhere('ip_address', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $logs = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'data' => $logs->getCollection()->map(fn (AuditLog $log): array => [
                'id' => $log->id,
                'log_name' => $log->log_name,
                'event' => $log->event,
                'description' => $log->description,
                'subject_type' => $log->subject_type,
                'subject_id' => $log->subject_id,
                'causer' => $log->causer ? [
                    'id' => $log->causer->id,
                    'name' => $log->causer->name,
                    'email' => $log->causer->email,
                ] : null,
                'role_name' => $log->getAttribute('role_name'),
                'ip_address' => $log->getAttribute('ip_address'),
                'user_agent' => $log->getAttribute('user_agent'),
                'properties' => $log->properties,
                'created_at' => $log->created_at?->toIso8601String(),
            ]),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }
}
