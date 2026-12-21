<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AttendanceRecord;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class AttendanceController extends Controller
{
    public function me(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $todayDate = CarbonImmutable::now('Africa/Douala')->toDateString();

        $today = AttendanceRecord::query()
            ->where('user_id', $actor->id)
            ->whereDate('work_date', $todayDate)
            ->first();

        $history = AttendanceRecord::query()
            ->where('user_id', $actor->id)
            ->orderByDesc('work_date')
            ->limit(31)
            ->get();

        $monthStart = CarbonImmutable::now('Africa/Douala')->startOfMonth()->toDateString();
        $monthMinutes = (int) AttendanceRecord::query()
            ->where('user_id', $actor->id)
            ->whereDate('work_date', '>=', $monthStart)
            ->sum('worked_minutes');

        return response()->json([
            'today' => $today ? $this->transform($today) : null,
            'history' => $history->map(fn (AttendanceRecord $r) => $this->transform($r)),
            'stats' => [
                'month_minutes' => $monthMinutes,
                'month_hours' => round($monthMinutes / 60, 1),
                'days_logged' => $history->where('work_date', '>=', $monthStart)->count(),
            ],
        ]);
    }

    public function checkIn(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $now = CarbonImmutable::now('Africa/Douala');
        $todayDate = $now->toDateString();

        $existing = AttendanceRecord::query()
            ->where('user_id', $actor->id)
            ->whereDate('work_date', $todayDate)
            ->first();

        if ($existing && $existing->check_in_at !== null) {
            return response()->json([
                'message' => 'Votre arrivée est déjà enregistrée pour aujourd\'hui.',
                'record' => $this->transform($existing),
            ], 409);
        }

        $data = $request->validate([
            'work_mode' => ['nullable', Rule::in(AttendanceRecord::MODES)],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        // Référence horaire : retard après 08:15 (heure Douala)
        $lateCutoff = $now->setTime(8, 15, 0);
        $status = match ($data['work_mode'] ?? 'office') {
            'field' => 'field_mission',
            'remote' => 'remote',
            default => $now->greaterThan($lateCutoff) ? 'late' : 'present',
        };

        $record = AttendanceRecord::query()->updateOrCreate(
            ['user_id' => $actor->id, 'work_date' => $todayDate],
            [
                'check_in_at' => $now,
                'status' => $status,
                'work_mode' => $data['work_mode'] ?? 'office',
                'latitude' => $data['latitude'] ?? null,
                'longitude' => $data['longitude'] ?? null,
                'ip_address' => $request->ip(),
                'note' => $data['note'] ?? null,
            ],
        );

        AuditLogger::log(
            'attendance_check_in',
            'Pointage arrivée '.$actor->name.' ('.$record->status.')',
            $record,
            $actor,
            ['work_date' => $todayDate, 'status' => $record->status],
        );

        return response()->json($this->transform($record), 201);
    }

    public function checkOut(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $now = CarbonImmutable::now('Africa/Douala');
        $todayDate = $now->toDateString();

        $record = AttendanceRecord::query()
            ->where('user_id', $actor->id)
            ->whereDate('work_date', $todayDate)
            ->first();

        if (! $record || ! $record->check_in_at) {
            return response()->json([
                'message' => 'Veuillez d\'abord pointer votre arrivée.',
            ], 422);
        }

        if ($record->check_out_at !== null) {
            return response()->json([
                'message' => 'Votre départ est déjà enregistré pour aujourd\'hui.',
                'record' => $this->transform($record),
            ], 409);
        }

        $minutes = (int) max(0, $record->check_in_at->diffInMinutes($now));
        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $record->forceFill([
            'check_out_at' => $now,
            'worked_minutes' => $minutes,
            'note' => $data['note'] ?? $record->note,
        ])->save();

        AuditLogger::log(
            'attendance_check_out',
            'Pointage départ '.$actor->name.' ('.$minutes.' min)',
            $record,
            $actor,
            ['work_date' => $todayDate, 'worked_minutes' => $minutes],
        );

        return response()->json($this->transform($record));
    }

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        if (! $actor->hasAnyRole([RolesAndPermissions::ROLE_DG, RolesAndPermissions::ROLE_ADMIN_SYSTEM])) {
            abort(403, 'Accès réservé à la Direction Générale et aux RH/Admin.');
        }

        $query = AttendanceRecord::query()->with('user:id,name,email');

        if ($date = $request->string('date')->trim()->toString()) {
            $query->whereDate('work_date', $date);
        }
        if ($month = $request->string('month')->trim()->toString()) {
            $query->where('work_date', 'like', $month.'%');
        }
        if ($userId = $request->integer('user_id')) {
            $query->where('user_id', $userId);
        }
        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }

        $records = $query->orderByDesc('work_date')->orderByDesc('check_in_at')->limit(200)->get();

        return response()->json([
            'data' => $records->map(fn (AttendanceRecord $r) => $this->transform($r)),
            'stats' => [
                'total' => $records->count(),
                'present' => $records->where('status', 'present')->count(),
                'late' => $records->where('status', 'late')->count(),
                'total_hours' => round($records->sum('worked_minutes') / 60, 1),
            ],
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        if (! $actor->hasAnyRole([RolesAndPermissions::ROLE_DG, RolesAndPermissions::ROLE_ADMIN_SYSTEM])) {
            abort(403, 'Export réservé à la Direction Générale.');
        }

        $filename = 'djokhouse-pointages-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function (): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Date', 'Employé', 'Arrivée', 'Départ', 'Minutes', 'Statut', 'Mode', 'Note'], ';');

            AttendanceRecord::query()
                ->with('user:id,name')
                ->orderByDesc('work_date')
                ->chunk(200, function ($rows) use ($out): void {
                    foreach ($rows as $r) {
                        fputcsv($out, [
                            $r->work_date?->format('Y-m-d'),
                            $r->user?->name,
                            $r->check_in_at?->setTimezone('Africa/Douala')->format('H:i'),
                            $r->check_out_at?->setTimezone('Africa/Douala')->format('H:i'),
                            $r->worked_minutes,
                            $r->status,
                            $r->work_mode,
                            $r->note,
                        ], ';');
                    }
                });

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function transform(AttendanceRecord $r): array
    {
        return [
            'id' => $r->id,
            'user_id' => $r->user_id,
            'user' => $r->relationLoaded('user') && $r->user ? [
                'id' => $r->user->id,
                'name' => $r->user->name,
                'email' => $r->user->email,
            ] : null,
            'work_date' => $r->work_date?->format('Y-m-d'),
            'check_in_at' => $r->check_in_at?->toIso8601String(),
            'check_out_at' => $r->check_out_at?->toIso8601String(),
            'worked_minutes' => (int) $r->worked_minutes,
            'status' => $r->status,
            'work_mode' => $r->work_mode,
            'latitude' => $r->latitude,
            'longitude' => $r->longitude,
            'note' => $r->note,
        ];
    }
}
