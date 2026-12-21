<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class EventTeamMember extends Model
{
    public const ATTENDANCE_STATUSES = ['expected', 'present', 'absent'];

    protected $fillable = [
        'event_id',
        'user_id',
        'role',
        'attendance_status',
    ];

    public function event(): BelongsTo
    {
        return $this->belongsTo(CommercialEvent::class, 'event_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
