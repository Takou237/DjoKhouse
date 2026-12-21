<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Property;
use App\Models\Prospect;
use App\Models\Report;
use App\Models\Transaction;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ReportController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = ($request->boolean('with_archived') ? Report::withTrashed() : Report::query())
            ->with([
                'author:id,name,email',
                'reviewer:id,name',
                'project:id,reference,name',
                'property:id,reference,name',
                'event:id,reference,title',
                'zone:id,name,city',
            ]);

        $rawCounts = Report::query()
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->get();

        $counts = [];
        $total = 0;
        foreach (Report::STATUSES as $st) {
            $row = $rawCounts->firstWhere('status', $st);
            $c = $row ? (int) $row->total : 0;
            $counts[$st] = $c;
            $total += $c;
        }

        if ($category = $request->string('category')->trim()->toString()) {
            $query->where('category', $category);
        }
        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }
        if ($authorId = $request->integer('author_id')) {
            $query->where('author_id', $authorId);
        }
        if ($search = $request->string('search')->trim()->toString()) {
            $like = '%'.$search.'%';
            $query->where(function (Builder $q) use ($like): void {
                $q->where('reference', 'like', $like)
                    ->orWhere('title', 'like', $like)
                    ->orWhere('summary', 'like', $like);
            });
        }

        $reports = $query->orderByDesc('created_at')->orderByDesc('id')->get();

        return response()->json([
            'data' => $reports->map(fn (Report $r) => $this->transform($r)),
            'counts_by_status' => $counts,
            'stats' => [
                'total' => $total,
                'submitted' => $counts['submitted'] ?? 0,
                'validated' => $counts['validated'] ?? 0,
                'draft' => $counts['draft'] ?? 0,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'category' => ['required', Rule::in(Report::CATEGORIES)],
            'status' => ['nullable', Rule::in(['draft', 'submitted'])],
            'period_start' => ['nullable', 'date'],
            'period_end' => ['nullable', 'date'],
            'summary' => ['nullable', 'string', 'max:5000'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'event_id' => ['nullable', 'integer', 'exists:events,id'],
            'zone_id' => ['nullable', 'integer', 'exists:commercial_zones,id'],
            'file' => ['nullable', 'file', 'max:15360', 'mimes:pdf,doc,docx,xls,xlsx,csv,jpg,jpeg,png,webp'],
        ]);

        $fileMeta = [
            'file_disk' => null,
            'file_path' => null,
            'file_name' => null,
            'file_mime' => null,
            'file_size' => null,
        ];

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $disk = 'local';
            $path = $file->store('reports', $disk);
            $fileMeta = [
                'file_disk' => $disk,
                'file_path' => $path,
                'file_name' => $file->getClientOriginalName(),
                'file_mime' => $file->getClientMimeType(),
                'file_size' => (int) $file->getSize(),
            ];
        }

        $report = Report::query()->create([
            'reference' => SequenceGenerator::next('report'),
            'title' => $data['title'],
            'category' => $data['category'],
            'status' => $data['status'] ?? 'submitted',
            'period_start' => $data['period_start'] ?? null,
            'period_end' => $data['period_end'] ?? null,
            'summary' => $data['summary'] ?? null,
            'project_id' => $data['project_id'] ?? null,
            'property_id' => $data['property_id'] ?? null,
            'event_id' => $data['event_id'] ?? null,
            'zone_id' => $data['zone_id'] ?? null,
            'author_id' => $actor->id,
            ...$fileMeta,
        ]);

        AuditLogger::log(
            'report_created',
            'Dépôt du rapport '.$report->reference.' : '.$report->title,
            $report,
            $actor,
            ['category' => $report->category, 'status' => $report->status],
        );

        $report->load(['author:id,name,email', 'reviewer:id,name', 'project:id,reference,name', 'property:id,reference,name', 'event:id,reference,title', 'zone:id,name,city']);

        return response()->json($this->transform($report), 201);
    }

    public function review(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        if (! $actor->hasAnyRole([RolesAndPermissions::ROLE_DG, RolesAndPermissions::ROLE_ADMIN_SYSTEM])) {
            abort(403, 'Seule la Direction Générale peut valider un rapport.');
        }

        $report = Report::query()->findOrFail($id);
        $data = $request->validate([
            'decision' => ['required', Rule::in(['validated', 'draft'])],
            'review_comment' => ['nullable', 'string', 'max:2000'],
        ]);

        $report->forceFill([
            'status' => $data['decision'],
            'reviewed_by' => $actor->id,
            'reviewed_at' => now(),
            'review_comment' => $data['review_comment'] ?? null,
        ])->save();

        AuditLogger::log(
            'report_reviewed',
            'Relecture rapport '.$report->reference.' → '.$data['decision'],
            $report,
            $actor,
            ['decision' => $data['decision']],
        );

        $report->load(['author:id,name,email', 'reviewer:id,name', 'project:id,reference,name', 'property:id,reference,name', 'event:id,reference,title', 'zone:id,name,city']);

        return response()->json($this->transform($report));
    }

    public function download(int $id): StreamedResponse
    {
        $report = Report::withTrashed()->findOrFail($id);
        if (! $report->file_path || ! $report->file_disk) {
            abort(404, 'Aucun fichier joint à ce rapport.');
        }

        if (! Storage::disk($report->file_disk)->exists($report->file_path)) {
            abort(404, 'Fichier introuvable sur le stockage privé.');
        }

        return Storage::disk($report->file_disk)->download(
            $report->file_path,
            $report->file_name ?: basename($report->file_path),
        );
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $report = Report::query()->findOrFail($id);
        if ($report->author_id !== $actor->id && ! $actor->hasAnyRole([RolesAndPermissions::ROLE_DG, RolesAndPermissions::ROLE_ADMIN_SYSTEM])) {
            abort(403, 'Permission insuffisante.');
        }

        $reason = $request->string('reason')->trim()->toString() ?: 'Archivage rapport';
        $report->archive($reason, $actor);

        AuditLogger::log('report_archived', 'Archivage du rapport '.$report->reference, $report, $actor, ['reason' => $reason]);

        return response()->json(['archived' => true]);
    }

    public function autoExport(string $type): StreamedResponse
    {
        $allowed = ['financial', 'occupancy', 'prospects'];
        if (! in_array($type, $allowed, true)) {
            abort(404, 'Type de rapport automatique inconnu.');
        }

        $filename = 'djokhouse-rapport-'.$type.'-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($type): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");

            if ($type === 'financial') {
                fputcsv($out, ['Référence', 'Date', 'Type', 'Libellé', 'Montant (XAF)', 'Statut'], ';');
                Transaction::query()->orderByDesc('transaction_date')->chunk(200, function ($rows) use ($out): void {
                    foreach ($rows as $t) {
                        fputcsv($out, [
                            $t->reference,
                            $t->transaction_date?->format('Y-m-d'),
                            $t->type,
                            $t->label,
                            $t->amount_xaf,
                            $t->status,
                        ], ';');
                    }
                });
            } elseif ($type === 'occupancy') {
                fputcsv($out, ['Référence', 'Bien', 'Type', 'Ville', 'Quartier', 'Statut', 'Loyer réf (XAF)', 'Prix vente réf (XAF)', 'Titre foncier'], ';');
                Property::query()->orderBy('city')->chunk(200, function ($rows) use ($out): void {
                    foreach ($rows as $p) {
                        fputcsv($out, [
                            $p->reference,
                            $p->name,
                            $p->property_type,
                            $p->city,
                            $p->neighborhood,
                            $p->status,
                            $p->reference_rent_xaf,
                            $p->reference_sale_price_xaf,
                            $p->land_title_number,
                        ], ';');
                    }
                });
            } else {
                fputcsv($out, ['Référence', 'Prospect', 'Téléphone', 'Ville', 'Origine', 'Statut', 'Besoin', 'Budget (XAF)'], ';');
                Prospect::query()->orderByDesc('id')->chunk(200, function ($rows) use ($out): void {
                    foreach ($rows as $pr) {
                        fputcsv($out, [
                            $pr->reference,
                            $pr->display_name,
                            $pr->phone,
                            $pr->city,
                            $pr->source,
                            $pr->status,
                            $pr->interest_type,
                            $pr->budget_xaf,
                        ], ';');
                    }
                });
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function transform(Report $r): array
    {
        return [
            'id' => $r->id,
            'reference' => $r->reference,
            'title' => $r->title,
            'category' => $r->category,
            'status' => $r->status,
            'period_start' => $r->period_start?->format('Y-m-d'),
            'period_end' => $r->period_end?->format('Y-m-d'),
            'summary' => $r->summary,
            'file_name' => $r->file_name,
            'file_size' => $r->file_size,
            'has_file' => $r->file_path !== null,
            'download_url' => $r->file_path && $r->file_disk
                ? PrivateStorage::temporaryUrl($r->file_disk, $r->file_path)
                : null,
            'author' => $r->relationLoaded('author') && $r->author ? [
                'id' => $r->author->id,
                'name' => $r->author->name,
            ] : null,
            'reviewer' => $r->relationLoaded('reviewer') && $r->reviewer ? [
                'id' => $r->reviewer->id,
                'name' => $r->reviewer->name,
            ] : null,
            'reviewed_at' => $r->reviewed_at?->toIso8601String(),
            'review_comment' => $r->review_comment,
            'archived' => $r->trashed(),
            'created_at' => $r->created_at?->toIso8601String(),
        ];
    }
}
