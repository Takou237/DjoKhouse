<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class Report extends Model
{
    use Archivable, HasFactory;

    public const CATEGORIES = [
        'field',
        'commercial',
        'event',
        'construction',
        'financial',
        'land',
        'weekly',
        'monthly',
        'other',
    ];

    public const STATUSES = [
        'draft',
        'submitted',
        'validated',
        'archived',
    ];

    protected $fillable = [
        'reference',
        'title',
        'category',
        'status',
        'period_start',
        'period_end',
        'summary',
        'project_id',
        'property_id',
        'event_id',
        'zone_id',
        'file_disk',
        'file_path',
        'file_name',
        'file_mime',
        'file_size',
        'author_id',
        'reviewed_by',
        'reviewed_at',
        'review_comment',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'period_start' => 'date:Y-m-d',
            'period_end' => 'date:Y-m-d',
            'reviewed_at' => 'datetime',
            'file_size' => 'integer',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(CommercialEvent::class, 'event_id');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(CommercialZone::class, 'zone_id');
    }
}
