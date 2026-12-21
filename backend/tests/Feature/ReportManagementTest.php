<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\RolesAndPermissions;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class ReportManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_report_upload_review_and_auto_export(): void
    {
        Storage::fake('local');

        $commercial = User::factory()->create();
        $commercial->assignRole(RolesAndPermissions::ROLE_COMMERCIAL);

        $dg = User::factory()->create();
        $dg->assignRole(RolesAndPermissions::ROLE_DG);

        $created = $this->actingAs($commercial)
            ->post('/api/v1/reports', [
                'title' => 'Rapport descente terrain Bonamoussadi',
                'category' => 'field',
                'summary' => '12 prospects rencontrés.',
                'file' => UploadedFile::fake()->create('rapport.pdf', 120, 'application/pdf'),
            ], ['Accept' => 'application/json'])
            ->assertCreated();

        $reportId = (int) $created->json('id');
        $this->assertStringStartsWith('DJK-RPT-', (string) $created->json('reference'));
        $this->assertTrue((bool) $created->json('has_file'));

        $this->actingAs($commercial)
            ->postJson('/api/v1/reports/'.$reportId.'/review', [
                'decision' => 'validated',
            ])
            ->assertForbidden();

        $this->actingAs($dg)
            ->postJson('/api/v1/reports/'.$reportId.'/review', [
                'decision' => 'validated',
                'review_comment' => 'Bon travail.',
            ])
            ->assertOk()
            ->assertJsonPath('status', 'validated');

        $this->actingAs($dg)
            ->get('/api/v1/reports/auto-export/prospects')
            ->assertOk();
    }
}
