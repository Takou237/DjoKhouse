<?php

declare(strict_types=1);

return [
    'name' => env('DJOKHOUSE_NAME', 'DjoKhouse SARL'),
    'slogan' => 'Un Camerounais, un terrain',
    'currency' => 'XAF',
    'timezone_storage' => 'UTC',
    'timezone_display' => env('DJOKHOUSE_DISPLAY_TIMEZONE', 'Africa/Douala'),
    'pdf_driver' => env('PDF_DRIVER', 'dompdf'), // dompdf | browsershot
    'supported_locales' => ['fr', 'en'],
    'two_factor_enforced' => (bool) env('TWO_FACTOR_ENFORCED', false),
    'default_double_validation_threshold_xaf' => (int) env('DJK_VALIDATION_THRESHOLD_XAF', 250000),
    'dashboard_cache_ttl_seconds' => (int) env('DASHBOARD_CACHE_TTL_SECONDS', 60),

    /*
     * Préfixes de numérotation séquentielle unique (RG-01).
     */
    'prefixes' => [
        'property' => 'DJK-BIEN',
        'client' => 'DJK-CLI',
        'project' => 'DJK-PRJ',
        'contract' => 'DJK-CTR',
        'receipt_rent' => 'DJK-QUIT',
        'receipt_payment' => 'DJK-REC',
        'invoice' => 'DJK-FAC',
        'transaction' => 'DJK-ECR',
        'owner_statement' => 'DJK-CRG',
        'ticket' => 'DJK-TKT',
        'quote' => 'DJK-DEV',
        'amendment' => 'DJK-AVN',
        'inspection' => 'DJK-EDL',
        'funding_call' => 'DJK-ADF',
        'event' => 'DJK-EVT',
        'prospect' => 'DJK-PRO',
        'report' => 'DJK-RPT',
        'land_dossier' => 'DJK-FON',
    ],
];
