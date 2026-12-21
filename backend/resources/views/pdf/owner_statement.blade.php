<!DOCTYPE html>
<html lang="{{ $statement->locale }}">
<head>
    <meta charset="utf-8">
    <title>{{ $statement->reference }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; margin: 0; padding: 24px; }
        .header { display: table; width: 100%; border-bottom: 2px solid #1d4ed8; padding-bottom: 12px; margin-bottom: 18px; }
        .header-left, .header-right { display: table-cell; vertical-align: middle; }
        .header-right { text-align: right; }
        .logo { max-height: 48px; margin-bottom: 6px; }
        .title { font-size: 18px; font-weight: bold; color: #111827; margin: 0; }
        .subtitle { font-size: 11px; color: #6b7280; margin-top: 2px; }
        .meta { display: table; width: 100%; margin-bottom: 16px; background: #f9fafb; border: 1px solid #e5e7eb; padding: 10px; }
        .meta-col { display: table-cell; width: 50%; vertical-align: top; }
        table.items { width: 100%; border-collapse: collapse; margin-top: 12px; margin-bottom: 16px; }
        table.items th { background: #1d4ed8; color: #fff; text-align: left; padding: 7px 8px; font-size: 10px; text-transform: uppercase; }
        table.items td { border-bottom: 1px solid #e5e7eb; padding: 7px 8px; font-size: 10.5px; }
        .num { text-align: right; font-family: DejaVu Sans Mono, monospace; }
        .totals { width: 320px; margin-left: auto; border: 1px solid #e5e7eb; }
        .totals td { padding: 6px 10px; border-bottom: 1px solid #e5e7eb; }
        .totals tr.net td { background: #eff6ff; font-weight: bold; font-size: 12px; color: #1e3a8a; border-bottom: none; }
        .watermark { position: fixed; top: 38%; left: 18%; font-size: 64px; font-weight: bold; color: rgba(220, 38, 38, 0.12); transform: rotate(-30deg); z-index: -1; }
        .stamp { margin-top: 20px; text-align: right; }
        .stamp img { max-height: 75px; }
        .footer { position: fixed; bottom: 12px; left: 24px; right: 24px; border-top: 1px solid #e5e7eb; padding-top: 6px; font-size: 9px; color: #6b7280; text-align: center; }
    </style>
</head>
<body>
    @if (! $isStamped)
        <div class="watermark">{{ $statement->locale === 'en' ? 'DRAFT' : 'BROUILLON' }}</div>
    @endif

    <div class="header">
        <div class="header-left">
            @if ($logoDataUri)
                <img src="{{ $logoDataUri }}" class="logo" alt="Logo"><br>
            @endif
            <strong>{{ $companyName }}</strong><br>
            <span style="color:#6b7280;font-size:10px;">{{ $companySlogan }}</span>
        </div>
        <div class="header-right">
            <p class="title">
                {{ $statement->locale === 'en' ? 'OWNER MANAGEMENT STATEMENT' : 'COMPTE RENDU DE GÉRANCE (CRG)' }}
            </p>
            <p class="subtitle">{{ $statement->reference }} • {{ $statement->period_label }}</p>
        </div>
    </div>

    <div class="meta">
        <div class="meta-col">
            <strong>{{ $statement->locale === 'en' ? 'Owner / Landlord' : 'Propriétaire / Mandant' }} :</strong><br>
            {{ $statement->owner?->display_name ?? '—' }}<br>
            @if ($statement->owner?->phone)
                {{ $statement->owner->phone }}<br>
            @endif
            @if ($statement->owner?->email)
                {{ $statement->owner->email }}
            @endif
        </div>
        <div class="meta-col" style="text-align:right;">
            <strong>{{ $statement->locale === 'en' ? 'Period' : 'Période' }} :</strong>
            {{ $statement->period_start->format('d/m/Y') }} — {{ $statement->period_end->format('d/m/Y') }}<br>
            <strong>{{ $statement->locale === 'en' ? 'Status' : 'Statut' }} :</strong>
            {{ strtoupper($statement->status) }}<br>
            <strong>{{ $statement->locale === 'en' ? 'Management Fee' : 'Honoraires' }} :</strong>
            {{ number_format($statement->management_fee_bps / 100, 2, ',', ' ') }} %
        </div>
    </div>

    <table class="items">
        <thead>
            <tr>
                <th>{{ $statement->locale === 'en' ? 'Date' : 'Date' }}</th>
                <th>{{ $statement->locale === 'en' ? 'Reference' : 'Référence' }}</th>
                <th>{{ $statement->locale === 'en' ? 'Description' : 'Libellé' }}</th>
                <th>{{ $statement->locale === 'en' ? 'Type' : 'Type' }}</th>
                <th class="num">{{ $statement->locale === 'en' ? 'Amount (XAF)' : 'Montant (FCFA)' }}</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($statement->lines ?? [] as $line)
                <tr>
                    <td>{{ $line['date'] ?? '—' }}</td>
                    <td>{{ $line['reference'] ?? '—' }}</td>
                    <td>{{ $line['label'] ?? '—' }}</td>
                    <td>{{ ($line['type'] ?? '') === 'income' ? ($statement->locale === 'en' ? 'Rent / Income' : 'Loyer / Entrée') : ($statement->locale === 'en' ? 'Expense' : 'Dépense') }}</td>
                    <td class="num">
                        {{ ($line['type'] ?? '') === 'expense' ? '-' : '' }}{{ number_format((int) ($line['amount_xaf'] ?? 0), 0, ',', ' ') }}
                    </td>
                </tr>
            @empty
                <tr>
                    <td colspan="5" style="text-align:center;color:#9ca3af;padding:14px;">
                        {{ $statement->locale === 'en' ? 'No transactions recorded for this period.' : 'Aucune écriture enregistrée sur la période.' }}
                    </td>
                </tr>
            @endforelse
        </tbody>
    </table>

    <table class="totals">
        <tr>
            <td>{{ $statement->locale === 'en' ? 'Gross rent collected' : 'Loyers encaissés' }}</td>
            <td class="num">{{ number_format($statement->gross_rent_collected_xaf, 0, ',', ' ') }} FCFA</td>
        </tr>
        <tr>
            <td>{{ $statement->locale === 'en' ? 'Management fees' : 'Honoraires de gestion' }}</td>
            <td class="num">-{{ number_format($statement->management_fee_xaf, 0, ',', ' ') }} FCFA</td>
        </tr>
        <tr>
            <td>{{ $statement->locale === 'en' ? 'Deducted expenses' : 'Dépenses imputées' }}</td>
            <td class="num">-{{ number_format($statement->expenses_deducted_xaf, 0, ',', ' ') }} FCFA</td>
        </tr>
        <tr>
            <td>{{ $statement->locale === 'en' ? 'Withholdings' : 'Retenues' }}</td>
            <td class="num">-{{ number_format($statement->withholdings_xaf, 0, ',', ' ') }} FCFA</td>
        </tr>
        <tr class="net">
            <td>{{ $statement->locale === 'en' ? 'Net payable to owner' : 'Net à reverser' }}</td>
            <td class="num">{{ number_format($statement->net_payable_xaf, 0, ',', ' ') }} FCFA</td>
        </tr>
    </table>

    @if ($statement->notes)
        <p style="margin-top:16px;"><strong>{{ $statement->locale === 'en' ? 'Notes' : 'Observations' }} :</strong> {{ $statement->notes }}</p>
    @endif

    @if ($isStamped && $stampDataUri)
        <div class="stamp">
            <img src="{{ $stampDataUri }}" alt="Cachet officiel">
        </div>
    @endif

    <div class="footer">
        {{ $companyName }} • {{ $companyAddress }} • RCCM : {{ $companyRccm }} • NIU : {{ $companyNiu }} • Tél : {{ $companyPhone }} • {{ $companyEmail }}
    </div>
</body>
</html>
