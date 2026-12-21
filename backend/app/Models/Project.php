<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class Project extends Model
{
    use Archivable;
    use HasFactory;

    public const TYPES = [
        'promotion',
        'subdivision',
        'renovation',
        'managed_mandate',
        'custom',
    ];

    public const STATUSES = [
        'draft',
        'studying',
        'approved',
        'in_progress',
        'on_hold',
        'completed',
        'cancelled',
    ];

    /**
     * Machine à états stricte des 7 statuts projet (Figure 2 du CDC).
     *
     * @var array<string, list<string>>
     */
    public const ALLOWED_TRANSITIONS = [
        'draft' => ['studying', 'cancelled'],
        'studying' => ['approved', 'draft', 'cancelled'],
        'approved' => ['in_progress', 'on_hold', 'cancelled'],
        'in_progress' => ['on_hold', 'completed', 'cancelled'],
        'on_hold' => ['in_progress', 'cancelled'],
        'completed' => [],
        'cancelled' => ['draft'],
    ];

    protected $fillable = [
        'reference',
        'code',
        'title',
        'type',
        'description',
        'city',
        'district',
        'address',
        'project_manager_id',
        'start_date_planned',
        'end_date_planned',
        'start_date_actual',
        'end_date_actual',
        'status',
        'budget_planned_xaf',
        'revenue_planned_xaf',
        'progress_percent',
        'created_by',
        'updated_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'start_date_planned' => 'date:Y-m-d',
            'end_date_planned' => 'date:Y-m-d',
            'start_date_actual' => 'date:Y-m-d',
            'end_date_actual' => 'date:Y-m-d',
            'budget_planned_xaf' => 'integer',
            'revenue_planned_xaf' => 'integer',
            'progress_percent' => 'integer',
        ];
    }

    public function canTransitionTo(string $target): bool
    {
        return in_array($target, self::ALLOWED_TRANSITIONS[$this->status] ?? [], true);
    }

    /**
     * @return list<string>
     */
    public function allowedTransitions(): array
    {
        return self::ALLOWED_TRANSITIONS[$this->status] ?? [];
    }

    public function isAssignedTo(User $user): bool
    {
        if ((int) $this->project_manager_id === (int) $user->id) {
            return true;
        }

        if ($this->relationLoaded('team')) {
            return $this->team->contains('id', $user->id);
        }

        return $this->team()->where('users.id', $user->id)->exists();
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'project_manager_id');
    }

    public function team(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'project_users')
            ->withPivot('role_in_project')
            ->withTimestamps();
    }

    public function clients(): BelongsToMany
    {
        return $this->belongsToMany(Client::class, 'project_clients')
            ->withPivot('role_in_project')
            ->withTimestamps();
    }

    public function properties(): BelongsToMany
    {
        return $this->belongsToMany(Property::class, 'project_properties')
            ->withTimestamps();
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(ProjectStatusHistory::class)->orderByDesc('created_at')->orderByDesc('id');
    }

    public function budgetLines(): HasMany
    {
        return $this->hasMany(ProjectBudgetLine::class)->orderBy('type')->orderBy('category')->orderBy('id');
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(ProjectMilestone::class)->orderBy('sort_order')->orderBy('due_date')->orderBy('id');
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(ProjectTask::class)->orderBy('due_date')->orderBy('id');
    }

    public function reports(): HasMany
    {
        return $this->hasMany(ProjectReport::class)->orderByDesc('report_date')->orderByDesc('id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(ProjectDocument::class)->orderByDesc('created_at')->orderByDesc('id');
    }

    /**
     * Calcul automatique du budget prévisionnel vs réalisé, écart et marge.
     *
     * @return array<string, int>
     */
    public function budgetSummary(): array
    {
        $lines = $this->relationLoaded('budgetLines') ? $this->budgetLines : $this->budgetLines()->get();

        $expenseLines = $lines->where('type', 'expense');
        $incomeLines = $lines->where('type', 'income');

        $plannedExpenses = $expenseLines->isNotEmpty()
            ? (int) $expenseLines->sum('planned_amount_xaf')
            : (int) $this->budget_planned_xaf;
        $actualExpenses = (int) $expenseLines->sum('actual_amount_xaf');

        $plannedIncome = $incomeLines->isNotEmpty()
            ? (int) $incomeLines->sum('planned_amount_xaf')
            : (int) $this->revenue_planned_xaf;
        $actualIncome = (int) $incomeLines->sum('actual_amount_xaf');

        return [
            'planned_expenses_xaf' => $plannedExpenses,
            'actual_expenses_xaf' => $actualExpenses,
            'expense_variance_xaf' => $plannedExpenses - $actualExpenses,
            'planned_income_xaf' => $plannedIncome,
            'actual_income_xaf' => $actualIncome,
            'income_variance_xaf' => $actualIncome - $plannedIncome,
            'planned_margin_xaf' => $plannedIncome - $plannedExpenses,
            'actual_margin_xaf' => $actualIncome - $actualExpenses,
        ];
    }
}
