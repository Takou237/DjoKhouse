<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class CommercialEvent extends Model
{
    use Archivable;
    use HasFactory;

    public const TYPES = [
        'trade_show',
        'open_house',
        'field_trip',
        'webinar',
        'group_visit',
        'other',
    ];

    public const STATUSES = [
        'upcoming',
        'in_progress',
        'completed',
        'cancelled',
    ];

    protected $table = 'events';

    protected $fillable = [
        'reference',
        'title',
        'type',
        'status',
        'description',
        'starts_at',
        'ends_at',
        'venue',
        'address',
        'city',
        'latitude',
        'longitude',
        'zone_id',
        'budget_planned_xaf',
        'budget_actual_xaf',
        'prospect_target',
        'prospects_collected',
        'summary',
        'created_by',
        'updated_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'latitude' => 'float',
            'longitude' => 'float',
            'budget_planned_xaf' => 'integer',
            'budget_actual_xaf' => 'integer',
            'prospect_target' => 'integer',
            'prospects_collected' => 'integer',
        ];
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(CommercialZone::class, 'zone_id');
    }

    public function teamMembers(): HasMany
    {
        return $this->hasMany(EventTeamMember::class, 'event_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
