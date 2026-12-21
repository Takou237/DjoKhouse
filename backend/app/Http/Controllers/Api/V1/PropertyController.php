<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Property;
use App\Models\PropertyMedia;
use App\Models\PropertyStatusHistory;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use App\Support\SequenceGenerator;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

final class PropertyController extends Controller
{
    use AuthorizesRequests;

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('viewAny', Property::class);

        $query = Property::query()->with([
            'parent:id,reference,name',
            'media',
        ])->withCount('children');

        if ($request->boolean('with_archived')) {
            $query->withTrashed();
        }

        if (! $actor->can('properties.view') && $actor->can('properties.view_assigned')) {
            $query->where('created_by', $actor->id);
        }

        if ($request->boolean('roots_only')) {
            $query->whereNull('parent_id');
        } elseif ($request->filled('parent_id')) {
            $query->where('parent_id', (int) $request->input('parent_id'));
        }

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $like = '%'.$search.'%';
                $q->where('name', 'like', $like)
                    ->orWhere('reference', 'like', $like)
                    ->orWhere('city', 'like', $like)
                    ->orWhere('neighborhood', 'like', $like)
                    ->orWhere('owner_name', 'like', $like)
                    ->orWhere('land_title_number', 'like', $like);
            });
        }

        if ($type = $request->input('property_type')) {
            $query->where('property_type', $type);
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        if ($ownership = $request->input('ownership_type')) {
            $query->where('ownership_type', $ownership);
        }

        if ($city = trim((string) $request->input('city', ''))) {
            $query->where('city', 'like', '%'.$city.'%');
        }

        if ($neighborhood = trim((string) $request->input('neighborhood', ''))) {
            $query->where('neighborhood', 'like', '%'.$neighborhood.'%');
        }

        if ($request->filled('min_area')) {
            $query->where('area_sqm', '>=', (float) $request->input('min_area'));
        }
        if ($request->filled('max_area')) {
            $query->where('area_sqm', '<=', (float) $request->input('max_area'));
        }

        if ($request->filled('min_rent')) {
            $query->where('reference_rent_xaf', '>=', (int) $request->input('min_rent'));
        }
        if ($request->filled('max_rent')) {
            $query->where('reference_rent_xaf', '<=', (int) $request->input('max_rent'));
        }

        $perPage = min(max((int) $request->input('per_page', 20), 1), 100);
        $paginator = $query->orderByDesc('id')->paginate($perPage);

        // Synthèse KPIs rapides
        $statsBase = Property::query();
        if (! $actor->can('properties.view') && $actor->can('properties.view_assigned')) {
            $statsBase->where('created_by', $actor->id);
        }
        $stats = [
            'total' => (clone $statsBase)->count(),
            'available' => (clone $statsBase)->where('status', 'available')->count(),
            'rented' => (clone $statsBase)->where('status', 'rented')->count(),
            'for_sale' => (clone $statsBase)->where('status', 'for_sale')->count(),
            'under_construction' => (clone $statsBase)->where('status', 'under_construction')->count(),
            'maintenance' => (clone $statsBase)->where('status', 'maintenance')->count(),
        ];

        return response()->json([
            'data' => collect($paginator->items())->map(fn (Property $p) => $this->transformProperty($p))->values(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
            'stats' => $stats,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('create', Property::class);

        $data = $this->validateProperty($request, false);

        $property = DB::transaction(function () use ($data, $actor): Property {
            $data['reference'] = SequenceGenerator::next('property');
            $data['created_by'] = $actor->id;

            /** @var Property $property */
            $property = Property::query()->create($data);

            PropertyStatusHistory::query()->create([
                'property_id' => $property->id,
                'from_status' => null,
                'to_status' => $property->status,
                'reason' => 'Création du bien',
                'changed_by' => $actor->id,
                'created_at' => now(),
            ]);

            return $property;
        });

        AuditLogger::log(
            'property_created',
            "Création du bien {$property->reference} ({$property->name})",
            $property,
            $actor,
            ['reference' => $property->reference, 'property_type' => $property->property_type, 'status' => $property->status],
            $request,
            'properties',
        );

        $property->load(['parent:id,reference,name', 'media', 'children:id,parent_id,reference,name,property_type,status,city,neighborhood,reference_rent_xaf,area_sqm']);

        return response()->json($this->transformProperty($property, true), 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $property = Property::withTrashed()
            ->with([
                'parent:id,reference,name,property_type',
                'children' => fn ($q) => $q->with('media')->withCount('children'),
                'media.uploader:id,name',
                'statusHistories.actor:id,name',
                'creator:id,name',
            ])
            ->withCount('children')
            ->findOrFail($id);

        $this->authorize('view', $property);

        return response()->json($this->transformProperty($property, true));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $property = Property::query()->findOrFail($id);
        $this->authorize('update', $property);

        $data = $this->validateProperty($request, true);

        // Prevent self-parenting or cycles
        if (array_key_exists('parent_id', $data) && $data['parent_id'] !== null) {
            $newParentId = (int) $data['parent_id'];
            if ($newParentId === $property->id) {
                return response()->json(['message' => 'Un bien ne peut pas être son propre parent.'], 422);
            }
            $cursor = Property::query()->find($newParentId);
            while ($cursor !== null && $cursor->parent_id !== null) {
                if ($cursor->parent_id === $property->id) {
                    return response()->json(['message' => 'Boucle hiérarchique détectée.'], 422);
                }
                $cursor = Property::query()->find($cursor->parent_id);
            }
        }

        $oldStatus = $property->status;
        $before = $property->only(array_keys($data));
        $property->fill($data)->save();

        if (isset($data['status']) && $data['status'] !== $oldStatus) {
            PropertyStatusHistory::query()->create([
                'property_id' => $property->id,
                'from_status' => $oldStatus,
                'to_status' => $property->status,
                'reason' => $request->input('status_reason', 'Mise à jour du bien'),
                'changed_by' => $actor->id,
                'created_at' => now(),
            ]);
        }

        AuditLogger::log(
            'property_updated',
            "Mise à jour du bien {$property->reference}",
            $property,
            $actor,
            ['before' => $before, 'after' => $property->only(array_keys($data))],
            $request,
            'properties',
        );

        $property->load(['parent:id,reference,name', 'media', 'children.media', 'statusHistories.actor:id,name']);

        return response()->json($this->transformProperty($property, true));
    }

    public function changeStatus(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $property = Property::query()->findOrFail($id);
        $this->authorize('update', $property);

        $data = $request->validate([
            'status' => ['required', 'string', Rule::in(Property::STATUSES)],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $oldStatus = $property->status;
        if ($oldStatus === $data['status']) {
            return response()->json($this->transformProperty($property, true));
        }

        DB::transaction(function () use ($property, $oldStatus, $data, $actor): void {
            $property->status = $data['status'];
            $property->save();

            PropertyStatusHistory::query()->create([
                'property_id' => $property->id,
                'from_status' => $oldStatus,
                'to_status' => $data['status'],
                'reason' => $data['reason'] ?? null,
                'changed_by' => $actor->id,
                'created_at' => now(),
            ]);
        });

        AuditLogger::log(
            'property_status_changed',
            "Statut du bien {$property->reference} : {$oldStatus} → {$data['status']}",
            $property,
            $actor,
            ['from' => $oldStatus, 'to' => $data['status'], 'reason' => $data['reason'] ?? null],
            $request,
            'properties',
        );

        $property->load(['parent:id,reference,name', 'media', 'statusHistories.actor:id,name']);

        return response()->json($this->transformProperty($property, true));
    }

    public function tree(Request $request, int $id): JsonResponse
    {
        $property = Property::query()->with(['allChildren', 'media'])->findOrFail($id);
        $this->authorize('view', $property);

        return response()->json([
            'node' => $this->transformTreeNode($property),
        ]);
    }

    public function timeline(Request $request, int $id): JsonResponse
    {
        $property = Property::withTrashed()
            ->with([
                'statusHistories.actor:id,name',
                'media.uploader:id,name',
                'children:id,parent_id,reference,name,created_at',
                'creator:id,name',
            ])
            ->findOrFail($id);

        $this->authorize('view', $property);

        $events = [];

        $events[] = [
            'type' => 'created',
            'title' => "Création du bien {$property->reference}",
            'description' => $property->name,
            'actor' => $property->creator?->name,
            'occurred_at' => $property->created_at?->toIso8601String(),
        ];

        foreach ($property->statusHistories as $history) {
            if ($history->from_status === null) {
                continue;
            }
            $events[] = [
                'type' => 'status_changed',
                'title' => "Changement de statut : {$history->from_status} → {$history->to_status}",
                'description' => $history->reason,
                'actor' => $history->actor?->name,
                'occurred_at' => $history->created_at?->toIso8601String(),
            ];
        }

        foreach ($property->media as $media) {
            $events[] = [
                'type' => 'media_uploaded',
                'title' => "Ajout média ({$media->category})",
                'description' => $media->title ?: $media->original_name,
                'actor' => $media->uploader?->name,
                'occurred_at' => $media->created_at?->toIso8601String(),
            ];
        }

        foreach ($property->children as $child) {
            $events[] = [
                'type' => 'child_added',
                'title' => "Ajout sous-lot {$child->reference}",
                'description' => $child->name,
                'actor' => null,
                'occurred_at' => $child->created_at?->toIso8601String(),
            ];
        }

        if ($property->deleted_at !== null) {
            $events[] = [
                'type' => 'archived',
                'title' => 'Bien archivé',
                'description' => $property->archive_reason,
                'actor' => null,
                'occurred_at' => $property->deleted_at->toIso8601String(),
            ];
        }

        usort($events, fn (array $a, array $b) => strcmp($b['occurred_at'] ?? '', $a['occurred_at'] ?? ''));

        return response()->json(['events' => $events]);
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $property = Property::query()->findOrFail($id);
        $this->authorize('archive', $property);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $property->archive($data['reason'], $actor);

        PropertyStatusHistory::query()->create([
            'property_id' => $property->id,
            'from_status' => $property->status,
            'to_status' => 'archived',
            'reason' => $data['reason'],
            'changed_by' => $actor->id,
            'created_at' => now(),
        ]);

        AuditLogger::log(
            'property_archived',
            "Archivage du bien {$property->reference}",
            $property,
            $actor,
            ['reason' => $data['reason']],
            $request,
            'properties',
        );

        return response()->json(['message' => 'Bien archivé.', 'id' => $property->id]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $property = Property::withTrashed()->findOrFail($id);
        $this->authorize('restore', $property);

        $property->restoreArchive($actor);

        AuditLogger::log(
            'property_restored',
            "Restauration du bien {$property->reference}",
            $property,
            $actor,
            [],
            $request,
            'properties',
        );

        return response()->json($this->transformProperty($property, true));
    }

    public function uploadMedia(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $property = Property::query()->findOrFail($id);
        $this->authorize('update', $property);

        $data = $request->validate([
            'file' => ['required', 'file', 'max:10240'], // 10 Mo max
            'category' => ['required', 'string', Rule::in(PropertyMedia::CATEGORIES)],
            'title' => ['nullable', 'string', 'max:180'],
            'is_primary' => ['nullable', 'boolean'],
        ]);

        $allowedMimes = $data['category'] === 'photo'
            ? ['image/jpeg', 'image/png', 'image/webp']
            : ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

        try {
            $stored = PrivateStorage::store(
                file: $request->file('file'),
                directory: "properties/{$property->id}/{$data['category']}",
                allowedMimes: $allowedMimes,
                maxBytes: 10 * 1024 * 1024,
            );
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage(), 'code' => 'INVALID_FILE'], 422);
        }

        $isPrimary = (bool) ($data['is_primary'] ?? false);
        if ($isPrimary && $data['category'] === 'photo') {
            PropertyMedia::query()
                ->where('property_id', $property->id)
                ->where('category', 'photo')
                ->update(['is_primary' => false]);
        }

        $nextOrder = (int) PropertyMedia::query()
            ->where('property_id', $property->id)
            ->max('sort_order') + 1;

        $media = PropertyMedia::query()->create([
            'property_id' => $property->id,
            'category' => $data['category'],
            'title' => $data['title'] ?? null,
            'disk' => $stored['disk'],
            'path' => $stored['path'],
            'original_name' => $stored['original_name'],
            'mime_type' => $stored['mime_type'],
            'size_bytes' => $stored['size_bytes'],
            'is_primary' => $isPrimary,
            'sort_order' => $nextOrder,
            'uploaded_by' => $actor->id,
        ]);

        AuditLogger::log(
            'property_media_uploaded',
            "Upload média ({$media->category}) sur {$property->reference}",
            $property,
            $actor,
            ['media_id' => $media->id, 'original_name' => $media->original_name],
            $request,
            'properties',
        );

        return response()->json($this->transformMedia($media), 201);
    }

    public function reorderMedia(Request $request, int $id): JsonResponse
    {
        $property = Property::query()->findOrFail($id);
        $this->authorize('update', $property);

        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.id' => ['required', 'integer'],
            'items.*.sort_order' => ['required', 'integer', 'min:0'],
            'items.*.is_primary' => ['nullable', 'boolean'],
        ]);

        DB::transaction(function () use ($property, $data): void {
            foreach ($data['items'] as $item) {
                $media = PropertyMedia::query()
                    ->where('property_id', $property->id)
                    ->where('id', $item['id'])
                    ->first();
                if (! $media) {
                    continue;
                }
                if (! empty($item['is_primary'])) {
                    PropertyMedia::query()
                        ->where('property_id', $property->id)
                        ->where('category', $media->category)
                        ->update(['is_primary' => false]);
                }
                $media->update([
                    'sort_order' => $item['sort_order'],
                    'is_primary' => array_key_exists('is_primary', $item) ? (bool) $item['is_primary'] : $media->is_primary,
                ]);
            }
        });

        return response()->json([
            'media' => $property->media()->get()->map(fn (PropertyMedia $m) => $this->transformMedia($m))->values(),
        ]);
    }

    public function deleteMedia(Request $request, int $id, int $mediaId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $property = Property::query()->findOrFail($id);
        $this->authorize('update', $property);

        $media = PropertyMedia::query()
            ->where('property_id', $property->id)
            ->where('id', $mediaId)
            ->firstOrFail();

        Storage::disk($media->disk)->delete($media->path);
        $name = $media->original_name;
        $media->delete();

        AuditLogger::log(
            'property_media_deleted',
            "Suppression média ({$name}) sur {$property->reference}",
            $property,
            $actor,
            ['media_id' => $mediaId, 'original_name' => $name],
            $request,
            'properties',
        );

        return response()->json(null, 204);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateProperty(Request $request, bool $partial): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'parent_id' => ['nullable', 'integer', 'exists:properties,id'],
            'name' => [$req, 'string', 'max:180'],
            'ownership_type' => [$req, 'string', Rule::in(Property::OWNERSHIP_TYPES)],
            'owner_id' => ['nullable', 'integer'],
            'owner_name' => ['nullable', 'string', 'max:180'],
            'property_type' => [$req, 'string', Rule::in(Property::PROPERTY_TYPES)],
            'status' => [$req, 'string', Rule::in(Property::STATUSES)],
            'city' => [$req, 'string', 'max:100'],
            'neighborhood' => ['nullable', 'string', 'max:120'],
            'landmark' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:255'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'area_sqm' => ['nullable', 'numeric', 'min:0'],
            'rooms' => ['nullable', 'integer', 'min:0', 'max:500'],
            'bedrooms' => ['nullable', 'integer', 'min:0', 'max:200'],
            'bathrooms' => ['nullable', 'integer', 'min:0', 'max:200'],
            'floor' => ['nullable', 'string', 'max:32'],
            'amenities' => ['nullable', 'array'],
            'reference_rent_xaf' => ['nullable', 'integer', 'min:0'],
            'reference_sale_price_xaf' => ['nullable', 'integer', 'min:0'],
            'monthly_charges_xaf' => ['nullable', 'integer', 'min:0'],
            'deposit_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'advance_months' => ['nullable', 'integer', 'min:0', 'max:60'],
            'land_title_number' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:5000'],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function transformProperty(Property $p, bool $detailed = false): array
    {
        $primaryPhoto = $p->relationLoaded('media')
            ? $p->media->first(fn (PropertyMedia $m) => $m->category === 'photo' && $m->is_primary)
                ?? $p->media->first(fn (PropertyMedia $m) => $m->category === 'photo')
            : null;

        $base = [
            'id' => $p->id,
            'reference' => $p->reference,
            'parent_id' => $p->parent_id,
            'parent' => $p->relationLoaded('parent') && $p->parent ? [
                'id' => $p->parent->id,
                'reference' => $p->parent->reference,
                'name' => $p->parent->name,
            ] : null,
            'name' => $p->name,
            'ownership_type' => $p->ownership_type,
            'owner_id' => $p->owner_id,
            'owner_name' => $p->owner_name,
            'property_type' => $p->property_type,
            'status' => $p->status,
            'city' => $p->city,
            'neighborhood' => $p->neighborhood,
            'landmark' => $p->landmark,
            'address' => $p->address,
            'latitude' => $p->latitude,
            'longitude' => $p->longitude,
            'area_sqm' => $p->area_sqm,
            'rooms' => $p->rooms,
            'bedrooms' => $p->bedrooms,
            'bathrooms' => $p->bathrooms,
            'floor' => $p->floor,
            'amenities' => $p->amenities ?? [],
            'reference_rent_xaf' => $p->reference_rent_xaf,
            'reference_sale_price_xaf' => $p->reference_sale_price_xaf,
            'monthly_charges_xaf' => $p->monthly_charges_xaf,
            'deposit_amount_xaf' => $p->deposit_amount_xaf,
            'advance_months' => $p->advance_months,
            'land_title_number' => $p->land_title_number,
            'description' => $p->description,
            'children_count' => $p->children_count ?? ($p->relationLoaded('children') ? $p->children->count() : 0),
            'primary_photo_url' => $primaryPhoto ? PrivateStorage::temporaryUrl($primaryPhoto->disk, $primaryPhoto->path, 30) : null,
            'archive_reason' => $p->archive_reason,
            'deleted_at' => $p->deleted_at?->toIso8601String(),
            'created_at' => $p->created_at?->toIso8601String(),
            'updated_at' => $p->updated_at?->toIso8601String(),
        ];

        if ($detailed) {
            $base['creator'] = $p->relationLoaded('creator') && $p->creator ? [
                'id' => $p->creator->id,
                'name' => $p->creator->name,
            ] : null;
            $base['media'] = $p->relationLoaded('media')
                ? $p->media->map(fn (PropertyMedia $m) => $this->transformMedia($m))->values()
                : [];
            $base['children'] = $p->relationLoaded('children')
                ? $p->children->map(fn (Property $c) => $this->transformProperty($c, false))->values()
                : [];
            $base['status_histories'] = $p->relationLoaded('statusHistories')
                ? $p->statusHistories->map(fn (PropertyStatusHistory $h) => [
                    'id' => $h->id,
                    'from_status' => $h->from_status,
                    'to_status' => $h->to_status,
                    'reason' => $h->reason,
                    'actor' => $h->actor?->name,
                    'created_at' => $h->created_at?->toIso8601String(),
                ])->values()
                : [];
        }

        return $base;
    }

    /**
     * @return array<string, mixed>
     */
    private function transformMedia(PropertyMedia $m): array
    {
        return [
            'id' => $m->id,
            'category' => $m->category,
            'title' => $m->title,
            'original_name' => $m->original_name,
            'mime_type' => $m->mime_type,
            'size_bytes' => $m->size_bytes,
            'is_primary' => $m->is_primary,
            'sort_order' => $m->sort_order,
            'url' => PrivateStorage::temporaryUrl($m->disk, $m->path, 30),
            'uploaded_by' => $m->relationLoaded('uploader') ? $m->uploader?->name : null,
            'created_at' => $m->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function transformTreeNode(Property $p): array
    {
        return [
            'id' => $p->id,
            'reference' => $p->reference,
            'name' => $p->name,
            'property_type' => $p->property_type,
            'status' => $p->status,
            'ownership_type' => $p->ownership_type,
            'city' => $p->city,
            'neighborhood' => $p->neighborhood,
            'area_sqm' => $p->area_sqm,
            'reference_rent_xaf' => $p->reference_rent_xaf,
            'children' => $p->allChildren->map(fn (Property $c) => $this->transformTreeNode($c))->values(),
        ];
    }
}
