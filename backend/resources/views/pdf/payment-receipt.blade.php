<!DOCTYPE html>
<html lang="{{ $locale }}">
<head>
    <meta charset="utf-8">
    <style>
        @page { margin: 22px 26px; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; }
        .header { border-bottom: 2px solid #007a33; padding-bottom: 10px; margin-bottom: 14px; }
        .title { font-size: 18px; font-weight: bold; color: #007a33; }
        .amount-box { background: #ecfdf5; border: 1px solid #007a33; border-radius: 6px; padding: 12px; text-align: center; margin: 14px 0; }
        .amount-box .value { font-size: 20px; font-weight: bold; color: #065f46; }
        table.info { width: 100%; border-collapse: collapse; }
        table.info td { padding: 6px 8px; border-bottom: 1px solid #e5e7eb; }
        .muted { color: #6b7280; font-size: 10px; }
    </style>
</head>
<body>
@php
    $isFr = $locale !== 'en';
    $fmt = fn ($v) => number_format((int) $v, 0, ',', ' ') . ' FCFA';
    $clientName = $invoice->client_name ?: ($invoice->client ? ($invoice->client->is_company ? $invoice->client->company_name : trim(($invoice->client->first_name ?? '').' '.($invoice->client->last_name ?? ''))) : 'Client');
@endphp

<div class="header">
    <table style="width: 100%;">
        <tr>
            <td>
                <div class="title">{{ $company['name'] }}</div>
                <div class="muted">{{ $company['address'] }} | {{ $company['phone'] }}</div>
            </td>
            <td style="text-align: right;">
                <div style="font-size: 15px; font-weight: bold;">{{ $isFr ? 'REÇU DE PAIEMENT' : 'PAYMENT RECEIPT' }}</div>
                <div style="color: #007a33; font-weight: bold;">{{ $payment->receipt_number }}</div>
            </td>
        </tr>
    </table>
</div>

<div class="amount-box">
    <div class="muted">{{ $isFr ? 'Montant encaissé' : 'Amount received' }}</div>
    <div class="value">{{ $fmt($payment->amount_xaf) }}</div>
</div>

<table class="info">
    <tr>
        <td style="width: 35%;" class="muted">{{ $isFr ? 'Reçu de' : 'Received from' }}</td>
        <td><strong>{{ $clientName }}</strong></td>
    </tr>
    <tr>
        <td class="muted">{{ $isFr ? 'Facture associée' : 'Invoice' }}</td>
        <td>{{ $invoice->reference }} — {{ $invoice->title }}</td>
    </tr>
    <tr>
        <td class="muted">{{ $isFr ? 'Date de réception' : 'Received date' }}</td>
        <td>{{ optional($payment->received_at)->format('d/m/Y') }}</td>
    </tr>
    <tr>
        <td class="muted">{{ $isFr ? 'Mode de paiement' : 'Payment method' }}</td>
        <td>{{ strtoupper(str_replace('_', ' ', $payment->payment_method)) }} @if($payment->reference) ({{ $payment->reference }}) @endif</td>
    </tr>
    <tr>
        <td class="muted">{{ $isFr ? 'Reste dû après paiement' : 'Remaining balance' }}</td>
        <td><strong>{{ $fmt($invoice->balanceDueXaf()) }}</strong></td>
    </tr>
    @if($payment->receiver)
        <tr>
            <td class="muted">{{ $isFr ? 'Encaissé par' : 'Received by' }}</td>
            <td>{{ $payment->receiver->name }}</td>
        </tr>
    @endif
</table>

<table style="width: 100%; margin-top: 22px;">
    <tr>
        <td class="muted" style="width: 60%;">{{ $company['rccm'] }} — {{ $company['niu'] }}</td>
        <td style="text-align: right; width: 40%;">
            @if(!empty($company['stamp_data_uri']))
                <img src="{{ $company['stamp_data_uri'] }}" alt="Cachet" style="max-height: 70px;">
            @endif
        </td>
    </tr>
</table>
</body>
</html>
