<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CommercialEvent;
use App\Models\CommercialZone;
use App\Models\CommercialZoneAssignment;
use App\Models\EventTeamMember;
use App\Models\Invoice;
use App\Models\Quote;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class CommercialFieldController extends Controller
{
    // ==========================
    // ZONES DE DÉPLOIEMENT
    // ==========================

    public function listZones(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $includeArchived = $request->boolean('include_archived');
        $zones = CommercialZone::query()
            ->with(['assignments.user:id,name,email'])
            ->withCount('events')
            ->when($includeArchived, fn ($q) => $q->withTrashed())
            ->orderBy('city')
            ->orderBy('name')
            ->get()
            ->map(fn (CommercialZone $z): array => $this->serializeZone($z));

        return response()->json(['data' => $zones]);
    }

    public function storeZone(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'city' => ['required', 'string', 'max:120'],
            'districts' => ['nullable', 'string', 'max:255'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'description' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $zone = CommercialZone::query()->create([
            ...$data,
            'is_active' => (bool) ($data['is_active'] ?? true),
            'created_by' => $actor->id,
        ]);

        AuditLogger::log('zone_created', "Zone commerciale {$zone->name} créée", $zone, $actor, [], $request, 'commercial');

        return response()->json($this->serializeZone($zone->load('assignments.user')), 201);
    }

    public function updateZone(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $zone = CommercialZone::query()->findOrFail($id);
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:160'],
            'city' => ['sometimes', 'required', 'string', 'max:120'],
            'districts' => ['nullable', 'string', 'max:255'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'description' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $zone->update($data);

        AuditLogger::log('zone_updated', "Zone commerciale {$zone->name} mise à jour", $zone, $actor, [], $request, 'commercial');

        return response()->json($this->serializeZone($zone->fresh('assignments.user')));
    }

    public function assignZoneMember(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $zone = CommercialZone::query()->findOrFail($id);
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'monthly_prospect_target' => ['nullable', 'integer', 'min:0'],
            'monthly_sales_target_xaf' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        CommercialZoneAssignment::query()->updateOrCreate(
            ['zone_id' => $zone->id, 'user_id' => (int) $data['user_id']],
            [
                'start_date' => $data['start_date'] ?? null,
                'end_date' => $data['end_date'] ?? null,
                'monthly_prospect_target' => (int) ($data['monthly_prospect_target'] ?? 0),
                'monthly_sales_target_xaf' => (int) ($data['monthly_sales_target_xaf'] ?? 0),
                'is_active' => true,
                'notes' => $data['notes'] ?? null,
            ],
        );

        AuditLogger::log('zone_member_assigned', "Commercial affecté à la zone {$zone->name}", $zone, $actor, [
            'user_id' => (int) $data['user_id'],
        ], $request, 'commercial');

        return response()->json($this->serializeZone($zone->fresh('assignments.user')));
    }

    public function removeZoneMember(Request $request, int $id, int $userId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        CommercialZoneAssignment::query()
            ->where('zone_id', $id)
            ->where('user_id', $userId)
            ->delete();

        return response()->json(['removed' => true]);
    }

    public function archiveZone(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']]);
        $zone = CommercialZone::query()->findOrFail($id);
        $zone->archive($data['reason'], $actor);

        AuditLogger::log('zone_archived', "Zone {$zone->name} archivée", $zone, $actor, ['reason' => $data['reason']], $request, 'commercial');

        return response()->json(['archived' => true, 'id' => $zone->id]);
    }

    // ==========================
    // ÉVÉNEMENTS TERRAIN
    // ==========================

    public function listEvents(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $includeArchived = $request->boolean('include_archived');
        $query = CommercialEvent::query()
            ->with(['zone:id,name,city', 'teamMembers.user:id,name,email'])
            ->when($includeArchived, fn ($q) => $q->withTrashed());

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%'.$search.'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('reference', 'like', $like)
                    ->orWhere('title', 'like', $like)
                    ->orWhere('city', 'like', $like)
                    ->orWhere('venue', 'like', $like);
            });
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($type = $request->query('type')) {
            $query->where('type', $type);
        }

        if ($zoneId = $request->query('zone_id')) {
            $query->where('zone_id', (int) $zoneId);
        }

        $countsBase = CommercialEvent::query()->whereNull('deleted_at');
        $counts = [
            'all' => (int) (clone $countsBase)->count(),
            'upcoming' => (int) (clone $countsBase)->where('status', 'upcoming')->count(),
            'in_progress' => (int) (clone $countsBase)->where('status', 'in_progress')->count(),
            'completed' => (int) (clone $countsBase)->where('status', 'completed')->count(),
            'cancelled' => (int) (clone $countsBase)->where('status', 'cancelled')->count(),
        ];

        $events = $query->orderByDesc('starts_at')->orderByDesc('id')->get()
            ->map(fn (CommercialEvent $e): array => $this->serializeEvent($e));

        return response()->json([
            'data' => $events,
            'counts' => $counts,
        ]);
    }

    public function storeEvent(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $data = $this->validateEvent($request);

        $event = DB::transaction(function () use ($data, $actor): CommercialEvent {
            $event = CommercialEvent::query()->create([
                'reference' => SequenceGenerator::next('event'),
                'title' => $data['title'],
                'type' => $data['type'] ?? 'open_house',
                'status' => $data['status'] ?? 'upcoming',
                'description' => $data['description'] ?? null,
                'starts_at' => $data['starts_at'],
                'ends_at' => $data['ends_at'] ?? null,
                'venue' => $data['venue'] ?? null,
                'address' => $data['address'] ?? null,
                'city' => $data['city'] ?? null,
                'latitude' => $data['latitude'] ?? null,
                'longitude' => $data['longitude'] ?? null,
                'zone_id' => $data['zone_id'] ?? null,
                'budget_planned_xaf' => (int) ($data['budget_planned_xaf'] ?? 0),
                'budget_actual_xaf' => (int) ($data['budget_actual_xaf'] ?? 0),
                'prospect_target' => (int) ($data['prospect_target'] ?? 0),
                'prospects_collected' => (int) ($data['prospects_collected'] ?? 0),
                'summary' => $data['summary'] ?? null,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            if (! empty($data['team_user_ids'])) {
                foreach (array_unique($data['team_user_ids']) as $uid) {
                    EventTeamMember::query()->create([
                        'event_id' => $event->id,
                        'user_id' => (int) $uid,
                        'role' => 'commercial',
                        'attendance_status' => 'expected',
                    ]);
                }
            }

            return $event;
        });

        AuditLogger::log('event_created', "Événement {$event->reference} créé", $event, $actor, [], $request, 'commercial');

        return response()->json($this->serializeEvent($event->load(['zone', 'teamMembers.user'])), 201);
    }

    public function updateEvent(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $event = CommercialEvent::query()->findOrFail($id);
        $data = $this->validateEvent($request, true);

        DB::transaction(function () use ($event, $data, $actor): void {
            $payload = collect($data)->except(['team_user_ids'])->all();
            $payload['updated_by'] = $actor->id;
            $event->update($payload);

            if (array_key_exists('team_user_ids', $data)) {
                $ids = array_map('intval', array_unique($data['team_user_ids'] ?? []));
                EventTeamMember::query()->where('event_id', $event->id)->whereNotIn('user_id', $ids)->delete();
                foreach ($ids as $uid) {
                    EventTeamMember::query()->firstOrCreate(
                        ['event_id' => $event->id, 'user_id' => $uid],
                        ['role' => 'commercial', 'attendance_status' => 'expected'],
                    );
                }
            }
        });

        AuditLogger::log('event_updated', "Événement {$event->reference} mis à jour", $event, $actor, [], $request, 'commercial');

        return response()->json($this->serializeEvent($event->fresh(['zone', 'teamMembers.user'])));
    }

    public function updateEventStatus(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $data = $request->validate([
            'status' => ['required', Rule::in(CommercialEvent::STATUSES)],
        ]);

        $event = CommercialEvent::query()->findOrFail($id);
        $from = $event->status;
        $event->update(['status' => $data['status'], 'updated_by' => $actor->id]);

        AuditLogger::log('event_status_changed', "Événement {$event->reference} : {$from} -> {$event->status}", $event, $actor, [
            'from' => $from,
            'to' => $event->status,
        ], $request, 'commercial');

        return response()->json($this->serializeEvent($event->fresh(['zone', 'teamMembers.user'])));
    }

    public function archiveEvent(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canManage($actor), 403);

        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']]);
        $event = CommercialEvent::query()->findOrFail($id);
        $event->archive($data['reason'], $actor);

        AuditLogger::log('event_archived', "Événement {$event->reference} archivé", $event, $actor, ['reason' => $data['reason']], $request, 'commercial');

        return response()->json(['archived' => true, 'id' => $event->id]);
    }

    // ==========================
    // PERFORMANCES COMMERCIAUX
    // ==========================

    public function performances(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $users = User::query()
            ->with(['roles:id,name'])
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->get();

        $rows = $users->map(function (User $u): array {
            $zones = CommercialZoneAssignment::query()
                ->with('zone:id,name,city')
                ->where('user_id', $u->id)
                ->where('is_active', true)
                ->get()
                ->map(fn ($a) => $a->zone?->name)
                ->filter()
                ->values();

            $eventsCount = EventTeamMember::query()->where('user_id', $u->id)->count();
            $quotesCount = Quote::query()->where('commercial_id', $u->id)->whereNull('deleted_at')->count();
            $invoicesCount = Invoice::query()->where('commercial_id', $u->id)->whereNull('deleted_at')->where('status', '!=', 'cancelled')->count();
            $invoicedTotal = (int) Invoice::query()->where('commercial_id', $u->id)->whereNull('deleted_at')->where('status', '!=', 'cancelled')->sum('net_payable_xaf');
            $collectedTotal = (int) Invoice::query()->where('commercial_id', $u->id)->whereNull('deleted_at')->where('status', '!=', 'cancelled')->sum('amount_paid_xaf');
            $commissionsTotal = (int) Invoice::query()->where('commercial_id', $u->id)->whereNull('deleted_at')->where('status', '!=', 'cancelled')->sum('commission_amount_xaf');

            return [
                'user_id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->primaryRoleName(),
                'zones' => $zones,
                'events_count' => $eventsCount,
                'quotes_count' => $quotesCount,
                'invoices_count' => $invoicesCount,
                'invoiced_xaf' => $invoicedTotal,
                'collected_xaf' => $collectedTotal,
                'commissions_xaf' => $commissionsTotal,
            ];
        })->values();

        return response()->json(['data' => $rows]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateEvent(Request $request, bool $isUpdate = false): array
    {
        $req = $isUpdate ? 'sometimes' : 'required';

        return $request->validate([
            'title' => [$req, 'string', 'max:200'],
            'type' => ['nullable', Rule::in(CommercialEvent::TYPES)],
            'status' => ['nullable', Rule::in(CommercialEvent::STATUSES)],
            'description' => ['nullable', 'string', 'max:2000'],
            'starts_at' => [$req, 'date'],
            'ends_at' => ['nullable', 'date'],
            'venue' => ['nullable', 'string', 'max:200'],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:120'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'zone_id' => ['nullable', 'integer', 'exists:commercial_zones,id'],
            'budget_planned_xaf' => ['nullable', 'integer', 'min:0'],
            'budget_actual_xaf' => ['nullable', 'integer', 'min:0'],
            'prospect_target' => ['nullable', 'integer', 'min:0'],
            'prospects_collected' => ['nullable', 'integer', 'min:0'],
            'summary' => ['nullable', 'string', 'max:2000'],
            'team_user_ids' => ['nullable', 'array'],
            'team_user_ids.*' => ['integer', 'exists:users,id'],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeZone(CommercialZone $z): array
    {
        return [
            'id' => $z->id,
            'name' => $z->name,
            'city' => $z->city,
            'districts' => $z->districts,
            'latitude' => $z->latitude,
            'longitude' => $z->longitude,
            'description' => $z->description,
            'is_active' => (bool) $z->is_active,
            'events_count' => (int) ($z->events_count ?? 0),
            'assignments' => $z->relationLoaded('assignments') ? $z->assignments->map(fn (CommercialZoneAssignment $a): array => [
                'id' => $a->id,
                'user_id' => $a->user_id,
                'user_name' => $a->relationLoaded('user') ? $a->user?->name : null,
                'monthly_prospect_target' => (int) $a->monthly_prospect_target,
                'monthly_sales_target_xaf' => (int) $a->monthly_sales_target_xaf,
                'is_active' => (bool) $a->is_active,
            ])->values() : [],
            'deleted_at' => $z->deleted_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeEvent(CommercialEvent $e): array
    {
        return [
            'id' => $e->id,
            'reference' => $e->reference,
            'title' => $e->title,
            'type' => $e->type,
            'status' => $e->status,
            'description' => $e->description,
            'starts_at' => $e->starts_at?->toIso8601String(),
            'ends_at' => $e->ends_at?->toIso8601String(),
            'venue' => $e->venue,
            'address' => $e->address,
            'city' => $e->city,
            'latitude' => $e->latitude,
            'longitude' => $e->longitude,
            'zone_id' => $e->zone_id,
            'zone' => $e->relationLoaded('zone') && $e->zone ? [
                'id' => $e->zone->id,
                'name' => $e->zone->name,
                'city' => $e->zone->city,
            ] : null,
            'budget_planned_xaf' => (int) $e->budget_planned_xaf,
            'budget_actual_xaf' => (int) $e->budget_actual_xaf,
            'prospect_target' => (int) $e->prospect_target,
            'prospects_collected' => (int) $e->prospects_collected,
            'summary' => $e->summary,
            'team' => $e->relationLoaded('teamMembers') ? $e->teamMembers->map(fn (EventTeamMember $m): array => [
                'id' => $m->id,
                'user_id' => $m->user_id,
                'user_name' => $m->relationLoaded('user') ? $m->user?->name : null,
                'role' => $m->role,
                'attendance_status' => $m->attendance_status,
            ])->values() : [],
            'deleted_at' => $e->deleted_at?->toIso8601String(),
        ];
    }

    private function canView(User $user): bool
    {
        return $user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ADMIN_SYSTEM,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
            RolesAndPermissions::ROLE_COMMERCIAL,
            RolesAndPermissions::ROLE_ASSISTANT,
            RolesAndPermissions::ROLE_ACCOUNTANT,
        ]) || $user->can('clients.view');
    }

    private function canManage(User $user): bool
    {
        return $user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
            RolesAndPermissions::ROLE_COMMERCIAL,
            RolesAndPermissions::ROLE_ASSISTANT,
        ]);
    }
}
