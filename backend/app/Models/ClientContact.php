<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class ClientContact extends Model
{
    protected $fillable = [
        'client_id',
        'full_name',
        'job_title',
        'phone',
        'secondary_phone',
        'email',
        'bank_name',
        'bank_account',
        'mobile_money_operator',
        'mobile_money_number',
        'is_primary',
    ];

    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }
}
