<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Invoice;
use App\Models\Quote;
use App\Models\QuoteItem;
use App\Models\User;
use App\Services\BillingCalculator;
use App\Services\BillingPdfService;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class QuoteController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $includeArchived = $request->boolean('include_archived');
        $query = Quote::query()
            ->with(['client:id,reference,display_name,is_company', 'property:id,reference,name', 'commercial:id,name', 'convertedInvoice:id,reference,status'])
            ->when($includeArchived, fn ($q) => $q->withTrashed());

        if (! $actor->hasAnyRole([RolesAndPermissions::ROLE_DG, RolesAndPermissions::ROLE_ACCOUNTANT, RolesAndPermissions::ROLE_PROPERTY_MANAGER, RolesAndPermissions::ROLE_ASSISTANT])
            && ! $actor->can('documents.view')) {
            $query->where(function ($sub) use ($actor): void {
                $sub->where('commercial_id', $actor->id)->orWhere('created_by', $actor->id);
            });
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($sub) use ($search): void {
                $like = '%'.$search.'%';
                $sub->where('reference', 'like', $like)
                    ->orWhere('title', 'like', $like)
                    ->orWhere('client_name', 'like', $like)
                    ->orWhere('client_phone', 'like', $like);
            });
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($clientId = $request->query('client_id')) {
            $query->where('client_id', (int) $clientId);
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 25)));
        $paginator = $query->orderByDesc('issue_date')->orderByDesc('id')->paginate($perPage);

        $paginator->getCollection()->transform(fn (Quote $quote): array => $this->serializeQuote($quote, false));

        return response()->json([
            'data' => $paginator->items(),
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
        abort_unless($this->canWrite($actor), 403);

        $data = $this->validatePayload($request);

        $quote = DB::transaction(function () use ($data, $actor): Quote {
            $issueDate = (string) ($data['issue_date'] ?? now()->toDateString());
            $calc = BillingCalculator::compute(
                $data['items'],
                (int) ($data['discount_xaf'] ?? 0),
                (bool) ($data['apply_vat'] ?? true),
                (bool) ($data['apply_withholding'] ?? false),
                $issueDate,
            );

            $client = isset($data['client_id']) ? Client::query()->find((int) $data['client_id']) : null;

            $quote = Quote::query()->create([
                'reference' => SequenceGenerator::next('quote'),
                'locale' => $data['locale'] ?? 'fr',
                'title' => $data['title'],
                'client_id' => $client?->id,
                'client_name' => $data['client_name'] ?? $client?->display_name,
                'client_phone' => $data['client_phone'] ?? $client?->phone,
                'client_email' => $data['client_email'] ?? $client?->email,
                'property_id' => $data['property_id'] ?? null,
                'project_id' => $data['project_id'] ?? null,
                'commercial_id' => $data['commercial_id'] ?? $actor->id,
                'issue_date' => $issueDate,
                'valid_until' => $data['valid_until'] ?? now()->addDays(30)->toDateString(),
                'subtotal_xaf' => $calc['subtotal_xaf'],
                'discount_xaf' => $calc['discount_xaf'],
                'apply_vat' => (bool) ($data['apply_vat'] ?? true),
                'vat_rate_bps' => $calc['vat_rate_bps'],
                'vat_amount_xaf' => $calc['vat_amount_xaf'],
                'apply_withholding' => (bool) ($data['apply_withholding'] ?? false),
                'withholding_rate_bps' => $calc['withholding_rate_bps'],
                'withholding_amount_xaf' => $calc['withholding_amount_xaf'],
                'total_ttc_xaf' => $calc['total_ttc_xaf'],
                'net_payable_xaf' => $calc['net_payable_xaf'],
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'terms' => $data['terms'] ?? null,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            $this->syncItems($quote, $data['items'], $calc['normalized_items']);

            return $quote;
        });

        AuditLogger::log('quote_created', "Devis {$quote->reference} créé", $quote, $actor, [
            'net_payable_xaf' => $quote->net_payable_xaf,
        ], $request, 'billing');

        $quote->load(['items.property', 'client', 'property', 'project', 'commercial', 'convertedInvoice']);

        return response()->json($this->serializeQuote($quote, true), 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $quote = Quote::withTrashed()
            ->with(['items.property:id,reference,name', 'client', 'property:id,reference,name,city,district', 'project:id,reference,name', 'commercial:id,name,email', 'creator:id,name', 'convertedInvoice:id,reference,status,validation_status'])
            ->findOrFail($id);

        return response()->json($this->serializeQuote($quote, true));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canWrite($actor), 403);

        $quote = Quote::query()->findOrFail($id);
        abort_if($quote->status === 'converted', 422, 'Un devis déjà converti en facture ne peut plus être modifié.');

        $data = $this->validatePayload($request);

        DB::transaction(function () use ($quote, $data, $actor): void {
            $issueDate = (string) ($data['issue_date'] ?? $quote->issue_date?->toDateString() ?? now()->toDateString());
            $applyVat = (bool) ($data['apply_vat'] ?? $quote->apply_vat);
            $applyWithholding = (bool) ($data['apply_withholding'] ?? $quote->apply_withholding);

            $calc = BillingCalculator::compute(
                $data['items'],
                (int) ($data['discount_xaf'] ?? 0),
                $applyVat,
                $applyWithholding,
                $issueDate,
            );

            $client = isset($data['client_id']) ? Client::query()->find((int) $data['client_id']) : null;

            $quote->update([
                'locale' => $data['locale'] ?? $quote->locale,
                'title' => $data['title'],
                'client_id' => $client?->id,
                'client_name' => $data['client_name'] ?? $client?->display_name ?? $quote->client_name,
                'client_phone' => $data['client_phone'] ?? $client?->phone,
                'client_email' => $data['client_email'] ?? $client?->email,
                'property_id' => $data['property_id'] ?? null,
                'project_id' => $data['project_id'] ?? null,
                'commercial_id' => $data['commercial_id'] ?? $quote->commercial_id,
                'issue_date' => $issueDate,
                'valid_until' => $data['valid_until'] ?? $quote->valid_until,
                'subtotal_xaf' => $calc['subtotal_xaf'],
                'discount_xaf' => $calc['discount_xaf'],
                'apply_vat' => $applyVat,
                'vat_rate_bps' => $calc['vat_rate_bps'],
                'vat_amount_xaf' => $calc['vat_amount_xaf'],
                'apply_withholding' => $applyWithholding,
                'withholding_rate_bps' => $calc['withholding_rate_bps'],
                'withholding_amount_xaf' => $calc['withholding_amount_xaf'],
                'total_ttc_xaf' => $calc['total_ttc_xaf'],
                'net_payable_xaf' => $calc['net_payable_xaf'],
                'notes' => $data['notes'] ?? null,
                'terms' => $data['terms'] ?? null,
                'updated_by' => $actor->id,
            ]);

            $quote->items()->delete();
            $this->syncItems($quote, $data['items'], $calc['normalized_items']);
        });

        AuditLogger::log('quote_updated', "Devis {$quote->reference} mis à jour", $quote, $actor, [], $request, 'billing');

        $quote->refresh()->load(['items.property', 'client', 'property', 'project', 'commercial', 'convertedInvoice']);

        return response()->json($this->serializeQuote($quote, true));
    }

    public function changeStatus(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canWrite($actor), 403);

        $quote = Quote::query()->findOrFail($id);
        abort_if($quote->status === 'converted', 422, 'Un devis converti ne peut plus changer de statut.');

        $data = $request->validate([
            'status' => ['required', Rule::in(['draft', 'sent', 'accepted', 'rejected', 'expired'])],
        ]);

        $from = $quote->status;
        $quote->status = $data['status'];
        $quote->updated_by = $actor->id;
        $quote->save();

        AuditLogger::log('quote_status_changed', "Devis {$quote->reference} : {$from} -> {$quote->status}", $quote, $actor, [
            'from' => $from,
            'to' => $quote->status,
        ], $request, 'billing');

        return response()->json($this->serializeQuote($quote->load(['items', 'client', 'property', 'commercial', 'convertedInvoice']), true));
    }

    public function convertToInvoice(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canWrite($actor), 403);

        $quote = Quote::query()->with('items')->findOrFail($id);
        abort_if($quote->status === 'converted' && $quote->converted_invoice_id, 422, 'Ce devis a déjà été converti en facture.');

        $invoice = DB::transaction(function () use ($quote, $actor, $request): Invoice {
            $invoice = Invoice::query()->create([
                'reference' => SequenceGenerator::next('invoice'),
                'quote_id' => $quote->id,
                'locale' => $quote->locale,
                'title' => $quote->title,
                'source' => $request->input('source', 'in_person'),
                'client_id' => $quote->client_id,
                'client_name' => $quote->client_name,
                'client_phone' => $quote->client_phone,
                'client_email' => $quote->client_email,
                'property_id' => $quote->property_id,
                'project_id' => $quote->project_id,
                'commercial_id' => $quote->commercial_id,
                'invoice_date' => now()->toDateString(),
                'due_date' => now()->addDays(15)->toDateString(),
                'subtotal_xaf' => $quote->subtotal_xaf,
                'discount_xaf' => $quote->discount_xaf,
                'apply_vat' => $quote->apply_vat,
                'vat_rate_bps' => $quote->vat_rate_bps,
                'vat_amount_xaf' => $quote->vat_amount_xaf,
                'apply_withholding' => $quote->apply_withholding,
                'withholding_rate_bps' => $quote->withholding_rate_bps,
                'withholding_amount_xaf' => $quote->withholding_amount_xaf,
                'total_ttc_xaf' => $quote->total_ttc_xaf,
                'net_payable_xaf' => $quote->net_payable_xaf,
                'amount_paid_xaf' => 0,
                'status' => 'unpaid',
                'validation_status' => 'pending',
                'notes' => $quote->notes,
                'terms' => $quote->terms,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            foreach ($quote->items as $item) {
                $invoice->items()->create([
                    'property_id' => $item->property_id,
                    'label' => $item->label,
                    'description' => $item->description,
                    'period_start' => $item->period_start,
                    'period_end' => $item->period_end,
                    'unit_price_xaf' => $item->unit_price_xaf,
                    'quantity' => $item->quantity,
                    'line_total_xaf' => $item->line_total_xaf,
                    'sort_order' => $item->sort_order,
                ]);
            }

            $quote->update([
                'status' => 'converted',
                'converted_invoice_id' => $invoice->id,
                'updated_by' => $actor->id,
            ]);

            return $invoice;
        });

        AuditLogger::log('quote_converted', "Devis {$quote->reference} converti en facture {$invoice->reference}", $quote, $actor, [
            'invoice_id' => $invoice->id,
            'invoice_reference' => $invoice->reference,
        ], $request, 'billing');

        return response()->json([
            'quote' => $this->serializeQuote($quote->fresh(['convertedInvoice']), false),
            'invoice_id' => $invoice->id,
            'invoice_reference' => $invoice->reference,
        ], 201);
    }

    public function pdf(Request $request, int $id, BillingPdfService $pdfService): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $quote = Quote::withTrashed()->findOrFail($id);
        $pdfBytes = $pdfService->renderQuotePdf($quote);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$quote->reference.'.pdf"',
        ]);
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canWrite($actor), 403);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $quote = Quote::query()->findOrFail($id);
        $quote->archive($data['reason'], $actor);

        AuditLogger::log('quote_archived', "Devis {$quote->reference} archivé", $quote, $actor, [
            'reason' => $data['reason'],
        ], $request, 'billing');

        return response()->json(['archived' => true, 'id' => $quote->id]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG), 403);

        $quote = Quote::withTrashed()->findOrFail($id);
        $quote->restoreArchive($actor);

        AuditLogger::log('quote_restored', "Devis {$quote->reference} restauré", $quote, $actor, [], $request, 'billing');

        return response()->json(['restored' => true, 'id' => $quote->id]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'locale' => ['nullable', Rule::in(['fr', 'en'])],
            'title' => ['required', 'string', 'max:200'],
            'client_id' => ['nullable', 'integer', 'exists:clients,id'],
            'client_name' => ['nullable', 'string', 'max:180'],
            'client_phone' => ['nullable', 'string', 'max:60'],
            'client_email' => ['nullable', 'email', 'max:160'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'commercial_id' => ['nullable', 'integer', 'exists:users,id'],
            'issue_date' => ['nullable', 'date'],
            'valid_until' => ['nullable', 'date'],
            'discount_xaf' => ['nullable', 'integer', 'min:0'],
            'apply_vat' => ['nullable', 'boolean'],
            'apply_withholding' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'terms' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'items.*.label' => ['required', 'string', 'max:220'],
            'items.*.description' => ['nullable', 'string', 'max:1000'],
            'items.*.period_start' => ['nullable', 'date'],
            'items.*.period_end' => ['nullable', 'date'],
            'items.*.unit_price_xaf' => ['required', 'integer', 'min:0'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ]);
    }

    /**
     * @param  array<int, array<string, mixed>>  $rawItems
     * @param  array<int, array{unit_price_xaf: int, quantity: int, line_total_xaf: int}>  $normalized
     */
    private function syncItems(Quote $quote, array $rawItems, array $normalized): void
    {
        foreach (array_values($rawItems) as $idx => $item) {
            QuoteItem::query()->create([
                'quote_id' => $quote->id,
                'property_id' => $item['property_id'] ?? null,
                'label' => $item['label'],
                'description' => $item['description'] ?? null,
                'period_start' => $item['period_start'] ?? null,
                'period_end' => $item['period_end'] ?? null,
                'unit_price_xaf' => $normalized[$idx]['unit_price_xaf'],
                'quantity' => $normalized[$idx]['quantity'],
                'line_total_xaf' => $normalized[$idx]['line_total_xaf'],
                'sort_order' => $idx,
            ]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeQuote(Quote $quote, bool $detailed): array
    {
        $base = [
            'id' => $quote->id,
            'reference' => $quote->reference,
            'locale' => $quote->locale,
            'title' => $quote->title,
            'client_id' => $quote->client_id,
            'client_name' => $quote->client_name ?: $quote->client?->display_name,
            'client_phone' => $quote->client_phone,
            'client_email' => $quote->client_email,
            'property_id' => $quote->property_id,
            'property' => $quote->relationLoaded('property') && $quote->property ? [
                'id' => $quote->property->id,
                'reference' => $quote->property->reference,
                'name' => $quote->property->name,
            ] : null,
            'project_id' => $quote->project_id,
            'commercial_id' => $quote->commercial_id,
            'commercial' => $quote->relationLoaded('commercial') && $quote->commercial ? [
                'id' => $quote->commercial->id,
                'name' => $quote->commercial->name,
            ] : null,
            'issue_date' => $quote->issue_date?->toDateString(),
            'valid_until' => $quote->valid_until?->toDateString(),
            'subtotal_xaf' => (int) $quote->subtotal_xaf,
            'discount_xaf' => (int) $quote->discount_xaf,
            'apply_vat' => (bool) $quote->apply_vat,
            'vat_rate_bps' => (int) $quote->vat_rate_bps,
            'vat_amount_xaf' => (int) $quote->vat_amount_xaf,
            'apply_withholding' => (bool) $quote->apply_withholding,
            'withholding_rate_bps' => (int) $quote->withholding_rate_bps,
            'withholding_amount_xaf' => (int) $quote->withholding_amount_xaf,
            'total_ttc_xaf' => (int) $quote->total_ttc_xaf,
            'net_payable_xaf' => (int) $quote->net_payable_xaf,
            'status' => $quote->status,
            'converted_invoice_id' => $quote->converted_invoice_id,
            'converted_invoice' => $quote->relationLoaded('convertedInvoice') && $quote->convertedInvoice ? [
                'id' => $quote->convertedInvoice->id,
                'reference' => $quote->convertedInvoice->reference,
                'status' => $quote->convertedInvoice->status,
            ] : null,
            'deleted_at' => $quote->deleted_at?->toIso8601String(),
            'archive_reason' => $quote->archive_reason,
            'created_at' => $quote->created_at?->toIso8601String(),
        ];

        if ($detailed) {
            $base['notes'] = $quote->notes;
            $base['terms'] = $quote->terms;
            $base['items'] = $quote->relationLoaded('items') ? $quote->items->map(fn (QuoteItem $i): array => [
                'id' => $i->id,
                'property_id' => $i->property_id,
                'label' => $i->label,
                'description' => $i->description,
                'period_start' => $i->period_start?->toDateString(),
                'period_end' => $i->period_end?->toDateString(),
                'unit_price_xaf' => (int) $i->unit_price_xaf,
                'quantity' => (int) $i->quantity,
                'line_total_xaf' => (int) $i->line_total_xaf,
            ])->values() : [];
        }

        return $base;
    }

    private function canView(User $user): bool
    {
        return $user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ADMIN_SYSTEM,
            RolesAndPermissions::ROLE_ACCOUNTANT,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
            RolesAndPermissions::ROLE_COMMERCIAL,
            RolesAndPermissions::ROLE_ASSISTANT,
        ]) || $user->can('documents.view') || $user->can('documents.view_assigned');
    }

    private function canWrite(User $user): bool
    {
        return $user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ACCOUNTANT,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
            RolesAndPermissions::ROLE_COMMERCIAL,
            RolesAndPermissions::ROLE_ASSISTANT,
        ]) || $user->can('documents.create') || $user->can('documents.update');
    }
}
