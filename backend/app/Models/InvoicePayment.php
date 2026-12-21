<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class InvoicePayment extends Model
{
    protected $fillable = [
        'invoice_id',
        'receipt_number',
        'amount_xaf',
        'payment_method',
        'treasury_account_id',
        'transaction_id',
        'is_advance',
        'received_at',
        'validated_at',
        'reference',
        'proof_disk',
        'proof_path',
        'proof_original_name',
        'comment',
        'received_by',
        'cancelled_at',
    ];

    protected function casts(): array
    {
        return [
            'amount_xaf' => 'integer',
            'is_advance' => 'boolean',
            'received_at' => 'date:Y-m-d',
            'validated_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function treasuryAccount(): BelongsTo
    {
        return $this->belongsTo(FinancialAccount::class, 'treasury_account_id');
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }
}
