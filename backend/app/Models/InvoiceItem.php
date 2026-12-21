<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class InvoiceItem extends Model
{
    protected $fillable = [
        'invoice_id',
        'property_id',
        'label',
        'description',
        'period_start',
        'period_end',
        'unit_price_xaf',
        'quantity',
        'line_total_xaf',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'period_start' => 'date:Y-m-d',
            'period_end' => 'date:Y-m-d',
            'unit_price_xaf' => 'integer',
            'quantity' => 'integer',
            'line_total_xaf' => 'integer',
            'sort_order' => 'integer',
        ];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }
}
