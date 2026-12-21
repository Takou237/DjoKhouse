<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\ProjectBudgetLine;
use App\Models\ProjectDocument;
use App\Models\ProjectMilestone;
use App\Models\ProjectReport;
use App\Models\ProjectStatusHistory;
use App\Models\ProjectTask;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

final class ProjectController extends Controller
{
    use AuthorizesRequests;

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('viewAny', Project::class);

        $query = Project::query()->with(['manager:id,name,email', 'budgetLines']);

        // Cloisonnement strict CA-01 : chef de projet ne voit que ses projets assignés
        if (! $actor->hasRole(RolesAndPermissions::ROLE_DG) && ! $actor->hasPermissionTo('projects.view')) {
            $query->where(function ($sub) use ($actor): void {
                $sub->where('project_manager_id', $actor->id)
                    ->orWhereHas('team', fn ($t) => $t->where('users.id', $actor->id));
            });
        }

        if ($request->boolean('archived')) {
            $query->onlyTrashed();
        }

        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($sub) use ($search): void {
                $sub->where('reference', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('title', 'like', "%{$search}%")
                    ->orWhere('city', 'like', "%{$search}%")
                    ->orWhere('district', 'like', "%{$search}%");
            });
        }

        if ($type = (string) $request->query('type', '')) {
            $query->where('type', $type);
        }

        if ($managerId = $request->query('project_manager_id')) {
            $query->where('project_manager_id', (int) $managerId);
        }

        // Compteurs par statut avant filtre de statut
        $countsBase = clone $query;
        $rawCounts = $countsBase
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status')
            ->all();

        $countsByStatus = [];
        foreach (Project::STATUSES as $status) {
            $countsByStatus[$status] = (int) ($rawCounts[$status] ?? 0);
        }

        if ($status = (string) $request->query('status', '')) {
            $query->where('status', $status);
        }

        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);
        $paginator = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        $data = $paginator->getCollection()->map(fn (Project $p) => $this->formatSummary($p));

        return response()->json([
            'data' => $data,
            'counts_by_status' => $countsByStatus,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('create', Project::class);

        $data = $request->validate([
            'code' => ['nullable', 'string', 'max:40'],
            'title' => ['required', 'string', 'max:255'],
            'type' => ['required', Rule::in(Project::TYPES)],
            'description' => ['nullable', 'string', 'max:5000'],
            'city' => ['nullable', 'string', 'max:120'],
            'district' => ['nullable', 'string', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
            'project_manager_id' => ['nullable', 'integer', 'exists:users,id'],
            'start_date_planned' => ['nullable', 'date'],
            'end_date_planned' => ['nullable', 'date', 'after_or_equal:start_date_planned'],
            'budget_planned_xaf' => ['nullable', 'integer', 'min:0'],
            'revenue_planned_xaf' => ['nullable', 'integer', 'min:0'],
            'progress_percent' => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        // Un chef de projet qui crée un projet s'y auto-assigne
        $isScopedCreator = ! $actor->hasRole(RolesAndPermissions::ROLE_DG) && ! $actor->hasPermissionTo('projects.create');
        $managerId = $data['project_manager_id'] ?? ($isScopedCreator ? $actor->id : null);

        $project = DB::transaction(function () use ($data, $actor, $managerId): Project {
            $reference = SequenceGenerator::next('project');

            $project = Project::query()->create([
                'reference' => $reference,
                'code' => $data['code'] ?? null,
                'title' => $data['title'],
                'type' => $data['type'],
                'description' => $data['description'] ?? null,
                'city' => $data['city'] ?? null,
                'district' => $data['district'] ?? null,
                'address' => $data['address'] ?? null,
                'project_manager_id' => $managerId,
                'start_date_planned' => $data['start_date_planned'] ?? null,
                'end_date_planned' => $data['end_date_planned'] ?? null,
                'status' => 'draft',
                'budget_planned_xaf' => (int) ($data['budget_planned_xaf'] ?? 0),
                'revenue_planned_xaf' => (int) ($data['revenue_planned_xaf'] ?? 0),
                'progress_percent' => (int) ($data['progress_percent'] ?? 0),
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            if ($managerId) {
                $project->team()->syncWithoutDetaching([$managerId => ['role_in_project' => 'manager']]);
            }
            if ((int) $managerId !== (int) $actor->id) {
                $project->team()->syncWithoutDetaching([$actor->id => ['role_in_project' => 'member']]);
            }

            ProjectStatusHistory::query()->create([
                'project_id' => $project->id,
                'from_status' => null,
                'to_status' => 'draft',
                'reason' => 'Initial creation',
                'changed_by' => $actor->id,
                'created_at' => now(),
            ]);

            AuditLogger::log(
                'project_created',
                "Projet {$project->reference} créé",
                $project,
                $actor,
                ['reference' => $project->reference],
                logName: 'projects',
            );

            return $project;
        });

        return response()->json($this->formatDetail($project), 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $project = Project::withTrashed()->findOrFail($id);
        $this->authorize('view', $project);

        return response()->json($this->formatDetail($project));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'code' => ['nullable', 'string', 'max:40'],
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'type' => ['sometimes', 'required', Rule::in(Project::TYPES)],
            'description' => ['nullable', 'string', 'max:5000'],
            'city' => ['nullable', 'string', 'max:120'],
            'district' => ['nullable', 'string', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
            'project_manager_id' => ['nullable', 'integer', 'exists:users,id'],
            'start_date_planned' => ['nullable', 'date'],
            'end_date_planned' => ['nullable', 'date'],
            'start_date_actual' => ['nullable', 'date'],
            'end_date_actual' => ['nullable', 'date'],
            'budget_planned_xaf' => ['nullable', 'integer', 'min:0'],
            'revenue_planned_xaf' => ['nullable', 'integer', 'min:0'],
            'progress_percent' => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        $project->fill($data);
        $project->updated_by = $actor->id;
        $project->save();

        if (! empty($data['project_manager_id'])) {
            $project->team()->syncWithoutDetaching([(int) $data['project_manager_id'] => ['role_in_project' => 'manager']]);
        }

        AuditLogger::log(
            'project_updated',
            "Projet {$project->reference} mis à jour",
            $project,
            $actor,
            ['reference' => $project->reference],
            logName: 'projects',
        );

        return response()->json($this->formatDetail($project));
    }

    public function changeStatus(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'status' => ['required', Rule::in(Project::STATUSES)],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $target = (string) $data['status'];
        if ($target === $project->status) {
            return response()->json(['message' => 'Le projet est déjà dans ce statut.'], 422);
        }

        if (! $project->canTransitionTo($target)) {
            return response()->json([
                'message' => "Transition de statut interdite : {$project->status} → {$target}.",
                'allowed_transitions' => $project->allowedTransitions(),
            ], 422);
        }

        // Passage à "approved" ou réouverture depuis "cancelled" réservé à la DG / permission validate
        if (($target === 'approved' || $project->status === 'cancelled') && ! $actor->can('validate', $project)) {
            return response()->json([
                'message' => 'Seule la Direction Générale peut approuver ou réouvrir ce projet.',
            ], 403);
        }

        $previous = $project->status;
        $project->status = $target;
        $project->updated_by = $actor->id;

        if ($target === 'in_progress' && ! $project->start_date_actual) {
            $project->start_date_actual = now()->toDateString();
        }
        if ($target === 'completed' && ! $project->end_date_actual) {
            $project->end_date_actual = now()->toDateString();
            $project->progress_percent = 100;
        }
        $project->save();

        ProjectStatusHistory::query()->create([
            'project_id' => $project->id,
            'from_status' => $previous,
            'to_status' => $target,
            'reason' => $data['reason'] ?? null,
            'changed_by' => $actor->id,
            'created_at' => now(),
        ]);

        AuditLogger::log(
            'project_status_changed',
            "Statut du projet {$project->reference} : {$previous} -> {$target}",
            $project,
            $actor,
            [
                'from' => $previous,
                'to' => $target,
                'reason' => $data['reason'] ?? null,
            ],
            logName: 'projects',
        );

        return response()->json($this->formatDetail($project));
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $project = Project::query()->findOrFail($id);
        $this->authorize('archive', $project);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $project->archive($data['reason'], $actor);

        AuditLogger::log(
            'project_archived',
            "Projet {$project->reference} archivé",
            $project,
            $actor,
            ['reason' => $data['reason']],
            logName: 'projects',
        );

        return response()->json(['message' => 'Projet archivé avec succès.']);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $project = Project::withTrashed()->findOrFail($id);
        $this->authorize('restore', $project);

        $project->restoreArchive($actor);

        AuditLogger::log(
            'project_restored',
            "Projet {$project->reference} restauré",
            $project,
            $actor,
            ['reference' => $project->reference],
            logName: 'projects',
        );

        return response()->json($this->formatDetail($project));
    }

    // --- Équipe (project_users) ---
    public function addTeamMember(Request $request, int $id): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'role_in_project' => ['nullable', 'string', 'max:40'],
        ]);

        $project->team()->syncWithoutDetaching([
            (int) $data['user_id'] => ['role_in_project' => $data['role_in_project'] ?? 'member'],
        ]);

        return response()->json($this->formatDetail($project));
    }

    public function removeTeamMember(int $id, int $userId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $project->team()->detach($userId);

        return response()->json($this->formatDetail($project));
    }

    // --- Clients liés (project_clients) ---
    public function attachClient(Request $request, int $id): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'client_id' => ['required', 'integer', 'exists:clients,id'],
            'role_in_project' => ['nullable', 'string', 'max:40'],
        ]);

        $project->clients()->syncWithoutDetaching([
            (int) $data['client_id'] => ['role_in_project' => $data['role_in_project'] ?? 'beneficiary'],
        ]);

        return response()->json($this->formatDetail($project));
    }

    public function detachClient(int $id, int $clientId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $project->clients()->detach($clientId);

        return response()->json($this->formatDetail($project));
    }

    // --- Biens liés (project_properties) ---
    public function attachProperty(Request $request, int $id): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'property_id' => ['required', 'integer', 'exists:properties,id'],
        ]);

        $project->properties()->syncWithoutDetaching([(int) $data['property_id']]);

        return response()->json($this->formatDetail($project));
    }

    public function detachProperty(int $id, int $propertyId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $project->properties()->detach($propertyId);

        return response()->json($this->formatDetail($project));
    }

    // --- Lignes budgétaires ---
    public function storeBudgetLine(Request $request, int $id): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'type' => ['required', Rule::in(['expense', 'income'])],
            'category' => ['required', 'string', 'max:80'],
            'label' => ['required', 'string', 'max:255'],
            'planned_amount_xaf' => ['required', 'integer', 'min:0'],
            'actual_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $project->budgetLines()->create([
            'type' => $data['type'],
            'category' => $data['category'],
            'label' => $data['label'],
            'planned_amount_xaf' => (int) $data['planned_amount_xaf'],
            'actual_amount_xaf' => (int) ($data['actual_amount_xaf'] ?? 0),
            'notes' => $data['notes'] ?? null,
        ]);

        return response()->json($this->formatDetail($project->fresh()), 201);
    }

    public function updateBudgetLine(Request $request, int $id, int $lineId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $line = ProjectBudgetLine::query()->where('project_id', $project->id)->findOrFail($lineId);

        $data = $request->validate([
            'type' => ['sometimes', Rule::in(['expense', 'income'])],
            'category' => ['sometimes', 'string', 'max:80'],
            'label' => ['sometimes', 'string', 'max:255'],
            'planned_amount_xaf' => ['sometimes', 'integer', 'min:0'],
            'actual_amount_xaf' => ['sometimes', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $line->update($data);

        return response()->json($this->formatDetail($project->fresh()));
    }

    public function deleteBudgetLine(int $id, int $lineId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        ProjectBudgetLine::query()->where('project_id', $project->id)->findOrFail($lineId)->delete();

        return response()->json($this->formatDetail($project->fresh()));
    }

    // --- Jalons ---
    public function storeMilestone(Request $request, int $id): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'due_date' => ['nullable', 'date'],
            'status' => ['nullable', Rule::in(ProjectMilestone::STATUSES)],
        ]);

        $project->milestones()->create([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'due_date' => $data['due_date'] ?? null,
            'status' => $data['status'] ?? 'pending',
            'sort_order' => (int) ($project->milestones()->max('sort_order') ?? 0) + 1,
        ]);

        return response()->json($this->formatDetail($project->fresh()), 201);
    }

    public function updateMilestone(Request $request, int $id, int $milestoneId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $milestone = ProjectMilestone::query()->where('project_id', $project->id)->findOrFail($milestoneId);

        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'due_date' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in(ProjectMilestone::STATUSES)],
        ]);

        if (($data['status'] ?? null) === 'completed' && ! $milestone->completed_at) {
            $data['completed_at'] = now();
        }
        $milestone->update($data);

        return response()->json($this->formatDetail($project->fresh()));
    }

    public function deleteMilestone(int $id, int $milestoneId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        ProjectMilestone::query()->where('project_id', $project->id)->findOrFail($milestoneId)->delete();

        return response()->json($this->formatDetail($project->fresh()));
    }

    // --- Tâches ---
    public function storeTask(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'milestone_id' => ['nullable', 'integer', 'exists:project_milestones,id'],
            'depends_on_task_id' => ['nullable', 'integer', 'exists:project_tasks,id'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'priority' => ['nullable', Rule::in(ProjectTask::PRIORITIES)],
            'status' => ['nullable', Rule::in(ProjectTask::STATUSES)],
            'due_date' => ['nullable', 'date'],
            'progress_percent' => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        $status = $data['status'] ?? 'todo';
        $project->tasks()->create([
            'milestone_id' => $data['milestone_id'] ?? null,
            'depends_on_task_id' => $data['depends_on_task_id'] ?? null,
            'assigned_to' => $data['assigned_to'] ?? null,
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'priority' => $data['priority'] ?? 'medium',
            'status' => $status,
            'due_date' => $data['due_date'] ?? null,
            'progress_percent' => $status === 'done' ? 100 : (int) ($data['progress_percent'] ?? 0),
            'created_by' => $actor->id,
        ]);

        return response()->json($this->formatDetail($project->fresh()), 201);
    }

    public function updateTask(Request $request, int $id, int $taskId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $task = ProjectTask::query()->where('project_id', $project->id)->findOrFail($taskId);

        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'milestone_id' => ['nullable', 'integer', 'exists:project_milestones,id'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'priority' => ['sometimes', Rule::in(ProjectTask::PRIORITIES)],
            'status' => ['sometimes', Rule::in(ProjectTask::STATUSES)],
            'due_date' => ['nullable', 'date'],
            'progress_percent' => ['sometimes', 'integer', 'min:0', 'max:100'],
        ]);

        if (($data['status'] ?? null) === 'done') {
            $data['progress_percent'] = 100;
        }
        $task->update($data);

        return response()->json($this->formatDetail($project->fresh()));
    }

    public function deleteTask(int $id, int $taskId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        ProjectTask::query()->where('project_id', $project->id)->findOrFail($taskId)->delete();

        return response()->json($this->formatDetail($project->fresh()));
    }

    // --- Rapports & photos chantier ---
    public function storeReport(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'report_date' => ['required', 'date'],
            'title' => ['required', 'string', 'max:255'],
            'summary' => ['nullable', 'string', 'max:5000'],
            'phase' => ['nullable', Rule::in(ProjectReport::PHASES)],
            'photo' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $photoDisk = null;
        $photoPath = null;
        $originalName = null;
        $mimeType = null;
        $sizeBytes = null;

        if ($request->hasFile('photo')) {
            $stored = PrivateStorage::store($request->file('photo'), "projects/{$project->id}/reports");
            $photoDisk = $stored['disk'];
            $photoPath = $stored['path'];
            $originalName = $stored['original_name'];
            $mimeType = $stored['mime_type'];
            $sizeBytes = $stored['size_bytes'];
        }

        $project->reports()->create([
            'author_id' => $actor->id,
            'report_date' => $data['report_date'],
            'title' => $data['title'],
            'summary' => $data['summary'] ?? null,
            'phase' => $data['phase'] ?? 'during',
            'photo_disk' => $photoDisk,
            'photo_path' => $photoPath,
            'original_name' => $originalName,
            'mime_type' => $mimeType,
            'size_bytes' => $sizeBytes,
        ]);

        return response()->json($this->formatDetail($project->fresh()), 201);
    }

    public function deleteReport(int $id, int $reportId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $report = ProjectReport::query()->where('project_id', $project->id)->findOrFail($reportId);
        if ($report->photo_disk && $report->photo_path) {
            Storage::disk($report->photo_disk)->delete($report->photo_path);
        }
        $report->delete();

        return response()->json($this->formatDetail($project->fresh()));
    }

    // --- GED projet ---
    public function uploadDocument(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $data = $request->validate([
            'category' => ['nullable', Rule::in(ProjectDocument::CATEGORIES)],
            'title' => ['required', 'string', 'max:255'],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,webp,doc,docx,xls,xlsx,csv', 'max:15360'],
        ]);

        $stored = PrivateStorage::store($request->file('file'), "projects/{$project->id}/documents");

        $project->documents()->create([
            'uploaded_by' => $actor->id,
            'category' => $data['category'] ?? 'other',
            'title' => $data['title'],
            'disk' => $stored['disk'],
            'path' => $stored['path'],
            'original_name' => $stored['original_name'],
            'mime_type' => $stored['mime_type'],
            'size_bytes' => $stored['size_bytes'],
        ]);

        return response()->json($this->formatDetail($project->fresh()), 201);
    }

    public function deleteDocument(int $id, int $documentId): JsonResponse
    {
        $project = Project::query()->findOrFail($id);
        $this->authorize('update', $project);

        $doc = ProjectDocument::query()->where('project_id', $project->id)->findOrFail($documentId);
        Storage::disk($doc->disk)->delete($doc->path);
        $doc->delete();

        return response()->json($this->formatDetail($project->fresh()));
    }

    /**
     * @return array<string, mixed>
     */
    private function formatSummary(Project $project): array
    {
        $summary = $project->budgetSummary();

        return [
            'id' => $project->id,
            'reference' => $project->reference,
            'code' => $project->code,
            'title' => $project->title,
            'type' => $project->type,
            'city' => $project->city,
            'district' => $project->district,
            'status' => $project->status,
            'progress_percent' => $project->progress_percent,
            'start_date_planned' => $project->start_date_planned?->toDateString(),
            'end_date_planned' => $project->end_date_planned?->toDateString(),
            'budget_planned_xaf' => $summary['planned_expenses_xaf'],
            'budget_actual_xaf' => $summary['actual_expenses_xaf'],
            'revenue_planned_xaf' => $summary['planned_income_xaf'],
            'revenue_actual_xaf' => $summary['actual_income_xaf'],
            'manager' => $project->manager ? [
                'id' => $project->manager->id,
                'name' => $project->manager->name,
                'email' => $project->manager->email,
            ] : null,
            'deleted_at' => $project->deleted_at?->toIso8601String(),
            'archive_reason' => $project->archive_reason,
            'created_at' => $project->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatDetail(Project $project): array
    {
        $project->load([
            'manager:id,name,email',
            'team:id,name,email',
            'clients:id,reference,is_company,company_name,first_name,last_name,categories',
            'properties:id,reference,name,city,property_type,status',
            'statusHistories.actor:id,name',
            'budgetLines',
            'milestones',
            'tasks.assignee:id,name',
            'reports.author:id,name',
            'documents.uploader:id,name',
        ]);

        return [
            'id' => $project->id,
            'reference' => $project->reference,
            'code' => $project->code,
            'title' => $project->title,
            'type' => $project->type,
            'description' => $project->description,
            'city' => $project->city,
            'district' => $project->district,
            'address' => $project->address,
            'project_manager_id' => $project->project_manager_id,
            'manager' => $project->manager ? [
                'id' => $project->manager->id,
                'name' => $project->manager->name,
                'email' => $project->manager->email,
            ] : null,
            'start_date_planned' => $project->start_date_planned?->toDateString(),
            'end_date_planned' => $project->end_date_planned?->toDateString(),
            'start_date_actual' => $project->start_date_actual?->toDateString(),
            'end_date_actual' => $project->end_date_actual?->toDateString(),
            'status' => $project->status,
            'allowed_transitions' => $project->allowedTransitions(),
            'budget_planned_xaf' => $project->budget_planned_xaf,
            'revenue_planned_xaf' => $project->revenue_planned_xaf,
            'budget_summary' => $project->budgetSummary(),
            'progress_percent' => $project->progress_percent,
            'team' => $project->team->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role_in_project' => $u->pivot->role_in_project,
            ])->values(),
            'clients' => $project->clients->map(fn ($c) => [
                'id' => $c->id,
                'reference' => $c->reference,
                'display_name' => $c->is_company
                    ? ($c->company_name ?: $c->reference)
                    : trim(($c->first_name ?? '').' '.($c->last_name ?? '')),
                'is_company' => (bool) $c->is_company,
                'categories' => $c->categories ?? [],
                'role_in_project' => $c->pivot->role_in_project,
            ])->values(),
            'properties' => $project->properties->map(fn ($p) => [
                'id' => $p->id,
                'reference' => $p->reference,
                'name' => $p->name,
                'city' => $p->city,
                'property_type' => $p->property_type,
                'status' => $p->status,
            ])->values(),
            'status_histories' => $project->statusHistories->map(fn ($h) => [
                'id' => $h->id,
                'from_status' => $h->from_status,
                'to_status' => $h->to_status,
                'reason' => $h->reason,
                'actor_name' => $h->actor?->name,
                'created_at' => $h->created_at?->toIso8601String(),
            ])->values(),
            'budget_lines' => $project->budgetLines->map(fn ($l) => [
                'id' => $l->id,
                'type' => $l->type,
                'category' => $l->category,
                'label' => $l->label,
                'planned_amount_xaf' => $l->planned_amount_xaf,
                'actual_amount_xaf' => $l->actual_amount_xaf,
                'variance_xaf' => $l->type === 'expense'
                    ? $l->planned_amount_xaf - $l->actual_amount_xaf
                    : $l->actual_amount_xaf - $l->planned_amount_xaf,
                'notes' => $l->notes,
            ])->values(),
            'milestones' => $project->milestones->map(fn ($m) => [
                'id' => $m->id,
                'title' => $m->title,
                'description' => $m->description,
                'due_date' => $m->due_date?->toDateString(),
                'completed_at' => $m->completed_at?->toIso8601String(),
                'status' => $m->status,
                'sort_order' => $m->sort_order,
            ])->values(),
            'tasks' => $project->tasks->map(fn ($t) => [
                'id' => $t->id,
                'milestone_id' => $t->milestone_id,
                'depends_on_task_id' => $t->depends_on_task_id,
                'assigned_to' => $t->assigned_to,
                'assignee_name' => $t->assignee?->name,
                'title' => $t->title,
                'description' => $t->description,
                'priority' => $t->priority,
                'status' => $t->status,
                'due_date' => $t->due_date?->toDateString(),
                'progress_percent' => $t->progress_percent,
            ])->values(),
            'reports' => $project->reports->map(fn ($r) => [
                'id' => $r->id,
                'report_date' => $r->report_date?->toDateString(),
                'title' => $r->title,
                'summary' => $r->summary,
                'phase' => $r->phase,
                'author_name' => $r->author?->name,
                'photo_url' => $r->photo_path
                    ? PrivateStorage::temporaryUrl($r->photo_disk ?? 'local', $r->photo_path)
                    : null,
                'original_name' => $r->original_name,
            ])->values(),
            'documents' => $project->documents->map(fn ($d) => [
                'id' => $d->id,
                'category' => $d->category,
                'title' => $d->title,
                'original_name' => $d->original_name,
                'mime_type' => $d->mime_type,
                'size_bytes' => $d->size_bytes,
                'uploader_name' => $d->uploader?->name,
                'download_url' => PrivateStorage::temporaryUrl($d->disk, $d->path),
                'created_at' => $d->created_at?->toIso8601String(),
            ])->values(),
            'deleted_at' => $project->deleted_at?->toIso8601String(),
            'archive_reason' => $project->archive_reason,
            'created_at' => $project->created_at?->toIso8601String(),
        ];
    }
}
