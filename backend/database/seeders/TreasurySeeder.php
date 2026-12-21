<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\FinancialAccount;
use App\Models\FinancialCategory;
use Illuminate\Database\Seeder;

/**
 * Seeder Annexe A : comptes de trésorerie par défaut & catégories / sous-catégories XAF.
 */
final class TreasurySeeder extends Seeder
{
    public function run(): void
    {
        $accounts = [
            ['name' => 'Caisse principale', 'type' => 'cash', 'provider' => 'Espèces Douala', 'account_number' => 'CAISSE-01', 'initial_balance_xaf' => 0],
            ['name' => 'Banque Afriland XAF', 'type' => 'bank', 'provider' => 'Afriland First Bank', 'account_number' => '10005-****-01', 'initial_balance_xaf' => 0],
            ['name' => 'MTN Mobile Money', 'type' => 'mobile_money', 'provider' => 'MTN MoMo', 'account_number' => '+237 67* *** ***', 'initial_balance_xaf' => 0],
            ['name' => 'Orange Money', 'type' => 'mobile_money', 'provider' => 'Orange Money', 'account_number' => '+237 69* *** ***', 'initial_balance_xaf' => 0],
        ];

        foreach ($accounts as $acc) {
            FinancialAccount::query()->firstOrCreate(
                ['name' => $acc['name']],
                $acc + ['currency' => 'XAF', 'is_active' => true]
            );
        }

        // Entrées (Annexe A)
        $incomeGroups = [
            'INC-RENT' => ['Loyers & locations', 'Rent & leases', false, false, [
                ['INC-RENT-HAB', 'Loyers habitation', 'Residential rent'],
                ['INC-RENT-COM', 'Loyers commerciaux', 'Commercial rent'],
                ['INC-RENT-SEA', 'Locations saisonnières', 'Seasonal rentals'],
            ]],
            'INC-DEP' => ['Cautions & dépôts', 'Security deposits', false, true, [
                ['INC-DEP-REC', 'Caution reçue', 'Deposit received'],
            ]],
            'INC-FEE' => ['Honoraires & commissions', 'Fees & commissions', false, false, [
                ['INC-FEE-MGT', 'Commission gestion locative', 'Management fee'],
                ['INC-FEE-SALE', 'Commission de vente', 'Sales commission'],
            ]],
            'INC-SALE' => ['Ventes & acomptes projets', 'Sales & project deposits', false, false, [
                ['INC-SALE-LOT', 'Vente terrain / lot', 'Land / lot sale'],
                ['INC-SALE-RES', 'Acompte réservation', 'Reservation deposit'],
            ]],
            'INC-OTH' => ['Autres produits', 'Other income', false, false, []],
        ];

        foreach ($incomeGroups as $code => [$fr, $en, $reqReceipt, $isDeposit, $children]) {
            $parent = FinancialCategory::query()->firstOrCreate(
                ['code' => $code],
                ['type' => 'income', 'name_fr' => $fr, 'name_en' => $en, 'requires_receipt' => $reqReceipt, 'is_deposit' => $isDeposit, 'is_active' => true]
            );
            foreach ($children as [$cCode, $cFr, $cEn]) {
                FinancialCategory::query()->firstOrCreate(
                    ['code' => $cCode],
                    ['parent_id' => $parent->id, 'type' => 'income', 'name_fr' => $cFr, 'name_en' => $cEn, 'requires_receipt' => $reqReceipt, 'is_deposit' => $isDeposit, 'is_active' => true]
                );
            }
        }

        // Sorties (Annexe A)
        $expenseGroups = [
            'EXP-PRJ' => ['Chantiers & travaux', 'Construction & works', true, false, [
                ['EXP-PRJ-MAT', 'Matériaux & fournitures', 'Materials & supplies'],
                ['EXP-PRJ-MO', 'Main-d\'œuvre & sous-traitance', 'Labor & subcontractors'],
            ]],
            'EXP-MNT' => ['Maintenance & entretien', 'Maintenance & repairs', true, false, [
                ['EXP-MNT-REP', 'Réparations courantes', 'Routine repairs'],
                ['EXP-MNT-UTIL', 'ENEO / CAMWATER', 'Utilities (ENEO/CAMWATER)'],
            ]],
            'EXP-OPS' => ['Charges de fonctionnement', 'Operating expenses', true, false, [
                ['EXP-OPS-SAL', 'Salaires & indemnités', 'Salaries & allowances'],
                ['EXP-OPS-OFFICE', 'Loyer bureau & fournitures', 'Office rent & supplies'],
                ['EXP-OPS-COM', 'Télécom & internet', 'Telecom & internet'],
            ]],
            'EXP-TAX' => ['Impôts & taxes (DGI)', 'Taxes & duties (DGI)', true, false, [
                ['EXP-TAX-VAT', 'Reversement TVA', 'VAT remittance'],
                ['EXP-TAX-WH', 'Précompte sur loyer', 'Rent withholding tax'],
            ]],
            'EXP-MND' => ['Reversements mandants', 'Owner payouts', true, false, []],
            'EXP-DEP' => ['Restitution caution', 'Deposit refund', false, true, []],
        ];

        foreach ($expenseGroups as $code => [$fr, $en, $reqReceipt, $isDeposit, $children]) {
            $parent = FinancialCategory::query()->firstOrCreate(
                ['code' => $code],
                ['type' => 'expense', 'name_fr' => $fr, 'name_en' => $en, 'requires_receipt' => $reqReceipt, 'is_deposit' => $isDeposit, 'is_active' => true]
            );
            foreach ($children as [$cCode, $cFr, $cEn]) {
                FinancialCategory::query()->firstOrCreate(
                    ['code' => $cCode],
                    ['parent_id' => $parent->id, 'type' => 'expense', 'name_fr' => $cFr, 'name_en' => $cEn, 'requires_receipt' => $reqReceipt, 'is_deposit' => $isDeposit, 'is_active' => true]
                );
            }
        }
    }
}
