<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\NumberSequence;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Générateur atomique de numérotation unique séquentielle (RG-01).
 * Exemple : DJK-BIEN-2026-0001
 */
final class SequenceGenerator
{
    public static function next(string $entityKey, ?int $year = null, int $padding = 4): string
    {
        $prefixes = config('djokhouse.prefixes', []);
        if (! isset($prefixes[$entityKey])) {
            throw new InvalidArgumentException("Unknown sequence entity key: {$entityKey}");
        }

        $prefix = (string) $prefixes[$entityKey];
        $targetYear = $year ?? DoualaTime::toDisplay(DoualaTime::nowUtc())->year;

        $nextValue = DB::transaction(function () use ($prefix, $targetYear): int {
            $sequence = NumberSequence::query()
                ->where('prefix', $prefix)
                ->where('year', $targetYear)
                ->lockForUpdate()
                ->first();

            if (! $sequence) {
                $sequence = NumberSequence::query()->create([
                    'prefix' => $prefix,
                    'year' => $targetYear,
                    'last_value' => 1,
                ]);

                return 1;
            }

            $sequence->last_value += 1;
            $sequence->save();

            return $sequence->last_value;
        });

        return sprintf('%s-%d-%0'.$padding.'d', $prefix, $targetYear, $nextValue);
    }
}
