<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class Invoice extends Model
{
    use Archivable;
    use HasFactory;

    public const STATUSES = ['unpaid', 'partial', 'paid', 'cancelled'];

    public const VALIDATION_STATUSES = ['pending', 'validated', 'rejected'];

    public const SOURCES = ['in_person', 'commercial_online', 'client_self'];

    protected $fillable = [
        'reference',
        'quote_id',
        'locale',
        'title',
        'source',
        'client_id',
        'client_name',
        'client_phone',
        'client_email',
        'property_id',
        'project_id',
        'contract_id',
        'commercial_id',
        'invoice_date',
        'due_date',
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
        'amount_paid_xaf',
        'declared_advance_xaf',
        'commission_amount_xaf',
        'payment_type',
        'payer_phone',
        'status',
        'validation_status',
        'validated_by',
        'validated_at',
        'rejection_reason',
        'cancelled_at',
        'cancel_reason',
        'notes',
        'terms',
        'created_by',
        'updated_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'invoice_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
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
            'amount_paid_xaf' => 'integer',
            'declared_advance_xaf' => 'integer',
            'commission_amount_xaf' => 'integer',
            'validated_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class)->orderBy('sort_order')->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(InvoicePayment::class)->orderByDesc('received_at')->orderByDesc('id');
    }

    public function quote(): BelongsTo
    {
        return $this->belongsTo(Quote::class);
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

    public function contract(): BelongsTo
    {
        return $this->belongsTo(Contract::class);
    }

    public function commercial(): BelongsTo
    {
        return $this->belongsTo(User::class, 'commercial_id');
    }

    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function balanceDueXaf(): int
    {
        if ($this->status === 'cancelled') {
            return 0;
        }

        return max(0, (int) $this->net_payable_xaf - (int) $this->amount_paid_xaf);
    }

    public function recalculatePaymentStatus(): void
    {
        if ($this->status === 'cancelled') {
            return;
        }

        $paid = (int) $this->payments()->whereNull('cancelled_at')->sum('amount_xaf');
        $this->amount_paid_xaf = $paid;

        if ($paid <= 0) {
            $this->status = 'unpaid';
        } elseif ($paid >= (int) $this->net_payable_xaf && (int) $this->net_payable_xaf > 0) {
            $this->status = 'paid';
        } else {
            $this->status = 'partial';
        }

        $this->save();
    }
}
