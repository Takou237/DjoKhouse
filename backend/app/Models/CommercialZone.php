<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class CommercialZone extends Model
{
    use Archivable;
    use HasFactory;

    protected $fillable = [
        'name',
        'city',
        'districts',
        'latitude',
        'longitude',
        'description',
        'is_active',
        'created_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(CommercialZoneAssignment::class, 'zone_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(CommercialEvent::class, 'zone_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
