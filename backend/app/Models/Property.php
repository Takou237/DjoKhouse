<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class Property extends Model
{
    use Archivable, HasFactory;

    public const OWNERSHIP_TYPES = ['own', 'mandate'];

    public const PROPERTY_TYPES = [
        'land',
        'house',
        'building',
        'apartment',
        'commercial',
        'warehouse',
        'parking',
    ];

    public const STATUSES = [
        'available',
        'reserved',
        'rented',
        'for_sale',
        'sold',
        'under_construction',
        'maintenance',
        'archived',
    ];

    protected $fillable = [
        'reference',
        'parent_id',
        'name',
        'ownership_type',
        'owner_id',
        'owner_name',
        'property_type',
        'status',
        'city',
        'neighborhood',
        'landmark',
        'address',
        'latitude',
        'longitude',
        'area_sqm',
        'rooms',
        'bedrooms',
        'bathrooms',
        'floor',
        'amenities',
        'reference_rent_xaf',
        'reference_sale_price_xaf',
        'monthly_charges_xaf',
        'deposit_amount_xaf',
        'advance_months',
        'land_title_number',
        'description',
        'created_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'amenities' => 'array',
            'latitude' => 'float',
            'longitude' => 'float',
            'area_sqm' => 'float',
            'rooms' => 'integer',
            'bedrooms' => 'integer',
            'bathrooms' => 'integer',
            'reference_rent_xaf' => 'integer',
            'reference_sale_price_xaf' => 'integer',
            'monthly_charges_xaf' => 'integer',
            'deposit_amount_xaf' => 'integer',
            'advance_months' => 'integer',
        ];
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('name');
    }

    public function allChildren(): HasMany
    {
        return $this->children()->with(['allChildren', 'media']);
    }

    public function media(): HasMany
    {
        return $this->hasMany(PropertyMedia::class)->orderBy('sort_order')->orderBy('id');
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(PropertyStatusHistory::class)->orderByDesc('created_at')->orderByDesc('id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
