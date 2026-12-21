<!DOCTYPE html>
<html lang="{{ $locale }}">
<head>
    <meta charset="utf-8">
    <style>
        @page { margin: 26px 30px; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; }
        .watermark {
            position: fixed;
            top: 40%;
            left: 10%;
            width: 80%;
            text-align: center;
            font-size: 46px;
            font-weight: bold;
            color: rgba(220, 38, 38, 0.12);
            transform: rotate(-28deg);
            z-index: -1;
        }
        .header-table { width: 100%; border-bottom: 2px solid #007a33; padding-bottom: 12px; margin-bottom: 16px; }
        .company-name { font-size: 18px; font-weight: bold; color: #007a33; }
        .muted { color: #6b7280; font-size: 10px; }
        .doc-title { font-size: 20px; font-weight: bold; color: #111827; text-align: right; }
        .doc-ref { font-size: 12px; color: #007a33; font-weight: bold; text-align: right; }
        .box { border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px 12px; background: #f9fafb; }
        table.items { width: 100%; border-collapse: collapse; margin-top: 16px; }
        table.items th { background: #007a33; color: #fff; padding: 8px; text-align: left; font-size: 10px; text-transform: uppercase; }
        table.items td { padding: 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
        .text-right { text-align: right; }
        .totals { width: 45%; margin-left: auto; margin-top: 14px; border-collapse: collapse; }
        .totals td { padding: 5px 8px; border-bottom: 1px solid #e5e7eb; }
        .totals .grand td { background: #ecfdf5; font-weight: bold; font-size: 13px; color: #065f46; border-top: 2px solid #007a33; }
        .footer { margin-top: 26px; border-top: 1px solid #e5e7eb; padding-top: 10px; font-size: 9.5px; color: #6b7280; }
        .stamp-box { text-align: right; margin-top: 20px; }
        .stamp-box img { max-height: 95px; }
    </style>
</head>
<body>
@if($watermark)
    <div class="watermark">{{ $watermark }}</div>
@endif

@php
    $isFr = $locale !== 'en';
    $fmt = fn ($v) => number_format((int) $v, 0, ',', ' ') . ' FCFA';
    $clientName = $doc->client_name ?: ($doc->client ? ($doc->client->is_company ? $doc->client->company_name : trim(($doc->client->first_name ?? '').' '.($doc->client->last_name ?? ''))) : ($isFr ? 'Client non renseigné' : 'Client'));
@endphp

<table class="header-table">
    <tr>
        <td style="width: 55%; vertical-align: top;">
            @if(!empty($company['logo_data_uri']))
                <img src="{{ $company['logo_data_uri'] }}" alt="Logo" style="max-height: 52px; margin-bottom: 4px;">
            @else
                <div class="company-name">{{ $company['name'] }}</div>
            @endif
            @if($company['slogan'])
                <div class="muted">{{ $company['slogan'] }}</div>
            @endif
            <div class="muted" style="margin-top: 4px;">
                {{ $company['address'] }}<br>
                @if($company['rccm']) RCCM : {{ $company['rccm'] }} &nbsp;|&nbsp; @endif
                @if($company['niu']) NIU : {{ $company['niu'] }} @endif<br>
                @if($company['phone']) Tél : {{ $company['phone'] }} &nbsp;|&nbsp; @endif
                {{ $company['email'] }}
            </div>
        </td>
        <td style="width: 45%; vertical-align: top;">
            <div class="doc-title">
                @if($docType === 'quote')
                    {{ $isFr ? 'DEVIS' : 'QUOTE' }}
                @else
                    {{ $isFr ? 'FACTURE' : 'INVOICE' }}
                @endif
            </div>
            <div class="doc-ref">{{ $doc->reference }}</div>
            <div class="muted" style="text-align: right; margin-top: 6px;">
                {{ $isFr ? 'Date :' : 'Date:' }} {{ optional($docType === 'quote' ? $doc->issue_date : $doc->invoice_date)->format('d/m/Y') }}<br>
                @if($docType === 'quote' && $doc->valid_until)
                    {{ $isFr ? 'Valable jusqu\'au :' : 'Valid until:' }} {{ $doc->valid_until->format('d/m/Y') }}<br>
                @elseif($docType === 'invoice' && $doc->due_date)
                    {{ $isFr ? 'Échéance :' : 'Due date:' }} {{ $doc->due_date->format('d/m/Y') }}<br>
                @endif
                {{ $isFr ? 'Devise : XAF (FCFA)' : 'Currency: XAF (FCFA)' }}
            </div>
        </td>
    </tr>
</table>

<table style="width: 100%; border-collapse: separate; border-spacing: 8px 0; margin: 0 -8px;">
    <tr>
        <td class="box" style="width: 55%; vertical-align: top;">
            <div class="muted" style="text-transform: uppercase; font-weight: bold;">{{ $isFr ? 'Destinataire' : 'Bill To' }}</div>
            <div style="font-size: 13px; font-weight: bold; margin-top: 3px;">{{ $clientName }}</div>
            @if($doc->client_phone || $doc->client?->phone)
                <div class="muted">Tél : {{ $doc->client_phone ?: $doc->client?->phone }}</div>
            @endif
            @if($doc->client_email || $doc->client?->email)
                <div class="muted">Email : {{ $doc->client_email ?: $doc->client?->email }}</div>
            @endif
            @if($doc->client?->rccm)
                <div class="muted">RCCM : {{ $doc->client->rccm }} | NIU : {{ $doc->client->niu }}</div>
            @endif
        </td>
        <td class="box" style="width: 45%; vertical-align: top;">
            <div class="muted" style="text-transform: uppercase; font-weight: bold;">{{ $isFr ? 'Objet' : 'Subject' }}</div>
            <div style="font-weight: bold; margin-top: 3px;">{{ $doc->title }}</div>
            @if($doc->property)
                <div class="muted" style="margin-top: 4px;">{{ $isFr ? 'Bien :' : 'Property:' }} {{ $doc->property->reference }} — {{ $doc->property->name }}</div>
            @endif
            @if($doc->commercial)
                <div class="muted">{{ $isFr ? 'Commercial :' : 'Sales rep:' }} {{ $doc->commercial->name }}</div>
            @endif
        </td>
    </tr>
</table>

<table class="items">
    <thead>
        <tr>
            <th style="width: 48%;">{{ $isFr ? 'Désignation' : 'Description' }}</th>
            <th class="text-right" style="width: 12%;">{{ $isFr ? 'Qté' : 'Qty' }}</th>
            <th class="text-right" style="width: 20%;">{{ $isFr ? 'Prix unitaire' : 'Unit price' }}</th>
            <th class="text-right" style="width: 20%;">{{ $isFr ? 'Total HT' : 'Line total' }}</th>
        </tr>
    </thead>
    <tbody>
        @foreach($doc->items as $item)
            <tr>
                <td>
                    <strong>{{ $item->label }}</strong>
                    @if($item->description)
                        <div class="muted">{{ $item->description }}</div>
                    @endif
                    @if($item->period_start || $item->period_end)
                        <div class="muted">{{ $isFr ? 'Période :' : 'Period:' }} {{ optional($item->period_start)->format('d/m/Y') }} - {{ optional($item->period_end)->format('d/m/Y') }}</div>
                    @endif
                </td>
                <td class="text-right">{{ $item->quantity }}</td>
                <td class="text-right">{{ $fmt($item->unit_price_xaf) }}</td>
                <td class="text-right"><strong>{{ $fmt($item->line_total_xaf) }}</strong></td>
            </tr>
        @endforeach
    </tbody>
</table>

<table class="totals">
    <tr>
        <td>{{ $isFr ? 'Sous-total HT' : 'Subtotal (excl. tax)' }}</td>
        <td class="text-right">{{ $fmt($doc->subtotal_xaf) }}</td>
    </tr>
    @if($doc->discount_xaf > 0)
        <tr>
            <td>{{ $isFr ? 'Remise' : 'Discount' }}</td>
            <td class="text-right">- {{ $fmt($doc->discount_xaf) }}</td>
        </tr>
    @endif
    @if($doc->vat_amount_xaf > 0)
        <tr>
            <td>{{ $isFr ? 'TVA' : 'VAT' }} ({{ number_format($doc->vat_rate_bps / 100, 2, ',', ' ') }} %)</td>
            <td class="text-right">+ {{ $fmt($doc->vat_amount_xaf) }}</td>
        </tr>
    @endif
    <tr>
        <td><strong>{{ $isFr ? 'Total TTC' : 'Total incl. VAT' }}</strong></td>
        <td class="text-right"><strong>{{ $fmt($doc->total_ttc_xaf) }}</strong></td>
    </tr>
    @if($doc->withholding_amount_xaf > 0)
        <tr>
            <td>{{ $isFr ? 'Précompte' : 'Withholding' }} ({{ number_format($doc->withholding_rate_bps / 100, 2, ',', ' ') }} %)</td>
            <td class="text-right">- {{ $fmt($doc->withholding_amount_xaf) }}</td>
        </tr>
    @endif
    <tr class="grand">
        <td>{{ $isFr ? 'Net à payer' : 'Net payable' }}</td>
        <td class="text-right">{{ $fmt($doc->net_payable_xaf) }}</td>
    </tr>
    @if($docType === 'invoice')
        <tr>
            <td>{{ $isFr ? 'Déjà réglé' : 'Amount paid' }}</td>
            <td class="text-right">{{ $fmt($doc->amount_paid_xaf) }}</td>
        </tr>
        <tr>
            <td><strong>{{ $isFr ? 'Reste dû' : 'Balance due' }}</strong></td>
            <td class="text-right"><strong>{{ $fmt($doc->balanceDueXaf()) }}</strong></td>
        </tr>
    @endif
</table>

@if($doc->notes || $doc->terms)
    <div class="box" style="margin-top: 16px;">
        @if($doc->notes)
            <div><strong>{{ $isFr ? 'Notes :' : 'Notes:' }}</strong> {{ $doc->notes }}</div>
        @endif
        @if($doc->terms)
            <div style="margin-top: 4px;"><strong>{{ $isFr ? 'Conditions :' : 'Terms:' }}</strong> {{ $doc->terms }}</div>
        @endif
    </div>
@endif

<table style="width: 100%; margin-top: 18px;">
    <tr>
        <td style="width: 60%; vertical-align: bottom;" class="muted">
            <strong>{{ $isFr ? 'Moyens de paiement :' : 'Payment accounts:' }}</strong><br>
            @if($company['bank_name'] || $company['bank_account'])
                {{ $isFr ? 'Banque' : 'Bank' }} : {{ $company['bank_name'] }} {{ $company['bank_account'] }}<br>
            @endif
            @if($company['mtn_momo'])
                MTN MoMo : {{ $company['mtn_momo'] }}<br>
            @endif
            @if($company['orange_money'])
                Orange Money : {{ $company['orange_money'] }}<br>
            @endif
        </td>
        <td style="width: 40%; vertical-align: bottom;" class="stamp-box">
            <div class="muted" style="margin-bottom: 4px;">{{ $isFr ? 'La Direction / Cachet officiel' : 'Management / Official Stamp' }}</div>
            @if($isOfficial && !empty($company['stamp_data_uri']))
                <img src="{{ $company['stamp_data_uri'] }}" alt="Cachet">
            @else
                <div class="muted" style="font-style: italic; padding: 18px 0;">
                    {{ $isFr ? '(Document non validé — sans cachet)' : '(Unvalidated — no stamp)' }}
                </div>
            @endif
        </td>
    </tr>
</table>

<div class="footer">
    {{ $company['name'] }} — {{ $company['rccm'] }} — {{ $company['niu'] }} — {{ $company['address'] }}
</div>
</body>
</html>
