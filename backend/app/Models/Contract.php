<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class Contract extends Model
{
    use Archivable;
    use HasFactory;

    public const STATUSES = [
        'draft',
        'in_review',
        'validated',
        'active',
        'expired',
        'terminated',
    ];

    public const STAMPED_STATUSES = ['validated', 'active'];

    protected $fillable = [
        'reference',
        'template_id',
        'locale',
        'type',
        'title',
        'property_id',
        'client_id',
        'owner_id',
        'guarantor_id',
        'project_id',
        'start_date',
        'end_date',
        'notice_period_days',
        'rent_amount_xaf',
        'deposit_amount_xaf',
        'advance_months',
        'commission_rate_bps',
        'total_amount_xaf',
        'status',
        'validated_at',
        'validated_by',
        'custom_body_html',
        'special_clauses',
        'dgi_reference',
        'dgi_registered_at',
        'dgi_amount_xaf',
        'pdf_disk',
        'pdf_path',
        'signed_scan_disk',
        'signed_scan_path',
        'signed_scan_original_name',
        'created_by',
        'updated_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date:Y-m-d',
            'end_date' => 'date:Y-m-d',
            'dgi_registered_at' => 'date:Y-m-d',
            'validated_at' => 'datetime',
            'notice_period_days' => 'integer',
            'rent_amount_xaf' => 'integer',
            'deposit_amount_xaf' => 'integer',
            'advance_months' => 'integer',
            'commission_rate_bps' => 'integer',
            'total_amount_xaf' => 'integer',
            'dgi_amount_xaf' => 'integer',
        ];
    }

    public function isValidatedOrActive(): bool
    {
        return in_array($this->status, self::STAMPED_STATUSES, true);
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(ContractTemplate::class, 'template_id');
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'owner_id');
    }

    public function guarantor(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'guarantor_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }
}
