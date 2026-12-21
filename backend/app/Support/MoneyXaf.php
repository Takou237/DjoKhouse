<?php

declare(strict_types=1);

namespace App\Support;

use InvalidArgumentException;

/**
 * Helpers monétaires stricts en Franc CFA (XAF) — RG-02.
 * Tous les montants sont manipulés en entiers (BIGINT), sans flottants persistés.
 */
final class MoneyXaf
{
    public const CURRENCY = 'XAF';

    /**
     * Formate un montant entier XAF pour affichage FR ou EN (ex. "500 000 FCFA").
     */
    public static function format(int $amount, string $locale = 'fr'): string
    {
        $thousandsSeparator = $locale === 'en' ? ',' : ' ';

        return number_format($amount, 0, '', $thousandsSeparator).' FCFA';
    }

    /**
     * Calcule un pourcentage (ex. taux 19.25 ou 10.00 exprimé en points de pourcentage)
     * en arrondissant au FCFA entier le plus proche (HALF_UP).
     */
    public static function percentage(int $baseAmount, string|float $ratePercent): int
    {
        $rate = (string) $ratePercent;
        if (! is_numeric($rate) || bccomp($rate, '0', 6) < 0) {
            throw new InvalidArgumentException("Invalid tax rate: {$rate}");
        }

        // Calcul décimal exact via BCMath pour éviter toute erreur flottante
        $raw = bcdiv(bcmul((string) $baseAmount, $rate, 6), '100', 6);
        $isNegative = str_starts_with($raw, '-');
        $adjusted = $isNegative ? bcsub($raw, '0.5', 6) : bcadd($raw, '0.5', 6);

        return (int) bcadd($adjusted, '0', 0);
    }

    /**
     * Calcule TVA, TTC, précompte (retenue à la source sur HT) et Net à encaisser.
     *
     * @return array{amount_ht:int, vat_rate:string, vat_amount:int, amount_ttc:int, withholding_rate:string, withholding_amount:int, net_payable:int}
     */
    public static function computeTaxBreakdown(
        int $amountHt,
        string|float $vatRate = '0',
        string|float $withholdingRate = '0',
    ): array {
        if ($amountHt < 0) {
            throw new InvalidArgumentException('Amount HT must be non-negative.');
        }

        $vatRateStr = number_format((float) $vatRate, 2, '.', '');
        $withholdingRateStr = number_format((float) $withholdingRate, 2, '.', '');

        $vatAmount = self::percentage($amountHt, $vatRateStr);
        $amountTtc = $amountHt + $vatAmount;
        $withholdingAmount = self::percentage($amountHt, $withholdingRateStr);
        $netPayable = $amountTtc - $withholdingAmount;

        return [
            'amount_ht' => $amountHt,
            'vat_rate' => $vatRateStr,
            'vat_amount' => $vatAmount,
            'amount_ttc' => $amountTtc,
            'withholding_rate' => $withholdingRateStr,
            'withholding_amount' => $withholdingAmount,
            'net_payable' => $netPayable,
        ];
    }
}
