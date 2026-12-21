<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\LandDossier;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class LandRegistryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = LandDossier::query()
            ->with(['property:id,reference,name,city,neighborhood,status,area_sqm', 'creator:id,name']);

        if ($request->boolean('with_archived')) {
            $query->withTrashed();
        } elseif ($request->boolean('only_archived')) {
            $query->onlyTrashed();
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%'.$search.'%';
            $query->where(function ($q) use ($like): void {
                $q->where('reference', 'like', $like)
                    ->orWhere('title', 'like', $like)
                    ->orWhere('land_title_number', 'like', $like)
                    ->orWhere('lot_number', 'like', $like)
                    ->orWhere('conservation_office', 'like', $like)
                    ->orWhere('notary_name', 'like', $like);
            });
        }

        if ($legalStatus = (string) $request->query('legal_status', '')) {
            $query->where('legal_status', $legalStatus);
        }

        if ($stage = (string) $request->query('development_stage', '')) {
            $query->where('development_stage', $stage);
        }

        if ($notaryStep = (string) $request->query('notary_step', '')) {
            $query->where('notary_step', $notaryStep);
        }

        $dossiers = $query->orderByDesc('created_at')->orderByDesc('id')->get();

        $summary = [
            'total' => $dossiers->whereNull('deleted_at')->count(),
            'tf_established' => $dossiers->whereNull('deleted_at')->where('legal_status', 'tf_established')->count(),
            'in_development' => $dossiers->whereNull('deleted_at')->whereIn('development_stage', ['subdivision_study', 'demarcation_vrd'])->count(),
            'total_area_sqm' => (float) $dossiers->whereNull('deleted_at')->sum(fn (LandDossier $d): float => (float) ($d->area_sqm ?? 0)),
        ];

        return response()->json([
            'data' => $dossiers->map(fn (LandDossier $d): array => $this->format($d))->values(),
            'summary' => $summary,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('land_registry.create')
                || $actor->hasPermissionTo('properties.create'),
            403,
        );

        $data = $this->validatePayload($request);
        $reference = SequenceGenerator::next('land_dossier');

        $dossier = LandDossier::query()->create([
            ...$data,
            'reference' => $reference,
            'created_by' => $actor->id,
        ]);

        AuditLogger::log(
            'land_dossier_created',
            "Création dossier foncier {$dossier->reference}",
            $dossier,
            $actor,
            ['legal_status' => $dossier->legal_status, 'development_stage' => $dossier->development_stage],
            $request,
            'land_registry',
        );

        return response()->json(
            $this->format($dossier->load(['property:id,reference,name,city,neighborhood,status,area_sqm', 'creator:id,name'])),
            201,
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('land_registry.update')
                || $actor->hasPermissionTo('properties.update'),
            403,
        );

        $dossier = LandDossier::query()->findOrFail($id);
        $data = $this->validatePayload($request, partial: true);
        $oldStage = $dossier->development_stage;
        $oldStep = $dossier->notary_step;

        $dossier->update($data);

        AuditLogger::log(
            'land_dossier_updated',
            "Mise à jour dossier foncier {$dossier->reference}",
            $dossier,
            $actor,
            [
                'old_stage' => $oldStage,
                'new_stage' => $dossier->development_stage,
                'old_notary_step' => $oldStep,
                'new_notary_step' => $dossier->notary_step,
            ],
            $request,
            'land_registry',
        );

        return response()->json(
            $this->format($dossier->fresh(['property:id,reference,name,city,neighborhood,status,area_sqm', 'creator:id,name']) ?? $dossier),
        );
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('properties.archive'),
            403,
        );

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $dossier = LandDossier::query()->findOrFail($id);
        $dossier->archive($data['reason'], $actor);

        AuditLogger::log(
            'land_dossier_archived',
            "Archivage dossier foncier {$dossier->reference}",
            $dossier,
            $actor,
            ['reason' => $data['reason']],
            $request,
            'land_registry',
        );

        return response()->json(['message' => 'Dossier foncier archivé.']);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('properties.restore'),
            403,
        );

        $dossier = LandDossier::onlyTrashed()->findOrFail($id);
        $dossier->restoreArchive($actor);

        AuditLogger::log(
            'land_dossier_restored',
            "Restauration dossier foncier {$dossier->reference}",
            $dossier,
            $actor,
            [],
            $request,
            'land_registry',
        );

        return response()->json(
            $this->format($dossier->fresh(['property:id,reference,name,city,neighborhood,status,area_sqm', 'creator:id,name']) ?? $dossier),
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function validatePayload(Request $request, bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'title' => [$req, 'string', 'max:200'],
            'land_title_number' => ['nullable', 'string', 'max:120'],
            'lot_number' => ['nullable', 'string', 'max:80'],
            'conservation_office' => ['nullable', 'string', 'max:150'],
            'area_sqm' => ['nullable', 'numeric', 'min:0'],
            'legal_status' => ['sometimes', Rule::in(LandDossier::LEGAL_STATUSES)],
            'development_stage' => ['sometimes', Rule::in(LandDossier::DEVELOPMENT_STAGES)],
            'notary_name' => ['nullable', 'string', 'max:150'],
            'notary_phone' => ['nullable', 'string', 'max:40'],
            'notary_step' => ['sometimes', Rule::in(LandDossier::NOTARY_STEPS)],
            'encumbrances' => ['nullable', 'string', 'max:2000'],
            'boundary_geojson' => ['nullable', 'array'],
            'acquisition_price_xaf' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function format(LandDossier $d): array
    {
        return [
            'id' => $d->id,
            'reference' => $d->reference,
            'property_id' => $d->property_id,
            'property' => $d->relationLoaded('property') && $d->property ? [
                'id' => $d->property->id,
                'reference' => $d->property->reference,
                'name' => $d->property->name,
                'city' => $d->property->city,
                'neighborhood' => $d->property->neighborhood,
                'status' => $d->property->status,
            ] : null,
            'title' => $d->title,
            'land_title_number' => $d->land_title_number,
            'lot_number' => $d->lot_number,
            'conservation_office' => $d->conservation_office,
            'area_sqm' => $d->area_sqm,
            'legal_status' => $d->legal_status,
            'development_stage' => $d->development_stage,
            'notary_name' => $d->notary_name,
            'notary_phone' => $d->notary_phone,
            'notary_step' => $d->notary_step,
            'encumbrances' => $d->encumbrances,
            'boundary_geojson' => $d->boundary_geojson,
            'acquisition_price_xaf' => $d->acquisition_price_xaf,
            'notes' => $d->notes,
            'creator_name' => $d->relationLoaded('creator') ? $d->creator?->name : null,
            'archive_reason' => $d->archive_reason,
            'deleted_at' => $d->deleted_at?->toIso8601String(),
            'created_at' => $d->created_at?->toIso8601String(),
            'updated_at' => $d->updated_at?->toIso8601String(),
        ];
    }
}
