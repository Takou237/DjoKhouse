<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\TaxRate;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class TaxRateController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->can('settings.view')
                || $actor->can('settings.manage')
                || $actor->can('transactions.view'),
            403,
        );

        $query = TaxRate::query()->orderBy('tax_type')->orderByDesc('effective_from')->orderByDesc('id');

        if ($type = $request->query('tax_type')) {
            $query->where('tax_type', (string) $type);
        }

        $rates = $query->get()->map(fn (TaxRate $rate) => [
            'id' => $rate->id,
            'tax_type' => $rate->tax_type,
            'label_fr' => $rate->label_fr,
            'label_en' => $rate->label_en,
            'rate_bps' => $rate->rate_bps,
            'percentage' => $rate->percentageString(),
            'effective_from' => $rate->effective_from?->toDateString(),
            'effective_to' => $rate->effective_to?->toDateString(),
            'applies_to' => $rate->applies_to,
            'notes' => $rate->notes,
            'is_active' => $rate->is_active,
            'created_at' => $rate->created_at?->toIso8601String(),
        ]);

        return response()->json([
            'data' => $rates,
            'active_today' => [
                'vat' => ($vat = TaxRate::activeOn('vat', null, 'commercial_lease'))
                    ? ['id' => $vat->id, 'rate_bps' => $vat->rate_bps, 'percentage' => $vat->percentageString(), 'effective_from' => $vat->effective_from?->toDateString()]
                    : null,
                'withholding' => ($wht = TaxRate::activeOn('withholding', null, 'commercial_lease'))
                    ? ['id' => $wht->id, 'rate_bps' => $wht->rate_bps, 'percentage' => $wht->percentageString(), 'effective_from' => $wht->effective_from?->toDateString()]
                    : null,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->can('settings.manage'), 403);

        $data = $request->validate([
            'tax_type' => ['required', Rule::in(['vat', 'withholding'])],
            'label_fr' => ['required', 'string', 'max:150'],
            'label_en' => ['required', 'string', 'max:150'],
            'rate_bps' => ['required', 'integer', 'min:0', 'max:10000'],
            'effective_from' => ['required', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'applies_to' => ['required', Rule::in(['all', 'commercial_lease', 'residential_lease'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $taxRate = TaxRate::query()->create([
            ...$data,
            'is_active' => true,
            'created_by' => $actor->id,
        ]);

        AuditLogger::log(
            'tax_rate_created',
            "Création d'un taux fiscal ({$taxRate->tax_type} — {$taxRate->percentageString()} %)",
            $taxRate,
            $actor,
            $data,
            $request,
            'settings',
        );

        return response()->json([
            'id' => $taxRate->id,
            'tax_type' => $taxRate->tax_type,
            'label_fr' => $taxRate->label_fr,
            'label_en' => $taxRate->label_en,
            'rate_bps' => $taxRate->rate_bps,
            'percentage' => $taxRate->percentageString(),
            'effective_from' => $taxRate->effective_from?->toDateString(),
            'effective_to' => $taxRate->effective_to?->toDateString(),
            'applies_to' => $taxRate->applies_to,
            'notes' => $taxRate->notes,
            'is_active' => $taxRate->is_active,
        ], 201);
    }

    public function update(Request $request, TaxRate $taxRate): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->can('settings.manage'), 403);

        $data = $request->validate([
            'label_fr' => ['sometimes', 'string', 'max:150'],
            'label_en' => ['sometimes', 'string', 'max:150'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:'.$taxRate->effective_from?->toDateString()],
            'notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $before = $taxRate->only(array_keys($data));
        $taxRate->update($data);

        AuditLogger::log(
            'tax_rate_updated',
            "Mise à jour du taux fiscal #{$taxRate->id}",
            $taxRate,
            $actor,
            ['before' => $before, 'after' => $data],
            $request,
            'settings',
        );

        return response()->json([
            'id' => $taxRate->id,
            'tax_type' => $taxRate->tax_type,
            'label_fr' => $taxRate->label_fr,
            'label_en' => $taxRate->label_en,
            'rate_bps' => $taxRate->rate_bps,
            'percentage' => $taxRate->percentageString(),
            'effective_from' => $taxRate->effective_from?->toDateString(),
            'effective_to' => $taxRate->effective_to?->toDateString(),
            'applies_to' => $taxRate->applies_to,
            'notes' => $taxRate->notes,
            'is_active' => $taxRate->is_active,
        ]);
    }
}
