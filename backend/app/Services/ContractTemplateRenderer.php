<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Contract;
use App\Models\Setting;
use App\Models\TaxRate;
use App\Support\MoneyXaf;

final class ContractTemplateRenderer
{
    /**
     * Remplace les variables {{...}} de manière sécurisée (échappement HTML contre XSS).
     */
    public function render(Contract $contract): string
    {
        $contract->loadMissing(['template', 'property', 'client', 'owner', 'guarantor', 'project']);

        $rawHtml = $contract->custom_body_html ?: ($contract->template?->body_html ?? '<p>{{contract.special_clauses}}</p>');
        $vars = $this->buildVariables($contract);

        return (string) preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/',
            function (array $matches) use ($vars): string {
                $key = $matches[1];
                $value = $vars[$key] ?? '—';

                return e($value);
            },
            $rawHtml
        );
    }

    /**
     * @return array<string, string>
     */
    public function buildVariables(Contract $contract): array
    {
        $vatRate = TaxRate::activeOn('vat', $contract->start_date?->toDateString())?->rate_bps ?? 1925;
        $withholdingRate = TaxRate::activeOn('withholding_rent', $contract->start_date?->toDateString())?->rate_bps ?? 1000;

        $propertyAddress = $contract->property
            ? trim(implode(', ', array_filter([
                $contract->property->name,
                $contract->property->district,
                $contract->property->city,
            ])))
            : '—';

        $clientName = $contract->client
            ? ($contract->client->is_company
                ? (string) ($contract->client->company_name ?: $contract->client->reference)
                : trim(($contract->client->first_name ?? '').' '.($contract->client->last_name ?? '')))
            : '—';

        $ownerName = $contract->owner
            ? ($contract->owner->is_company
                ? (string) ($contract->owner->company_name ?: $contract->owner->reference)
                : trim(($contract->owner->first_name ?? '').' '.($contract->owner->last_name ?? '')))
            : '—';

        $guarantorName = $contract->guarantor
            ? ($contract->guarantor->is_company
                ? (string) ($contract->guarantor->company_name ?: $contract->guarantor->reference)
                : trim(($contract->guarantor->first_name ?? '').' '.($contract->guarantor->last_name ?? '')))
            : '—';

        $clientIdNum = $contract->client
            ? (string) ($contract->client->is_company
                ? ($contract->client->rccm ?: $contract->client->niu ?: '—')
                : ($contract->client->id_number ?: '—'))
            : '—';

        return [
            'contract.reference' => $contract->reference,
            'contract.title' => $contract->title,
            'contract.total_amount_xaf' => MoneyXaf::format($contract->total_amount_xaf),
            'contract.special_clauses' => $contract->special_clauses ?: ($contract->locale === 'en' ? 'None.' : 'Néant.'),
            'company.name' => (string) (Setting::getValue('company.name') ?? config('djokhouse.name', 'DjoKhouse SARL')),
            'company.rccm' => (string) (Setting::getValue('company.rccm') ?? '—'),
            'company.niu' => (string) (Setting::getValue('company.niu') ?? '—'),
            'company.address' => (string) (Setting::getValue('company.address') ?? 'Douala, Cameroun'),
            'client.full_name' => $clientName,
            'client.id_num' => $clientIdNum,
            'owner.full_name' => $ownerName,
            'guarantor.full_name' => $guarantorName,
            'property.address' => $propertyAddress ?: '—',
            'property.title_no' => (string) ($contract->property?->land_title_number ?? '—'),
            'project.reference' => (string) ($contract->project?->reference ?? '—'),
            'lease.rent_amount_xaf' => MoneyXaf::format($contract->rent_amount_xaf),
            'lease.deposit_amount' => MoneyXaf::format($contract->deposit_amount_xaf),
            'lease.advance_months' => (string) ($contract->advance_months ?? 0),
            'lease.start_date' => $contract->start_date?->format('d/m/Y') ?? '—',
            'lease.end_date' => $contract->end_date?->format('d/m/Y') ?? '—',
            'lease.notice_days' => (string) $contract->notice_period_days,
            'mandate.commission_rate' => $contract->commission_rate_bps !== null
                ? number_format($contract->commission_rate_bps / 100, 2, ',', ' ').' %'
                : '—',
            'tax.vat_rate' => number_format($vatRate / 100, 2, ',', ' ').' %',
            'tax.withholding' => number_format($withholdingRate / 100, 2, ',', ' ').' %',
        ];
    }
}
