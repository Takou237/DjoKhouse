<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class ProjectBudgetLine extends Model
{
    protected $fillable = [
        'project_id',
        'type',
        'category',
        'label',
        'planned_amount_xaf',
        'actual_amount_xaf',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'planned_amount_xaf' => 'integer',
            'actual_amount_xaf' => 'integer',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }
}
