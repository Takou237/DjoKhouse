<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class ContractTemplate extends Model
{
    public const TYPES = [
        'lease_furnished',
        'lease_unfurnished',
        'lease_commercial',
        'lease_seasonal',
        'management_mandate',
        'sale_mandate',
        'sale_agreement',
        'works_contract',
    ];

    protected $fillable = [
        'code',
        'type',
        'name',
        'locale',
        'body_html',
        'version',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function contracts(): HasMany
    {
        return $this->hasMany(Contract::class, 'template_id');
    }
}
