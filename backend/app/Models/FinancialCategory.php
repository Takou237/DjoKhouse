<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class FinancialCategory extends Model
{
    public const TYPES = ['income', 'expense'];

    protected $fillable = [
        'parent_id',
        'type',
        'code',
        'name_fr',
        'name_en',
        'requires_receipt',
        'is_deposit',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'requires_receipt' => 'boolean',
            'is_deposit' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('name_fr');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class, 'category_id');
    }
}
