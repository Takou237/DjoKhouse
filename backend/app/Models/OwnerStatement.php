<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class OwnerStatement extends Model
{
    use Archivable, HasFactory;

    public const STATUSES = ['draft', 'validated', 'paid'];

    protected $fillable = [
        'reference',
        'owner_id',
        'period_start',
        'period_end',
        'period_label',
        'locale',
        'gross_rent_collected_xaf',
        'management_fee_bps',
        'management_fee_xaf',
        'expenses_deducted_xaf',
        'withholdings_xaf',
        'net_payable_xaf',
        'lines',
        'status',
        'pdf_disk',
        'pdf_path',
        'commission_transaction_id',
        'payout_transaction_id',
        'validated_by',
        'validated_at',
        'paid_at',
        'notes',
        'created_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'period_start' => 'date:Y-m-d',
            'period_end' => 'date:Y-m-d',
            'gross_rent_collected_xaf' => 'integer',
            'management_fee_bps' => 'integer',
            'management_fee_xaf' => 'integer',
            'expenses_deducted_xaf' => 'integer',
            'withholdings_xaf' => 'integer',
            'net_payable_xaf' => 'integer',
            'lines' => 'array',
            'validated_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    public function isValidatedOrPaid(): bool
    {
        return in_array($this->status, ['validated', 'paid'], true);
    }

    /**
     * @return BelongsTo<Client, $this>
     */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'owner_id');
    }

    /**
     * @return BelongsTo<Transaction, $this>
     */
    public function commissionTransaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class, 'commission_transaction_id');
    }

    /**
     * @return BelongsTo<Transaction, $this>
     */
    public function payoutTransaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class, 'payout_transaction_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }
}
