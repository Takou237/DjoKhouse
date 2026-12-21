<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\ContractTemplate;
use Illuminate\Database\Seeder;

final class ContractTemplatesSeeder extends Seeder
{
    public function run(): void
    {
        $templates = [
            // FR templates
            [
                'code' => 'lease_furnished_fr',
                'type' => 'lease_furnished',
                'name' => 'Bail d\'habitation meublé',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Entre <strong>{{company.name}}</strong> (RCCM : {{company.rccm}}, NIU : {{company.niu}}), représentée par sa Direction Générale, agissant en qualité de Bailleur/Mandataire, et <strong>{{client.full_name}}</strong> (Pièce : {{client.id_num}}), ci-après dénommé le Preneur.</p><h3>Article 2 — Objet et désignation</h3><p>Le Bailleur donne en location meublée le bien situé à <strong>{{property.address}}</strong> (Titre foncier : {{property.title_no}}).</p><h3>Article 3 — Durée</h3><p>Le présent bail est consenti pour la période du <strong>{{lease.start_date}}</strong> au <strong>{{lease.end_date}}</strong>, avec un préavis de {{lease.notice_days}} jours.</p><h3>Article 4 — Loyer, caution et fiscalité</h3><p>Loyer mensuel : <strong>{{lease.rent_amount_xaf}}</strong>. Dépôt de garantie (caution) : <strong>{{lease.deposit_amount}}</strong>. TVA applicable : {{tax.vat_rate}} ; précompte sur loyer : {{tax.withholding}}.</p><h3>Article 5 — Conditions particulières</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'lease_unfurnished_fr',
                'type' => 'lease_unfurnished',
                'name' => 'Bail d\'habitation non meublé',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Entre <strong>{{company.name}}</strong> (RCCM : {{company.rccm}}) et <strong>{{client.full_name}}</strong> (Pièce : {{client.id_num}}), en présence du garant <strong>{{guarantor.full_name}}</strong>.</p><h3>Article 2 — Bien loué</h3><p>Bien non meublé situé à <strong>{{property.address}}</strong> (TF : {{property.title_no}}).</p><h3>Article 3 — Durée & Préavis</h3><p>Du <strong>{{lease.start_date}}</strong> au <strong>{{lease.end_date}}</strong>. Préavis : {{lease.notice_days}} jours.</p><h3>Article 4 — Loyer & Caution</h3><p>Loyer mensuel : <strong>{{lease.rent_amount_xaf}}</strong>. Caution : <strong>{{lease.deposit_amount}}</strong>.</p><h3>Article 5 — Clauses particulières</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'lease_commercial_fr',
                'type' => 'lease_commercial',
                'name' => 'Bail commercial / professionnel (OHADA / AUDCG)',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Régime juridique</h3><p>Le présent bail à usage professionnel est régi par l\'Acte Uniforme de l\'OHADA portant sur le droit commercial général (AUDCG).</p><h3>Article 2 — Parties</h3><p><strong>{{company.name}}</strong> (RCCM : {{company.rccm}}, NIU : {{company.niu}}) et <strong>{{client.full_name}}</strong> (ID/RCCM : {{client.id_num}}).</p><h3>Article 3 — Locaux</h3><p>Local situé à <strong>{{property.address}}</strong> (Titre foncier : {{property.title_no}}).</p><h3>Article 4 — Durée et loyer</h3><p>Du <strong>{{lease.start_date}}</strong> au <strong>{{lease.end_date}}</strong>. Loyer mensuel HT : <strong>{{lease.rent_amount_xaf}}</strong>. Caution : <strong>{{lease.deposit_amount}}</strong>. TVA : {{tax.vat_rate}} | Précompte : {{tax.withholding}}.</p><h3>Article 5 — Clauses particulières</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'lease_seasonal_fr',
                'type' => 'lease_seasonal',
                'name' => 'Contrat de location saisonnière',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Parties</h3><p><strong>{{company.name}}</strong> et <strong>{{client.full_name}}</strong>.</p><h3>Article 2 — Séjour</h3><p>Bien : <strong>{{property.address}}</strong>. Arrivée : <strong>{{lease.start_date}}</strong> — Départ : <strong>{{lease.end_date}}</strong>.</p><h3>Article 3 — Tarif & Dépôt</h3><p>Montant total du séjour : <strong>{{contract.total_amount_xaf}}</strong>. Caution : <strong>{{lease.deposit_amount}}</strong>.</p><h3>Article 4 — Conditions</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'management_mandate_fr',
                'type' => 'management_mandate',
                'name' => 'Mandat de gestion locative',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Mandant & Mandataire</h3><p>Le Mandant <strong>{{owner.full_name}}</strong> confie à <strong>{{company.name}}</strong> (RCCM : {{company.rccm}}) la gestion locative du bien sis à <strong>{{property.address}}</strong> (TF : {{property.title_no}}).</p><h3>Article 2 — Durée & Commission</h3><p>Mandat valable du <strong>{{lease.start_date}}</strong> au <strong>{{lease.end_date}}</strong>. Commission de gestion : <strong>{{mandate.commission_rate}}</strong>.</p><h3>Article 3 — Clauses particulières</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'sale_mandate_fr',
                'type' => 'sale_mandate',
                'name' => 'Mandat de vente',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Objet</h3><p><strong>{{owner.full_name}}</strong> mandate <strong>{{company.name}}</strong> pour la commercialisation du bien situé à <strong>{{property.address}}</strong> (TF : {{property.title_no}}).</p><h3>Article 2 — Prix & Rémunération</h3><p>Prix souhaité : <strong>{{contract.total_amount_xaf}}</strong>. Commission : <strong>{{mandate.commission_rate}}</strong>.</p><h3>Article 3 — Conditions</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'sale_agreement_fr',
                'type' => 'sale_agreement',
                'name' => 'Promesse / Compromis de vente',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Entre le Vendeur <strong>{{owner.full_name}}</strong>, l\'Acquéreur <strong>{{client.full_name}}</strong> ({{client.id_num}}), avec le concours de <strong>{{company.name}}</strong>.</p><h3>Article 2 — Désignation</h3><p>Bien immobilier : <strong>{{property.address}}</strong> (Titre foncier : {{property.title_no}}).</p><h3>Article 3 — Prix & Acompte</h3><p>Prix de vente convenu : <strong>{{contract.total_amount_xaf}}</strong>. Dépôt de réservation : <strong>{{lease.deposit_amount}}</strong>.</p><h3>Article 4 — Conditions suspensives</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'works_contract_fr',
                'type' => 'works_contract',
                'name' => 'Marché de travaux / Prestation',
                'locale' => 'fr',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Entre le Maître d\'ouvrage <strong>{{company.name}}</strong> (Projet : {{project.reference}}) et le Prestataire <strong>{{client.full_name}}</strong> ({{client.id_num}}).</p><h3>Article 2 — Objet & Délais</h3><p>Exécution des travaux sur le site <strong>{{property.address}}</strong>, du <strong>{{lease.start_date}}</strong> au <strong>{{lease.end_date}}</strong>.</p><h3>Article 3 — Prix</h3><p>Montant forfaitaire : <strong>{{contract.total_amount_xaf}}</strong>. TVA applicable : {{tax.vat_rate}}.</p><h3>Article 4 — Modalités</h3><p>{{contract.special_clauses}}</p>',
            ],

            // EN templates
            [
                'code' => 'lease_furnished_en',
                'type' => 'lease_furnished',
                'name' => 'Furnished Residential Lease',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Between <strong>{{company.name}}</strong> (RCCM: {{company.rccm}}, NIU: {{company.niu}}) and <strong>{{client.full_name}}</strong> (ID: {{client.id_num}}).</p><h3>Article 2 — Property</h3><p>Furnished premises located at <strong>{{property.address}}</strong> (Land title: {{property.title_no}}).</p><h3>Article 3 — Term</h3><p>From <strong>{{lease.start_date}}</strong> to <strong>{{lease.end_date}}</strong>. Notice period: {{lease.notice_days}} days.</p><h3>Article 4 — Rent & Deposit</h3><p>Monthly rent: <strong>{{lease.rent_amount_xaf}}</strong>. Security deposit: <strong>{{lease.deposit_amount}}</strong>. VAT: {{tax.vat_rate}} | Withholding tax: {{tax.withholding}}.</p><h3>Article 5 — Special Clauses</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'lease_unfurnished_en',
                'type' => 'lease_unfurnished',
                'name' => 'Unfurnished Residential Lease',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Between <strong>{{company.name}}</strong> and <strong>{{client.full_name}}</strong> (ID: {{client.id_num}}). Guarantor: <strong>{{guarantor.full_name}}</strong>.</p><h3>Article 2 — Premises</h3><p>Located at <strong>{{property.address}}</strong> (Title: {{property.title_no}}).</p><h3>Article 3 — Term & Rent</h3><p>From <strong>{{lease.start_date}}</strong> to <strong>{{lease.end_date}}</strong>. Rent: <strong>{{lease.rent_amount_xaf}}</strong>. Deposit: <strong>{{lease.deposit_amount}}</strong>.</p><h3>Article 4 — Special Clauses</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'lease_commercial_en',
                'type' => 'lease_commercial',
                'name' => 'Commercial Lease (OHADA / AUDCG)',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Governing Law</h3><p>Governed by the OHADA Uniform Act on General Commercial Law (AUDCG).</p><h3>Article 2 — Parties</h3><p><strong>{{company.name}}</strong> (RCCM: {{company.rccm}}) and <strong>{{client.full_name}}</strong> ({{client.id_num}}).</p><h3>Article 3 — Premises & Rent</h3><p>Located at <strong>{{property.address}}</strong>. Term: {{lease.start_date}} to {{lease.end_date}}. Rent: <strong>{{lease.rent_amount_xaf}}</strong>. Deposit: <strong>{{lease.deposit_amount}}</strong>. VAT: {{tax.vat_rate}} | Withholding: {{tax.withholding}}.</p><h3>Article 4 — Special Clauses</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'lease_seasonal_en',
                'type' => 'lease_seasonal',
                'name' => 'Seasonal Rental Agreement',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Parties</h3><p><strong>{{company.name}}</strong> and <strong>{{client.full_name}}</strong>.</p><h3>Article 2 — Stay</h3><p>Property: <strong>{{property.address}}</strong>. Check-in: {{lease.start_date}} — Check-out: {{lease.end_date}}.</p><h3>Article 3 — Total & Deposit</h3><p>Total amount: <strong>{{contract.total_amount_xaf}}</strong>. Deposit: <strong>{{lease.deposit_amount}}</strong>.</p><h3>Article 4 — Terms</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'management_mandate_en',
                'type' => 'management_mandate',
                'name' => 'Property Management Mandate',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Appointment</h3><p>Owner <strong>{{owner.full_name}}</strong> appoints <strong>{{company.name}}</strong> to manage <strong>{{property.address}}</strong> (Title: {{property.title_no}}).</p><h3>Article 2 — Term & Fee</h3><p>From {{lease.start_date}} to {{lease.end_date}}. Management fee: <strong>{{mandate.commission_rate}}</strong>.</p><h3>Article 3 — Clauses</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'sale_mandate_en',
                'type' => 'sale_mandate',
                'name' => 'Sales Mandate',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Scope</h3><p><strong>{{owner.full_name}}</strong> authorizes <strong>{{company.name}}</strong> to market <strong>{{property.address}}</strong>.</p><h3>Article 2 — Price & Fee</h3><p>Asking price: <strong>{{contract.total_amount_xaf}}</strong>. Commission: <strong>{{mandate.commission_rate}}</strong>.</p><h3>Article 3 — Clauses</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'sale_agreement_en',
                'type' => 'sale_agreement',
                'name' => 'Sale Agreement / Promise of Sale',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Seller <strong>{{owner.full_name}}</strong>, Buyer <strong>{{client.full_name}}</strong> ({{client.id_num}}), assisted by <strong>{{company.name}}</strong>.</p><h3>Article 2 — Property & Price</h3><p><strong>{{property.address}}</strong> (Title: {{property.title_no}}). Price: <strong>{{contract.total_amount_xaf}}</strong>. Deposit: <strong>{{lease.deposit_amount}}</strong>.</p><h3>Article 3 — Conditions</h3><p>{{contract.special_clauses}}</p>',
            ],
            [
                'code' => 'works_contract_en',
                'type' => 'works_contract',
                'name' => 'Works / Service Contract',
                'locale' => 'en',
                'body_html' => '<h3>Article 1 — Parties</h3><p>Client <strong>{{company.name}}</strong> (Project: {{project.reference}}) and Contractor <strong>{{client.full_name}}</strong> ({{client.id_num}}).</p><h3>Article 2 — Scope & Schedule</h3><p>Site: <strong>{{property.address}}</strong>. Period: {{lease.start_date}} to {{lease.end_date}}.</p><h3>Article 3 — Price</h3><p>Contract price: <strong>{{contract.total_amount_xaf}}</strong>. VAT: {{tax.vat_rate}}.</p><h3>Article 4 — Terms</h3><p>{{contract.special_clauses}}</p>',
            ],
        ];

        foreach ($templates as $tpl) {
            ContractTemplate::query()->updateOrCreate(
                ['code' => $tpl['code']],
                [
                    'type' => $tpl['type'],
                    'name' => $tpl['name'],
                    'locale' => $tpl['locale'],
                    'body_html' => $tpl['body_html'],
                    'version' => 1,
                    'is_active' => true,
                ]
            );
        }
    }
}
