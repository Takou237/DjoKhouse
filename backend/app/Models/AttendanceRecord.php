<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class AttendanceRecord extends Model
{
    use HasFactory;

    public const STATUSES = [
        'present',
        'late',
        'absent',
        'leave',
        'field_mission',
        'remote',
    ];

    public const MODES = [
        'office',
        'field',
        'remote',
    ];

    protected $fillable = [
        'user_id',
        'work_date',
        'check_in_at',
        'check_out_at',
        'worked_minutes',
        'status',
        'work_mode',
        'latitude',
        'longitude',
        'ip_address',
        'note',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'work_date' => 'date:Y-m-d',
            'check_in_at' => 'datetime',
            'check_out_at' => 'datetime',
            'worked_minutes' => 'integer',
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
