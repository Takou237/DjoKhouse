<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class Transaction extends Model
{
    use Archivable;
    use HasFactory;

    public const TYPES = ['income', 'expense', 'transfer_out', 'transfer_in'];

    public const SCOPES = ['own', 'mandant'];

    public const PAYMENT_METHODS = [
        'cash',
        'bank_transfer',
        'check',
        'mtn_momo',
        'orange_money',
        'card',
        'other',
    ];

    public const STATUSES = ['pending', 'validated', 'rejected'];

    protected $fillable = [
        'reference',
        'type',
        'transfer_group_id',
        'account_id',
        'category_id',
        'scope',
        'owner_id',
        'project_id',
        'property_id',
        'client_id',
        'contract_id',
        'payment_method',
        'payment_reference',
        'amount_xaf',
        'transaction_date',
        'label',
        'notes',
        'receipt_disk',
        'receipt_path',
        'receipt_original_name',
        'status',
        'validated_by',
        'validated_at',
        'created_by',
        'updated_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'amount_xaf' => 'integer',
            'transaction_date' => 'date:Y-m-d',
            'validated_at' => 'datetime',
        ];
    }

    public function isTransfer(): bool
    {
        return in_array($this->type, ['transfer_out', 'transfer_in'], true);
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(FinancialAccount::class, 'account_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(FinancialCategory::class, 'category_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function contract(): BelongsTo
    {
        return $this->belongsTo(Contract::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }
}
