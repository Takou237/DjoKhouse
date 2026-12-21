<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class ProjectReport extends Model
{
    public const PHASES = ['before', 'during', 'after', 'general'];

    protected $fillable = [
        'project_id',
        'author_id',
        'report_date',
        'title',
        'summary',
        'phase',
        'photo_disk',
        'photo_path',
        'original_name',
        'mime_type',
        'size_bytes',
    ];

    protected function casts(): array
    {
        return [
            'report_date' => 'date:Y-m-d',
            'size_bytes' => 'integer',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }
}
