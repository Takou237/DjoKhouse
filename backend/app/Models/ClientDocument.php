<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class ClientDocument extends Model
{
    public const DOC_TYPES = [
        'cni',
        'passport',
        'residence_proof',
        'payslip',
        'bylaws',
        'tax_clearance',
        'rib',
        'other',
    ];

    protected $fillable = [
        'client_id',
        'doc_type',
        'title',
        'disk',
        'path',
        'original_name',
        'mime_type',
        'size_bytes',
        'expires_at',
        'uploaded_by',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'date:Y-m-d',
            'size_bytes' => 'integer',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
