<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\TaxRate;
use Carbon\CarbonInterface;

/**
 * Calculs fiscaux et totaux de facturation en entiers BIGINT FCFA (RG-02).
 * Aucune valeur de taux n'est figée en dur : résolution via tax_rates par date d'effet.
 */
final class BillingCalculator
{
    /**
     * @param  array<int, array{unit_price_xaf: int|string, quantity: int|string}>  $items
     * @return array{
     *   subtotal_xaf: int,
     *   discount_xaf: int,
     *   taxable_xaf: int,
     *   vat_rate_bps: int,
     *   vat_amount_xaf: int,
     *   withholding_rate_bps: int,
     *   withholding_amount_xaf: int,
     *   total_ttc_xaf: int,
     *   net_payable_xaf: int,
     *   normalized_items: array<int, array{unit_price_xaf: int, quantity: int, line_total_xaf: int}>
     * }
     */
    public static function compute(
        array $items,
        int $discountXaf,
        bool $applyVat,
        bool $applyWithholding,
        CarbonInterface|string|null $effectiveDate = null,
    ): array {
        $subtotal = 0;
        $normalized = [];

        foreach ($items as $item) {
            $unit = max(0, (int) ($item['unit_price_xaf'] ?? 0));
            $qty = max(1, (int) ($item['quantity'] ?? 1));
            $lineTotal = $unit * $qty;
            $subtotal += $lineTotal;
            $normalized[] = [
                'unit_price_xaf' => $unit,
                'quantity' => $qty,
                'line_total_xaf' => $lineTotal,
            ];
        }

        $discount = max(0, min($discountXaf, $subtotal));
        $taxable = max(0, $subtotal - $discount);

        $vatRateBps = 0;
        $vatAmount = 0;
        if ($applyVat) {
            $vatRate = TaxRate::activeOn('vat', $effectiveDate);
            $vatRateBps = $vatRate ? (int) $vatRate->rate_bps : 0;
            $vatAmount = (int) round(($taxable * $vatRateBps) / 10000);
        }

        $withholdingRateBps = 0;
        $withholdingAmount = 0;
        if ($applyWithholding) {
            $withholdingRate = TaxRate::activeOn('withholding_rent', $effectiveDate)
                ?? TaxRate::activeOn('withholding', $effectiveDate);
            $withholdingRateBps = $withholdingRate ? (int) $withholdingRate->rate_bps : 0;
            $withholdingAmount = (int) round(($taxable * $withholdingRateBps) / 10000);
        }

        $totalTtc = $taxable + $vatAmount;
        $netPayable = max(0, $totalTtc - $withholdingAmount);

        return [
            'subtotal_xaf' => $subtotal,
            'discount_xaf' => $discount,
            'taxable_xaf' => $taxable,
            'vat_rate_bps' => $vatRateBps,
            'vat_amount_xaf' => $vatAmount,
            'withholding_rate_bps' => $withholdingRateBps,
            'withholding_amount_xaf' => $withholdingAmount,
            'total_ttc_xaf' => $totalTtc,
            'net_payable_xaf' => $netPayable,
            'normalized_items' => $normalized,
        ];
    }
}
