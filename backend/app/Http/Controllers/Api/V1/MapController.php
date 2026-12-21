<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CommercialZone;
use App\Models\Property;
use App\Models\ServiceLocation;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class MapController extends Controller
{
    public function markers(Request $request): JsonResponse
    {
        $propertyQuery = Property::query()
            ->whereNotNull('latitude')
            ->whereNotNull('longitude');

        if ($type = $request->string('property_type')->trim()->toString()) {
            $propertyQuery->where('property_type', $type);
        }
        if ($status = $request->string('status')->trim()->toString()) {
            $propertyQuery->where('status', $status);
        }
        if ($city = $request->string('city')->trim()->toString()) {
            $propertyQuery->where('city', $city);
        }
        if ($ownership = $request->string('ownership_type')->trim()->toString()) {
            $propertyQuery->where('ownership_type', $ownership);
        }
        if ($search = $request->string('search')->trim()->toString()) {
            $like = '%'.$search.'%';
            $propertyQuery->where(function (Builder $q) use ($like): void {
                $q->where('reference', 'like', $like)
                    ->orWhere('name', 'like', $like)
                    ->orWhere('city', 'like', $like)
                    ->orWhere('neighborhood', 'like', $like)
                    ->orWhere('land_title_number', 'like', $like);
            });
        }

        $properties = $propertyQuery->orderBy('name')->get()->map(function (Property $p): array {
            return [
                'kind' => 'property',
                'id' => $p->id,
                'reference' => $p->reference,
                'title' => $p->name,
                'category' => $p->property_type,
                'status' => $p->status,
                'ownership_type' => $p->ownership_type,
                'city' => $p->city,
                'district' => $p->neighborhood,
                'address' => $p->address ?? $p->landmark,
                'latitude' => (float) $p->latitude,
                'longitude' => (float) $p->longitude,
                'area_sqm' => $p->area_sqm !== null ? (float) $p->area_sqm : null,
                'reference_rent_xaf' => $p->reference_rent_xaf !== null ? (int) $p->reference_rent_xaf : null,
                'reference_sale_price_xaf' => $p->reference_sale_price_xaf !== null ? (int) $p->reference_sale_price_xaf : null,
                'land_title_number' => $p->land_title_number,
                'parcel_geojson' => $p->parcel_geojson ?? null,
            ];
        })->values();

        $includeServices = $request->boolean('include_services', true);
        $services = collect();
        if ($includeServices) {
            $sq = ServiceLocation::query()->where('is_active', true);
            if ($city = $request->string('city')->trim()->toString()) {
                $sq->where('city', $city);
            }
            if ($search = $request->string('search')->trim()->toString()) {
                $like = '%'.$search.'%';
                $sq->where(function (Builder $q) use ($like): void {
                    $q->where('name', 'like', $like)
                        ->orWhere('city', 'like', $like)
                        ->orWhere('district', 'like', $like)
                        ->orWhere('address', 'like', $like);
                });
            }
            $services = $sq->orderBy('name')->get()->map(fn (ServiceLocation $s): array => [
                'kind' => 'service',
                'id' => $s->id,
                'reference' => strtoupper($s->type),
                'title' => $s->name,
                'category' => $s->type,
                'status' => 'active',
                'city' => $s->city,
                'district' => $s->district,
                'address' => $s->address,
                'phone' => $s->phone,
                'email' => $s->email,
                'latitude' => (float) $s->latitude,
                'longitude' => (float) $s->longitude,
                'description' => $s->description,
            ])->values();
        }

        $includeZones = $request->boolean('include_zones', true);
        $zones = collect();
        if ($includeZones) {
            $zq = CommercialZone::query()
                ->where('is_active', true)
                ->whereNotNull('latitude')
                ->whereNotNull('longitude');
            if ($city = $request->string('city')->trim()->toString()) {
                $zq->where('city', $city);
            }
            $zones = $zq->orderBy('name')->get()->map(fn (CommercialZone $z): array => [
                'kind' => 'zone',
                'id' => $z->id,
                'reference' => 'ZONE',
                'title' => $z->name,
                'category' => 'commercial_zone',
                'status' => 'active',
                'city' => $z->city,
                'district' => $z->districts,
                'address' => $z->districts,
                'latitude' => (float) $z->latitude,
                'longitude' => (float) $z->longitude,
                'description' => $z->description,
            ])->values();
        }

        $unmappedPropertiesCount = Property::query()
            ->where(function (Builder $q): void {
                $q->whereNull('latitude')->orWhereNull('longitude');
            })
            ->count();

        return response()->json([
            'markers' => $properties->concat($services)->concat($zones)->values(),
            'summary' => [
                'properties_count' => $properties->count(),
                'services_count' => $services->count(),
                'zones_count' => $zones->count(),
                'unmapped_properties_count' => $unmappedPropertiesCount,
            ],
        ]);
    }

    public function storeService(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        if (! $actor->hasAnyRole([RolesAndPermissions::ROLE_DG, RolesAndPermissions::ROLE_ADMIN_SYSTEM, RolesAndPermissions::ROLE_PROPERTY_MANAGER])) {
            abort(403, 'Permission insuffisante.');
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'type' => ['required', Rule::in(ServiceLocation::TYPES)],
            'city' => ['required', 'string', 'max:100'],
            'district' => ['nullable', 'string', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:160'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'description' => ['nullable', 'string', 'max:1000'],
        ]);

        $service = ServiceLocation::query()->create([
            ...$data,
            'is_active' => true,
            'created_by' => $actor->id,
        ]);

        AuditLogger::log(
            'service_location_created',
            'Création du point de service '.$service->name,
            $service,
            $actor,
            ['type' => $service->type, 'city' => $service->city],
        );

        return response()->json($service, 201);
    }

    public function deleteService(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        if (! $actor->hasAnyRole([RolesAndPermissions::ROLE_DG, RolesAndPermissions::ROLE_ADMIN_SYSTEM])) {
            abort(403, 'Permission insuffisante.');
        }

        $service = ServiceLocation::query()->findOrFail($id);
        $service->delete();

        AuditLogger::log(
            'service_location_deleted',
            'Suppression du point de service '.$service->name,
            null,
            $actor,
            ['service_id' => $id, 'name' => $service->name],
        );

        return response()->json(['deleted' => true]);
    }
}
