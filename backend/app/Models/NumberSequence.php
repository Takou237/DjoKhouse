<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

final class NumberSequence extends Model
{
    protected $fillable = [
        'prefix',
        'year',
        'last_value',
    ];

    protected function casts(): array
    {
        return [
            'year' => 'integer',
            'last_value' => 'integer',
        ];
    }
}
