<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Setting;
use App\Models\TaxRate;
use Illuminate\Database\Seeder;

final class SettingsAndTaxRatesSeeder extends Seeder
{
    public function run(): void
    {
        $defaults = [
            // Identité & coordonnées légales
            ['group' => 'company', 'key' => 'company.name', 'type' => 'string', 'value' => 'DjoKhouse SARL', 'description' => 'Raison sociale officielle'],
            ['group' => 'company', 'key' => 'company.slogan', 'type' => 'string', 'value' => 'Un Camerounais, un terrain', 'description' => 'Slogan officiel'],
            ['group' => 'company', 'key' => 'company.address', 'type' => 'string', 'value' => 'Douala, Cameroun', 'description' => 'Siège social'],
            ['group' => 'company', 'key' => 'company.rccm', 'type' => 'string', 'value' => '', 'description' => 'Registre du Commerce et du Crédit Mobilier'],
            ['group' => 'company', 'key' => 'company.niu', 'type' => 'string', 'value' => '', 'description' => 'Numéro d’Identifiant Unique'],
            ['group' => 'company', 'key' => 'company.phone', 'type' => 'string', 'value' => '+237 690 000 000', 'description' => 'Téléphone officiel'],
            ['group' => 'company', 'key' => 'company.email', 'type' => 'string', 'value' => 'contact@djokhouse.cm', 'description' => 'E-mail officiel'],
            ['group' => 'company', 'key' => 'company.representative_name', 'type' => 'string', 'value' => '', 'description' => 'Représentant légal'],
            ['group' => 'company', 'key' => 'company.representative_title', 'type' => 'string', 'value' => 'Gérant / Directeur Général', 'description' => 'Qualité du représentant légal'],
            ['group' => 'company', 'key' => 'company.logo_path', 'type' => 'file', 'value' => null, 'description' => 'Logo HD privé (PDF / en-têtes)'],
            ['group' => 'company', 'key' => 'company.stamp_path', 'type' => 'file', 'value' => null, 'description' => 'Cachet & signature PNG transparent'],

            // Coordonnées bancaires & Mobile Money
            ['group' => 'banking', 'key' => 'banking.bank_name', 'type' => 'string', 'value' => '', 'description' => 'Banque principale'],
            ['group' => 'banking', 'key' => 'banking.iban_or_rib', 'type' => 'string', 'value' => '', 'description' => 'RIB / Numéro de compte'],
            ['group' => 'banking', 'key' => 'banking.mtn_momo', 'type' => 'string', 'value' => '', 'description' => 'Numéro MTN Mobile Money'],
            ['group' => 'banking', 'key' => 'banking.orange_money', 'type' => 'string', 'value' => '', 'description' => 'Numéro Orange Money'],

            // Règles métier
            ['group' => 'business', 'key' => 'business.default_notice_days', 'type' => 'integer', 'value' => '60', 'description' => 'Durée de préavis par défaut (jours)'],
            ['group' => 'business', 'key' => 'business.grace_period_days', 'type' => 'integer', 'value' => '5', 'description' => 'Délai de grâce avant pénalités (jours)'],
            ['group' => 'business', 'key' => 'business.late_penalty_bps', 'type' => 'integer', 'value' => '500', 'description' => 'Pénalité de retard par défaut (500 bps = 5 %)'],
            ['group' => 'business', 'key' => 'business.default_management_fee_bps', 'type' => 'integer', 'value' => '1000', 'description' => 'Honoraires de gestion par défaut (1000 bps = 10 %)'],
            ['group' => 'business', 'key' => 'business.reminder_offsets_days', 'type' => 'json', 'value' => json_encode([-5, 0, 5, 15]), 'description' => 'Décalages relances loyers (jours)'],
            ['group' => 'business', 'key' => 'business.lease_expiry_alerts_days', 'type' => 'json', 'value' => json_encode([90, 60, 30, 7]), 'description' => 'Alertes fin de bail (jours avant)'],

            // Workflows & seuils double validation
            ['group' => 'workflow', 'key' => 'workflow.double_validation_threshold_xaf', 'type' => 'integer', 'value' => (string) config('djokhouse.default_double_validation_threshold_xaf', 250000), 'description' => 'Seuil dépenses nécessitant double validation DG (FCFA)'],
            ['group' => 'workflow', 'key' => 'workflow.require_contract_dg_validation', 'type' => 'boolean', 'value' => '1', 'description' => 'Validation DG obligatoire pour apposer le cachet sur les contrats'],
            ['group' => 'workflow', 'key' => 'workflow.require_crg_dg_validation', 'type' => 'boolean', 'value' => '1', 'description' => 'Validation DG obligatoire avant reversement CRG'],

            // Numérotation séquentielle RG-01
            ['group' => 'numbering', 'key' => 'numbering.prefixes', 'type' => 'json', 'value' => json_encode(config('djokhouse.prefixes', [])), 'description' => 'Préfixes officiels RG-01'],
            ['group' => 'numbering', 'key' => 'numbering.padding', 'type' => 'integer', 'value' => '4', 'description' => 'Nombre de chiffres du compteur annuel'],
        ];

        foreach ($defaults as $item) {
            Setting::query()->firstOrCreate(
                ['key' => $item['key']],
                $item,
            );
        }

        // Taux fiscaux camerounais initiaux (historisés par date d'effet, jamais figés en dur)
        TaxRate::query()->firstOrCreate(
            [
                'tax_type' => 'vat',
                'effective_from' => '2020-01-01',
                'applies_to' => 'commercial_lease',
            ],
            [
                'label_fr' => 'TVA standard Cameroun (CAC inclus)',
                'label_en' => 'Cameroon standard VAT (incl. CAC)',
                'rate_bps' => 1925, // 19,25 %
                'effective_to' => null,
                'notes' => 'Taux légal applicable aux baux commerciaux / professionnels par défaut.',
                'is_active' => true,
            ],
        );

        TaxRate::query()->firstOrCreate(
            [
                'tax_type' => 'withholding',
                'effective_from' => '2020-01-01',
                'applies_to' => 'commercial_lease',
            ],
            [
                'label_fr' => 'Précompte sur loyer',
                'label_en' => 'Rent withholding tax',
                'rate_bps' => 1000, // 10,00 %
                'effective_to' => null,
                'notes' => 'Précompte légal sur le montant HT des loyers soumis.',
                'is_active' => true,
            ],
        );
    }
}
