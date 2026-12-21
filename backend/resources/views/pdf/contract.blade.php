<!DOCTYPE html>
<html lang="{{ $contract->locale }}">
<head>
    <meta charset="utf-8">
    <title>{{ $contract->reference }} — {{ $contract->title }}</title>
    <style>
        @page { margin: 22mm 16mm 22mm 16mm; }
        body {
            font-family: DejaVu Sans, sans-serif;
            font-size: 10.5pt;
            color: #1f2937;
            line-height: 1.5;
        }
        .watermark {
            position: fixed;
            top: 38%;
            left: 10%;
            width: 80%;
            text-align: center;
            font-size: 64pt;
            font-weight: bold;
            color: rgba(220, 38, 38, 0.14);
            transform: rotate(-32deg);
            z-index: -1;
            letter-spacing: 8px;
        }
        .header {
            border-bottom: 2px solid #007a33;
            padding-bottom: 10px;
            margin-bottom: 18px;
        }
        .header table { width: 100%; border-collapse: collapse; }
        .brand-name { font-size: 15pt; font-weight: bold; color: #007a33; margin: 0; }
        .slogan { font-size: 8.5pt; color: #4b5563; margin: 2px 0 0 0; }
        .doc-meta { text-align: right; font-size: 9pt; color: #374151; }
        .title-box {
            background: #f0fdf4;
            border-left: 4px solid #007a33;
            padding: 10px 14px;
            margin-bottom: 18px;
        }
        .title-box h1 { font-size: 13pt; margin: 0; color: #065f46; }
        .title-box p { font-size: 9pt; margin: 3px 0 0 0; color: #374151; }
        .content h3 { font-size: 11pt; color: #065f46; margin: 14px 0 5px 0; border-bottom: 1px solid #e5e7eb; padding-bottom: 3px; }
        .content p { margin: 4px 0 8px 0; text-align: justify; }
        .signatures { margin-top: 34px; width: 100%; border-collapse: collapse; }
        .signatures td { width: 50%; vertical-align: top; padding: 8px; border: 1px solid #e5e7eb; height: 115px; }
        .stamp-img { max-height: 75px; max-width: 140px; margin-top: 6px; }
        .stamp-badge {
            display: inline-block;
            border: 2px solid #007a33;
            color: #007a33;
            font-weight: bold;
            font-size: 8pt;
            padding: 4px 8px;
            margin-top: 8px;
            text-transform: uppercase;
        }
        .footer {
            position: fixed;
            bottom: -14mm;
            left: 0;
            right: 0;
            border-top: 1px solid #d1d5db;
            padding-top: 5px;
            font-size: 7.5pt;
            color: #6b7280;
            text-align: center;
        }
    </style>
</head>
<body>
    @if (!$isStamped)
        <div class="watermark">{{ $watermarkText }}</div>
    @endif

    <div class="header">
        <table>
            <tr>
                <td style="width:60%; vertical-align:middle;">
                    @if ($logoDataUri)
                        <img src="{{ $logoDataUri }}" alt="{{ $companyName }}" style="max-height:48px; margin-bottom:4px;">
                    @endif
                    <p class="brand-name">{{ $companyName }}</p>
                    <p class="slogan">{{ $companySlogan }}</p>
                </td>
                <td class="doc-meta" style="width:40%; vertical-align:middle;">
                    <strong>{{ $contract->reference }}</strong><br>
                    {{ $contract->locale === 'en' ? 'Status' : 'Statut' }} : {{ strtoupper($contract->status) }}<br>
                    {{ $contract->locale === 'en' ? 'Date' : 'Date' }} : {{ now()->format('d/m/Y') }}
                </td>
            </tr>
        </table>
    </div>

    <div class="title-box">
        <h1>{{ $contract->title }}</h1>
        <p>{{ $contract->locale === 'en' ? 'Contract Reference' : 'Référence du contrat' }} : {{ $contract->reference }}</p>
    </div>

    <div class="content">
        {!! $renderedBody !!}
    </div>

    <table class="signatures">
        <tr>
            <td>
                <strong>{{ $contract->locale === 'en' ? 'For ' . $companyName : 'Pour ' . $companyName }}</strong><br>
                <span style="font-size:8.5pt; color:#6b7280;">{{ $contract->locale === 'en' ? 'Signature & official stamp' : 'Signature & cachet officiel' }}</span><br>
                @if ($isStamped)
                    @if ($stampDataUri)
                        <img src="{{ $stampDataUri }}" alt="Stamp" class="stamp-img">
                    @else
                        <div class="stamp-badge">CACHET OFFICIEL VALIDÉ DG</div>
                    @endif
                @endif
            </td>
            <td>
                <strong>{{ $contract->locale === 'en' ? 'The Client / Party' : 'Le Client / Preneur' }}</strong><br>
                <span style="font-size:8.5pt; color:#6b7280;">{{ $contract->locale === 'en' ? 'Read and approved — signature' : 'Lu et approuvé — signature' }}</span>
            </td>
        </tr>
    </table>

    <div class="footer">
        {{ $companyName }} — RCCM : {{ $companyRccm }} — NIU : {{ $companyNiu }} — {{ $companyAddress }} — Tél : {{ $companyPhone }} — {{ $companyEmail }}
    </div>
</body>
</html>
