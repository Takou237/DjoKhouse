<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class Prospect extends Model
{
    use Archivable, HasFactory;

    public const STATUSES = [
        'new',
        'contacted',
        'qualified',
        'visit_scheduled',
        'negotiation',
        'converted',
        'lost',
    ];

    public const SOURCES = [
        'event',
        'zone',
        'social_media',
        'referral',
        'website',
        'walk_in',
        'other',
    ];

    public const INTEREST_TYPES = [
        'rent',
        'buy',
        'invest',
        'construction',
        'other',
    ];

    protected $fillable = [
        'reference',
        'display_name',
        'is_company',
        'company_name',
        'phone',
        'email',
        'city',
        'district',
        'status',
        'lost_reason',
        'source',
        'interest_type',
        'budget_xaf',
        'assigned_to',
        'commercial_zone_id',
        'event_id',
        'property_id',
        'client_id',
        'contract_id',
        'next_action_at',
        'converted_at',
        'notes',
        'created_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'is_company' => 'boolean',
            'budget_xaf' => 'integer',
            'next_action_at' => 'datetime',
            'converted_at' => 'datetime',
        ];
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(CommercialZone::class, 'commercial_zone_id');
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(CommercialEvent::class, 'event_id');
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class, 'property_id');
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'client_id');
    }

    public function contract(): BelongsTo
    {
        return $this->belongsTo(Contract::class, 'contract_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(ProspectActivity::class)->orderByDesc('occurred_at')->orderByDesc('id');
    }
}
