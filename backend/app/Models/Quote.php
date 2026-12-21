<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class Quote extends Model
{
    use Archivable;
    use HasFactory;

    public const STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'converted', 'expired'];

    protected $fillable = [
        'reference',
        'locale',
        'title',
        'client_id',
        'client_name',
        'client_phone',
        'client_email',
        'property_id',
        'project_id',
        'commercial_id',
        'issue_date',
        'valid_until',
        'subtotal_xaf',
        'discount_xaf',
        'apply_vat',
        'vat_rate_bps',
        'vat_amount_xaf',
        'apply_withholding',
        'withholding_rate_bps',
        'withholding_amount_xaf',
        'total_ttc_xaf',
        'net_payable_xaf',
        'status',
        'notes',
        'terms',
        'converted_invoice_id',
        'created_by',
        'updated_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'valid_until' => 'date:Y-m-d',
            'subtotal_xaf' => 'integer',
            'discount_xaf' => 'integer',
            'apply_vat' => 'boolean',
            'vat_rate_bps' => 'integer',
            'vat_amount_xaf' => 'integer',
            'apply_withholding' => 'boolean',
            'withholding_rate_bps' => 'integer',
            'withholding_amount_xaf' => 'integer',
            'total_ttc_xaf' => 'integer',
            'net_payable_xaf' => 'integer',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(QuoteItem::class)->orderBy('sort_order')->orderBy('id');
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function commercial(): BelongsTo
    {
        return $this->belongsTo(User::class, 'commercial_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function convertedInvoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class, 'converted_invoice_id');
    }
}
