<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class ProjectTask extends Model
{
    public const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

    public const STATUSES = ['todo', 'in_progress', 'review', 'done', 'blocked'];

    protected $fillable = [
        'project_id',
        'milestone_id',
        'depends_on_task_id',
        'assigned_to',
        'title',
        'description',
        'priority',
        'status',
        'due_date',
        'progress_percent',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'due_date' => 'date:Y-m-d',
            'progress_percent' => 'integer',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function milestone(): BelongsTo
    {
        return $this->belongsTo(ProjectMilestone::class, 'milestone_id');
    }

    public function dependency(): BelongsTo
    {
        return $this->belongsTo(self::class, 'depends_on_task_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }
}
