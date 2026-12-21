<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class ProjectManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_project_manager_is_strictly_scoped_to_assigned_projects(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $pmA = User::factory()->create();
        $pmA->assignRole(RolesAndPermissions::ROLE_PROJECT_MANAGER);

        $pmB = User::factory()->create();
        $pmB->assignRole(RolesAndPermissions::ROLE_PROJECT_MANAGER);

        $projA = $this->actingAs($dg)->postJson('/api/v1/projects', [
            'title' => 'Lotissement Logbessou',
            'type' => 'subdivision',
            'city' => 'Douala',
            'project_manager_id' => $pmA->id,
        ])->assertCreated()->json('id');

        $projB = $this->actingAs($dg)->postJson('/api/v1/projects', [
            'title' => 'Immeuble Bonapriso',
            'type' => 'promotion',
            'city' => 'Douala',
            'project_manager_id' => $pmB->id,
        ])->assertCreated()->json('id');

        // pmA only sees projA in list
        $this->actingAs($pmA)
            ->getJson('/api/v1/projects')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $projA);

        // Direct ID access to projB must be 403 (CA-01)
        $this->actingAs($pmA)
            ->getJson("/api/v1/projects/{$projB}")
            ->assertForbidden();

        // Direct ID access to projA is 200
        $this->actingAs($pmA)
            ->getJson("/api/v1/projects/{$projA}")
            ->assertOk();
    }

    public function test_strict_status_transitions_and_approval_rbac(): void
    {
        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $pm = User::factory()->create();
        $pm->assignRole(RolesAndPermissions::ROLE_PROJECT_MANAGER);

        $projectId = $this->actingAs($dg)->postJson('/api/v1/projects', [
            'title' => 'Rénovation Akwa',
            'type' => 'renovation',
            'project_manager_id' => $pm->id,
        ])->assertCreated()->json('id');

        // draft -> in_progress is forbidden
        $this->actingAs($pm)
            ->postJson("/api/v1/projects/{$projectId}/status", ['status' => 'in_progress'])
            ->assertUnprocessable();

        // draft -> studying allowed for PM
        $this->actingAs($pm)
            ->postJson("/api/v1/projects/{$projectId}/status", ['status' => 'studying', 'reason' => 'Étude lancée'])
            ->assertOk()
            ->assertJsonPath('status', 'studying');

        // studying -> approved forbidden for PM (DG only)
        $this->actingAs($pm)
            ->postJson("/api/v1/projects/{$projectId}/status", ['status' => 'approved'])
            ->assertForbidden();

        // studying -> approved allowed for DG
        $this->actingAs($dg)
            ->postJson("/api/v1/projects/{$projectId}/status", ['status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('status', 'approved');

        $this->assertDatabaseHas('project_status_histories', [
            'project_id' => $projectId,
            'from_status' => 'studying',
            'to_status' => 'approved',
        ]);
    }

    public function test_budget_lines_milestones_tasks_reports_and_archive(): void
    {
        Storage::fake('local');

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $projectId = $this->actingAs($dg)->postJson('/api/v1/projects', [
            'title' => 'Résidence Bonamoussadi',
            'type' => 'promotion',
            'budget_planned_xaf' => 50000000,
            'revenue_planned_xaf' => 80000000,
        ])->assertCreated()->json('id');

        // Reference starts with DJK-PRJ-
        $project = Project::query()->findOrFail($projectId);
        $this->assertStringStartsWith('DJK-PRJ-', $project->reference);

        // Budget lines
        $this->actingAs($dg)->postJson("/api/v1/projects/{$projectId}/budget-lines", [
            'type' => 'expense',
            'category' => 'Gros œuvre',
            'label' => 'Fondations & béton',
            'planned_amount_xaf' => 20000000,
            'actual_amount_xaf' => 15000000,
        ])->assertCreated();

        $detail = $this->actingAs($dg)->postJson("/api/v1/projects/{$projectId}/budget-lines", [
            'type' => 'income',
            'category' => 'Vente lots',
            'label' => 'Acomptes réservations',
            'planned_amount_xaf' => 45000000,
            'actual_amount_xaf' => 30000000,
        ])->assertCreated()->json();

        $this->assertSame(20000000, $detail['budget_summary']['planned_expenses_xaf']);
        $this->assertSame(15000000, $detail['budget_summary']['actual_expenses_xaf']);
        $this->assertSame(5000000, $detail['budget_summary']['expense_variance_xaf']);
        $this->assertSame(15000000, $detail['budget_summary']['actual_margin_xaf']);

        // Milestone & Task
        $mRes = $this->actingAs($dg)->postJson("/api/v1/projects/{$projectId}/milestones", [
            'title' => 'Permis de construire',
            'due_date' => '2027-02-01',
        ])->assertCreated()->json('milestones.0.id');

        $this->actingAs($dg)->postJson("/api/v1/projects/{$projectId}/tasks", [
            'title' => 'Dépôt dossier mairie',
            'milestone_id' => $mRes,
            'priority' => 'high',
            'status' => 'in_progress',
            'progress_percent' => 40,
        ])->assertCreated()->assertJsonCount(1, 'tasks');

        // Site report with photo
        $this->actingAs($dg)->postJson("/api/v1/projects/{$projectId}/reports", [
            'report_date' => '2026-12-21',
            'title' => 'Visite terrain initiale',
            'phase' => 'before',
            'photo' => UploadedFile::fake()->image('site.jpg'),
        ])->assertCreated()->assertJsonCount(1, 'reports');

        // Archive & restore
        $this->actingAs($dg)->postJson("/api/v1/projects/{$projectId}/archive", [
            'reason' => 'Clôture administrative de test',
        ])->assertOk();
        $this->assertSoftDeleted('projects', ['id' => $projectId]);

        $this->actingAs($dg)->postJson("/api/v1/projects/{$projectId}/restore")
            ->assertOk()
            ->assertJsonPath('id', $projectId);
    }
}
