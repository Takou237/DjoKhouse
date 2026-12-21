<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

final class ServiceLocation extends Model
{
    use HasFactory;

    public const TYPES = [
        'headquarters',
        'agency',
        'sales_office',
        'warehouse',
        'partner_office',
    ];

    protected $fillable = [
        'name',
        'type',
        'city',
        'district',
        'address',
        'phone',
        'email',
        'latitude',
        'longitude',
        'description',
        'is_active',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'is_active' => 'boolean',
        ];
    }
}
