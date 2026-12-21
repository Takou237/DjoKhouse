<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\MoneyXaf;
use PHPUnit\Framework\TestCase;

final class MoneyXafTest extends TestCase
{
    public function test_it_computes_cameroon_commercial_rent_tax_example_from_cdc(): void
    {
        // CDC v1.0, section 3.5.5 (p. 13) : 500 000 HT, TVA 19,25 %, précompte 10 %
        $result = MoneyXaf::computeTaxBreakdown(
            amountHt: 500000,
            vatRate: '19.25',
            withholdingRate: '10',
        );

        $this->assertSame(500000, $result['amount_ht']);
        $this->assertSame(96250, $result['vat_amount']);
        $this->assertSame(596250, $result['amount_ttc']);
        $this->assertSame(50000, $result['withholding_amount']);
        $this->assertSame(546250, $result['net_payable']);
    }

    public function test_it_formats_xaf_without_decimals(): void
    {
        $this->assertSame('546 250 FCFA', MoneyXaf::format(546250, 'fr'));
        $this->assertSame('546,250 FCFA', MoneyXaf::format(546250, 'en'));
    }
}
