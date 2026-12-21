<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\ClientNote;
use App\Models\CommercialZoneAssignment;
use App\Models\Prospect;
use App\Models\ProspectActivity;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class ProspectController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        if (! $this->canView($actor)) {
            abort(403, 'Accès refusé aux prospects.');
        }

        $query = $this->scopedQuery($actor, $request->boolean('with_archived'))
            ->with([
                'assignee:id,name,email',
                'zone:id,name,city',
                'event:id,reference,title,status',
                'property:id,reference,name,city,district,property_type,reference_rent_xaf,reference_sale_price_xaf',
                'client:id,reference,display_name,categories',
            ]);

        $statusCountsBase = $this->scopedQuery($actor, false);
        $rawCounts = $statusCountsBase
            ->select('status', DB::raw('COUNT(*) as total'), DB::raw('SUM(budget_xaf) as budget_total'))
            ->groupBy('status')
            ->get();

        $countsByStatus = [];
        $pipelineXaf = 0;
        $totalActive = 0;
        $convertedCount = 0;
        foreach (Prospect::STATUSES as $st) {
            $row = $rawCounts->firstWhere('status', $st);
            $cnt = $row ? (int) $row->total : 0;
            $countsByStatus[$st] = $cnt;
            $totalActive += $cnt;
            if ($st === 'converted') {
                $convertedCount = $cnt;
            }
            if (! in_array($st, ['converted', 'lost'], true)) {
                $pipelineXaf += $row ? (int) $row->budget_total : 0;
            }
        }

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }
        if ($source = $request->string('source')->trim()->toString()) {
            $query->where('source', $source);
        }
        if ($assignedTo = $request->integer('assigned_to')) {
            $query->where('assigned_to', $assignedTo);
        }
        if ($zoneId = $request->integer('commercial_zone_id')) {
            $query->where('commercial_zone_id', $zoneId);
        }
        if ($eventId = $request->integer('event_id')) {
            $query->where('event_id', $eventId);
        }
        if ($propertyId = $request->integer('property_id')) {
            $query->where('property_id', $propertyId);
        }
        if ($search = $request->string('search')->trim()->toString()) {
            $like = '%'.$search.'%';
            $query->where(function (Builder $q) use ($like): void {
                $q->where('reference', 'like', $like)
                    ->orWhere('display_name', 'like', $like)
                    ->orWhere('company_name', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('city', 'like', $like)
                    ->orWhere('district', 'like', $like);
            });
        }

        $prospects = $query->orderByDesc('updated_at')->orderByDesc('id')->get();

        return response()->json([
            'data' => $prospects->map(fn (Prospect $p) => $this->transform($p)),
            'counts_by_status' => $countsByStatus,
            'stats' => [
                'total' => $totalActive,
                'pipeline_xaf' => $pipelineXaf,
                'negotiation' => $countsByStatus['negotiation'] ?? 0,
                'converted' => $convertedCount,
                'conversion_rate' => $totalActive > 0 ? round(($convertedCount / $totalActive) * 100, 1) : 0.0,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorizeWrite($actor);

        $data = $request->validate([
            'display_name' => ['required', 'string', 'max:180'],
            'is_company' => ['nullable', 'boolean'],
            'company_name' => ['nullable', 'string', 'max:180'],
            'phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:160'],
            'city' => ['nullable', 'string', 'max:100'],
            'district' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', Rule::in(Prospect::STATUSES)],
            'source' => ['nullable', Rule::in(Prospect::SOURCES)],
            'interest_type' => ['nullable', Rule::in(Prospect::INTEREST_TYPES)],
            'budget_xaf' => ['nullable', 'integer', 'min:0'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'commercial_zone_id' => ['nullable', 'integer', 'exists:commercial_zones,id'],
            'event_id' => ['nullable', 'integer', 'exists:events,id'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'next_action_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        $prospect = DB::transaction(function () use ($data, $actor): Prospect {
            $prospect = Prospect::query()->create([
                'reference' => SequenceGenerator::next('prospect'),
                'display_name' => $data['display_name'],
                'is_company' => (bool) ($data['is_company'] ?? false),
                'company_name' => $data['company_name'] ?? null,
                'phone' => $data['phone'] ?? null,
                'email' => $data['email'] ?? null,
                'city' => $data['city'] ?? null,
                'district' => $data['district'] ?? null,
                'status' => $data['status'] ?? 'new',
                'source' => $data['source'] ?? 'other',
                'interest_type' => $data['interest_type'] ?? 'buy',
                'budget_xaf' => (int) ($data['budget_xaf'] ?? 0),
                'assigned_to' => $data['assigned_to'] ?? $actor->id,
                'commercial_zone_id' => $data['commercial_zone_id'] ?? null,
                'event_id' => $data['event_id'] ?? null,
                'property_id' => $data['property_id'] ?? null,
                'next_action_at' => $data['next_action_at'] ?? null,
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            ProspectActivity::query()->create([
                'prospect_id' => $prospect->id,
                'type' => 'note',
                'content' => 'Prospect créé (source : '.$prospect->source.').'.($prospect->notes ? ' '.$prospect->notes : ''),
                'occurred_at' => now(),
                'created_by' => $actor->id,
            ]);

            AuditLogger::log(
                'prospect_created',
                'Création du prospect '.$prospect->reference,
                $prospect,
                $actor,
                [
                    'reference' => $prospect->reference,
                    'source' => $prospect->source,
                    'status' => $prospect->status,
                ],
            );

            return $prospect;
        });

        $prospect->load(['assignee:id,name,email', 'zone:id,name,city', 'event:id,reference,title,status', 'property:id,reference,name,city,district,property_type,reference_rent_xaf,reference_sale_price_xaf', 'client:id,reference,display_name,categories']);

        return response()->json($this->transform($prospect), 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $prospect = Prospect::withTrashed()
            ->with([
                'assignee:id,name,email',
                'zone:id,name,city',
                'event:id,reference,title,status',
                'property:id,reference,name,city,district,property_type,reference_rent_xaf,reference_sale_price_xaf',
                'client:id,reference,display_name,categories',
                'activities.author:id,name',
            ])
            ->findOrFail($id);

        if (! $this->canAccessProspect($actor, $prospect)) {
            abort(403, 'Accès refusé à ce prospect.');
        }

        return response()->json($this->transform($prospect, true));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorizeWrite($actor);

        $prospect = Prospect::query()->findOrFail($id);
        if (! $this->canAccessProspect($actor, $prospect)) {
            abort(403, 'Accès refusé à ce prospect.');
        }

        $data = $request->validate([
            'display_name' => ['sometimes', 'required', 'string', 'max:180'],
            'is_company' => ['nullable', 'boolean'],
            'company_name' => ['nullable', 'string', 'max:180'],
            'phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:160'],
            'city' => ['nullable', 'string', 'max:100'],
            'district' => ['nullable', 'string', 'max:120'],
            'source' => ['nullable', Rule::in(Prospect::SOURCES)],
            'interest_type' => ['nullable', Rule::in(Prospect::INTEREST_TYPES)],
            'budget_xaf' => ['nullable', 'integer', 'min:0'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'commercial_zone_id' => ['nullable', 'integer', 'exists:commercial_zones,id'],
            'event_id' => ['nullable', 'integer', 'exists:events,id'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'next_action_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        $prospect->fill($data)->save();

        AuditLogger::log(
            'prospect_updated',
            'Mise à jour du prospect '.$prospect->reference,
            $prospect,
            $actor,
            ['reference' => $prospect->reference],
        );

        $prospect->load(['assignee:id,name,email', 'zone:id,name,city', 'event:id,reference,title,status', 'property:id,reference,name,city,district,property_type,reference_rent_xaf,reference_sale_price_xaf', 'client:id,reference,display_name,categories']);

        return response()->json($this->transform($prospect));
    }

    public function changeStatus(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorizeWrite($actor);

        $prospect = Prospect::query()->findOrFail($id);
        if (! $this->canAccessProspect($actor, $prospect)) {
            abort(403, 'Accès refusé à ce prospect.');
        }

        $data = $request->validate([
            'status' => ['required', Rule::in(Prospect::STATUSES)],
            'lost_reason' => ['nullable', 'string', 'max:255'],
            'comment' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($data['status'] === 'lost' && empty(trim((string) ($data['lost_reason'] ?? '')))) {
            return response()->json([
                'message' => 'Un motif de perte est obligatoire lorsque le prospect passe en statut perdu.',
                'errors' => ['lost_reason' => ['Motif requis.']],
            ], 422);
        }

        $oldStatus = $prospect->status;
        $prospect->status = $data['status'];
        if ($data['status'] === 'lost') {
            $prospect->lost_reason = trim((string) $data['lost_reason']);
        }
        $prospect->save();

        $detail = 'Statut modifié : '.$oldStatus.' → '.$prospect->status;
        if (! empty($data['lost_reason'])) {
            $detail .= ' (Motif : '.$data['lost_reason'].')';
        }
        if (! empty($data['comment'])) {
            $detail .= ' — '.$data['comment'];
        }

        ProspectActivity::query()->create([
            'prospect_id' => $prospect->id,
            'type' => 'status_change',
            'content' => $detail,
            'occurred_at' => now(),
            'created_by' => $actor->id,
        ]);

        AuditLogger::log(
            'prospect_status_changed',
            'Changement statut prospect '.$prospect->reference.' : '.$oldStatus.' → '.$prospect->status,
            $prospect,
            $actor,
            [
                'from' => $oldStatus,
                'to' => $prospect->status,
                'lost_reason' => $prospect->lost_reason,
            ],
        );

        $prospect->load(['assignee:id,name,email', 'zone:id,name,city', 'event:id,reference,title,status', 'property:id,reference,name,city,district,property_type,reference_rent_xaf,reference_sale_price_xaf', 'client:id,reference,display_name,categories']);

        return response()->json($this->transform($prospect));
    }

    public function storeActivity(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorizeWrite($actor);

        $prospect = Prospect::query()->findOrFail($id);
        if (! $this->canAccessProspect($actor, $prospect)) {
            abort(403, 'Accès refusé à ce prospect.');
        }

        $data = $request->validate([
            'type' => ['required', Rule::in(['note', 'call', 'email', 'visit'])],
            'content' => ['required', 'string', 'max:3000'],
            'occurred_at' => ['nullable', 'date'],
        ]);

        $activity = ProspectActivity::query()->create([
            'prospect_id' => $prospect->id,
            'type' => $data['type'],
            'content' => $data['content'],
            'occurred_at' => $data['occurred_at'] ?? now(),
            'created_by' => $actor->id,
        ]);

        $activity->load('author:id,name');

        return response()->json([
            'id' => $activity->id,
            'type' => $activity->type,
            'content' => $activity->content,
            'occurred_at' => $activity->occurred_at?->toIso8601String(),
            'author_name' => $activity->author?->name,
        ], 201);
    }

    public function convert(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorizeWrite($actor);

        $prospect = Prospect::query()
            ->with(['activities', 'zone:id,name', 'event:id,reference,title'])
            ->findOrFail($id);

        if (! $this->canAccessProspect($actor, $prospect)) {
            abort(403, 'Accès refusé à ce prospect.');
        }

        if ($prospect->client_id !== null && $prospect->status === 'converted') {
            $existingClient = Client::query()->find($prospect->client_id);

            return response()->json([
                'message' => 'Ce prospect est déjà converti en client.',
                'prospect' => $this->transform($prospect),
                'client' => $existingClient ? [
                    'id' => $existingClient->id,
                    'reference' => $existingClient->reference,
                    'display_name' => $existingClient->display_name,
                    'categories' => $existingClient->categories,
                ] : null,
            ], 409);
        }

        $data = $request->validate([
            'target_category' => ['required', Rule::in(['tenant', 'buyer', 'owner', 'partner'])],
            'existing_client_id' => ['nullable', 'integer', 'exists:clients,id'],
            'contract_id' => ['nullable', 'integer', 'exists:contracts,id'],
        ]);

        $result = DB::transaction(function () use ($prospect, $data, $actor): array {
            $targetCategory = $data['target_category'];

            if (! empty($data['existing_client_id'])) {
                $client = Client::query()->findOrFail((int) $data['existing_client_id']);
                $categories = is_array($client->categories) ? $client->categories : [];
                if (! in_array($targetCategory, $categories, true)) {
                    $categories[] = $targetCategory;
                    $client->categories = array_values(array_unique($categories));
                    $client->save();
                }
            } else {
                $client = Client::query()->create([
                    'reference' => SequenceGenerator::next('client'),
                    'is_company' => $prospect->is_company,
                    'categories' => [$targetCategory],
                    'display_name' => $prospect->display_name,
                    'company_name' => $prospect->company_name,
                    'phone' => $prospect->phone,
                    'email' => $prospect->email,
                    'city' => $prospect->city,
                    'address' => $prospect->district,
                    'notes' => trim(implode("\n", array_filter([
                        'Converti depuis le prospect '.$prospect->reference.' (source : '.$prospect->source.').',
                        $prospect->event ? 'Événement d\'origine : '.$prospect->event->reference.' — '.$prospect->event->title : null,
                        $prospect->zone ? 'Zone d\'origine : '.$prospect->zone->name : null,
                        $prospect->notes,
                    ]))),
                    'created_by' => $actor->id,
                ]);
            }

            // Préserver tout l'historique d'échanges dans client_notes
            foreach ($prospect->activities as $act) {
                $channel = match ($act->type) {
                    'call' => 'call',
                    'email' => 'email',
                    'visit' => 'meeting',
                    default => 'note',
                };
                ClientNote::query()->create([
                    'client_id' => $client->id,
                    'channel' => $channel,
                    'content' => '[Prospect '.$prospect->reference.'] '.$act->content,
                    'author_id' => $act->created_by ?? $actor->id,
                    'occurred_at' => $act->occurred_at ?? now(),
                ]);
            }

            $prospect->forceFill([
                'status' => 'converted',
                'client_id' => $client->id,
                'contract_id' => $data['contract_id'] ?? $prospect->contract_id,
                'converted_at' => now(),
            ])->save();

            ProspectActivity::query()->create([
                'prospect_id' => $prospect->id,
                'type' => 'conversion',
                'content' => 'Converti en client '.$client->reference.' ('.$targetCategory.').',
                'occurred_at' => now(),
                'created_by' => $actor->id,
            ]);

            AuditLogger::log(
                'prospect_converted',
                'Conversion du prospect '.$prospect->reference.' en client '.$client->reference,
                $prospect,
                $actor,
                [
                    'prospect_reference' => $prospect->reference,
                    'client_id' => $client->id,
                    'client_reference' => $client->reference,
                    'target_category' => $targetCategory,
                ],
            );

            return ['client' => $client, 'prospect' => $prospect];
        });

        $result['prospect']->load(['assignee:id,name,email', 'zone:id,name,city', 'event:id,reference,title,status', 'property:id,reference,name,city,district,property_type,reference_rent_xaf,reference_sale_price_xaf', 'client:id,reference,display_name,categories']);

        return response()->json([
            'prospect' => $this->transform($result['prospect']),
            'client' => [
                'id' => $result['client']->id,
                'reference' => $result['client']->reference,
                'display_name' => $result['client']->display_name,
                'categories' => $result['client']->categories,
            ],
            'suggested_contract_params' => [
                'client_id' => $result['client']->id,
                'property_id' => $result['prospect']->property_id,
                'type' => $data['target_category'] === 'tenant' ? 'residential_lease' : 'sale_agreement',
            ],
        ]);
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorizeWrite($actor);

        $prospect = Prospect::query()->findOrFail($id);
        if (! $this->canAccessProspect($actor, $prospect)) {
            abort(403, 'Accès refusé à ce prospect.');
        }

        $reason = $request->string('reason')->trim()->toString() ?: 'Archivage prospect';
        $prospect->archive($reason, $actor);

        AuditLogger::log(
            'prospect_archived',
            'Archivage du prospect '.$prospect->reference,
            $prospect,
            $actor,
            ['reason' => $reason],
        );

        return response()->json(['archived' => true, 'id' => $prospect->id]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorizeWrite($actor);

        $prospect = Prospect::withTrashed()->findOrFail($id);
        if (! $this->canAccessProspect($actor, $prospect)) {
            abort(403, 'Accès refusé à ce prospect.');
        }

        $prospect->restoreArchive($actor);

        AuditLogger::log(
            'prospect_restored',
            'Restauration du prospect '.$prospect->reference,
            $prospect,
            $actor,
            ['reference' => $prospect->reference],
        );

        return response()->json(['restored' => true, 'id' => $prospect->id]);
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
        ]) || $user->hasPermissionTo('clients.view');
    }

    private function isRestrictedToOwnOrZone(User $user): bool
    {
        if ($user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ADMIN_SYSTEM,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
            RolesAndPermissions::ROLE_ACCOUNTANT,
            RolesAndPermissions::ROLE_ASSISTANT,
        ])) {
            return false;
        }

        return $user->hasRole(RolesAndPermissions::ROLE_COMMERCIAL);
    }

    private function authorizeWrite(User $user): void
    {
        if ($user->hasRole(RolesAndPermissions::ROLE_ACCOUNTANT)) {
            abort(403, 'Le rôle Comptable est en lecture seule sur les prospects.');
        }

        if (! $user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ADMIN_SYSTEM,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
            RolesAndPermissions::ROLE_COMMERCIAL,
            RolesAndPermissions::ROLE_ASSISTANT,
        ]) && ! $user->hasPermissionTo('clients.create')) {
            abort(403, 'Permission insuffisante pour modifier les prospects.');
        }
    }

    private function scopedQuery(User $actor, bool $withArchived): Builder
    {
        $query = $withArchived ? Prospect::withTrashed() : Prospect::query();

        if ($this->isRestrictedToOwnOrZone($actor)) {
            $zoneIds = CommercialZoneAssignment::query()
                ->where('user_id', $actor->id)
                ->pluck('zone_id')
                ->all();

            $query->where(function (Builder $q) use ($actor, $zoneIds): void {
                $q->where('assigned_to', $actor->id)
                    ->orWhere('created_by', $actor->id);
                if (! empty($zoneIds)) {
                    $q->orWhereIn('commercial_zone_id', $zoneIds);
                }
            });
        }

        return $query;
    }

    private function canAccessProspect(User $actor, Prospect $prospect): bool
    {
        if (! $this->isRestrictedToOwnOrZone($actor)) {
            return $this->canView($actor);
        }

        if ($prospect->assigned_to === $actor->id || $prospect->created_by === $actor->id) {
            return true;
        }

        if ($prospect->commercial_zone_id !== null) {
            return CommercialZoneAssignment::query()
                ->where('user_id', $actor->id)
                ->where('zone_id', $prospect->commercial_zone_id)
                ->exists();
        }

        return false;
    }

    /**
     * @return array<string, mixed>
     */
    private function transform(Prospect $p, bool $withActivities = false): array
    {
        $payload = [
            'id' => $p->id,
            'reference' => $p->reference,
            'display_name' => $p->display_name,
            'is_company' => (bool) $p->is_company,
            'company_name' => $p->company_name,
            'phone' => $p->phone,
            'email' => $p->email,
            'city' => $p->city,
            'district' => $p->district,
            'status' => $p->status,
            'lost_reason' => $p->lost_reason,
            'source' => $p->source,
            'interest_type' => $p->interest_type,
            'budget_xaf' => (int) $p->budget_xaf,
            'assigned_to' => $p->assigned_to,
            'assignee' => $p->relationLoaded('assignee') && $p->assignee ? [
                'id' => $p->assignee->id,
                'name' => $p->assignee->name,
                'email' => $p->assignee->email,
            ] : null,
            'commercial_zone_id' => $p->commercial_zone_id,
            'zone' => $p->relationLoaded('zone') && $p->zone ? [
                'id' => $p->zone->id,
                'name' => $p->zone->name,
                'city' => $p->zone->city,
            ] : null,
            'event_id' => $p->event_id,
            'event' => $p->relationLoaded('event') && $p->event ? [
                'id' => $p->event->id,
                'reference' => $p->event->reference,
                'title' => $p->event->title,
                'status' => $p->event->status,
            ] : null,
            'property_id' => $p->property_id,
            'property' => $p->relationLoaded('property') && $p->property ? [
                'id' => $p->property->id,
                'reference' => $p->property->reference,
                'name' => $p->property->name,
                'city' => $p->property->city,
                'district' => $p->property->district,
                'property_type' => $p->property->property_type,
            ] : null,
            'client_id' => $p->client_id,
            'client' => $p->relationLoaded('client') && $p->client ? [
                'id' => $p->client->id,
                'reference' => $p->client->reference,
                'display_name' => $p->client->display_name,
                'categories' => $p->client->categories,
            ] : null,
            'contract_id' => $p->contract_id,
            'next_action_at' => $p->next_action_at?->toIso8601String(),
            'converted_at' => $p->converted_at?->toIso8601String(),
            'notes' => $p->notes,
            'archived' => $p->trashed(),
            'created_at' => $p->created_at?->toIso8601String(),
            'updated_at' => $p->updated_at?->toIso8601String(),
        ];

        if ($withActivities && $p->relationLoaded('activities')) {
            $payload['activities'] = $p->activities->map(fn (ProspectActivity $a) => [
                'id' => $a->id,
                'type' => $a->type,
                'content' => $a->content,
                'occurred_at' => $a->occurred_at?->toIso8601String(),
                'author_name' => $a->author?->name,
            ])->values()->all();
        }

        return $payload;
    }
}
