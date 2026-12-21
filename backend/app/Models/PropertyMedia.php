<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class PropertyMedia extends Model
{
    public const CATEGORIES = [
        'photo',
        'plan',
        'land_title',
        'certificate',
        'urbanism',
        'diagnostic',
        'other',
    ];

    protected $table = 'property_media';

    protected $fillable = [
        'property_id',
        'category',
        'title',
        'disk',
        'path',
        'original_name',
        'mime_type',
        'size_bytes',
        'is_primary',
        'sort_order',
        'uploaded_by',
    ];

    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
            'sort_order' => 'integer',
            'size_bytes' => 'integer',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
