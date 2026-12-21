<?php

declare(strict_types=1);

namespace App\Models;

use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaxRate extends Model
{
    protected $fillable = [
        'tax_type',
        'label_fr',
        'label_en',
        'rate_bps',
        'effective_from',
        'effective_to',
        'applies_to',
        'notes',
        'is_active',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'rate_bps' => 'integer',
            'effective_from' => 'date:Y-m-d',
            'effective_to' => 'date:Y-m-d',
            'is_active' => 'boolean',
        ];
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Taux en pourcentage formaté sans erreur flottante (ex: 1925 -> "19.25").
     */
    public function percentageString(): string
    {
        return number_format($this->rate_bps / 100, 2, '.', '');
    }

    /**
     * Résout le taux fiscal actif à une date d'effet donnée (jamais figé en dur).
     */
    public static function activeOn(
        string $taxType,
        CarbonInterface|string|null $date = null,
        ?string $appliesTo = null,
    ): ?self {
        $target = match (true) {
            $date instanceof CarbonInterface => $date->toDateString(),
            is_string($date) && $date !== '' => Carbon::parse($date)->toDateString(),
            default => now('Africa/Douala')->toDateString(),
        };

        $query = self::query()
            ->where('tax_type', $taxType)
            ->where('is_active', true)
            ->whereDate('effective_from', '<=', $target)
            ->where(function ($q) use ($target): void {
                $q->whereNull('effective_to')
                    ->orWhereDate('effective_to', '>=', $target);
            });

        if ($appliesTo !== null) {
            $query->whereIn('applies_to', [$appliesTo, 'all']);
        }

        return $query->orderByDesc('effective_from')->orderByDesc('id')->first();
    }
}
