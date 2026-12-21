<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\FinancialAccount;
use App\Models\FinancialCategory;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\InvoicePayment;
use App\Models\Transaction;
use App\Models\User;
use App\Services\BillingCalculator;
use App\Services\BillingPdfService;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class InvoiceController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $includeArchived = $request->boolean('include_archived');
        $query = Invoice::query()
            ->with([
                'client:id,reference,display_name,is_company',
                'property:id,reference,name',
                'commercial:id,name',
                'validator:id,name',
                'quote:id,reference',
            ])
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

        if ($validationStatus = $request->query('validation_status')) {
            $query->where('validation_status', $validationStatus);
        }

        if ($source = $request->query('source')) {
            $query->where('source', $source);
        }

        if ($clientId = $request->query('client_id')) {
            $query->where('client_id', (int) $clientId);
        }

        $statsQuery = Invoice::query()->whereNull('deleted_at');
        $summary = [
            'total_invoiced_xaf' => (int) (clone $statsQuery)->where('status', '!=', 'cancelled')->sum('net_payable_xaf'),
            'total_paid_xaf' => (int) (clone $statsQuery)->where('status', '!=', 'cancelled')->sum('amount_paid_xaf'),
            'pending_validation_count' => (int) (clone $statsQuery)->where('validation_status', 'pending')->where('status', '!=', 'cancelled')->count(),
            'unpaid_count' => (int) (clone $statsQuery)->whereIn('status', ['unpaid', 'partial'])->count(),
        ];
        $summary['total_due_xaf'] = max(0, $summary['total_invoiced_xaf'] - $summary['total_paid_xaf']);

        $perPage = min(100, max(1, (int) $request->query('per_page', 25)));
        $paginator = $query->orderByDesc('invoice_date')->orderByDesc('id')->paginate($perPage);

        $paginator->getCollection()->transform(fn (Invoice $invoice): array => $this->serializeInvoice($invoice, false));

        return response()->json([
            'data' => $paginator->items(),
            'summary' => $summary,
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

        $invoice = DB::transaction(function () use ($data, $actor): Invoice {
            $invoiceDate = (string) ($data['invoice_date'] ?? now()->toDateString());
            $applyVat = (bool) ($data['apply_vat'] ?? true);
            $applyWithholding = (bool) ($data['apply_withholding'] ?? false);

            $calc = BillingCalculator::compute(
                $data['items'],
                (int) ($data['discount_xaf'] ?? 0),
                $applyVat,
                $applyWithholding,
                $invoiceDate,
            );

            $client = isset($data['client_id']) ? Client::query()->find((int) $data['client_id']) : null;

            $invoice = Invoice::query()->create([
                'reference' => SequenceGenerator::next('invoice'),
                'locale' => $data['locale'] ?? 'fr',
                'title' => $data['title'],
                'source' => $data['source'] ?? 'in_person',
                'client_id' => $client?->id,
                'client_name' => $data['client_name'] ?? $client?->display_name,
                'client_phone' => $data['client_phone'] ?? $client?->phone,
                'client_email' => $data['client_email'] ?? $client?->email,
                'property_id' => $data['property_id'] ?? null,
                'project_id' => $data['project_id'] ?? null,
                'contract_id' => $data['contract_id'] ?? null,
                'commercial_id' => $data['commercial_id'] ?? $actor->id,
                'invoice_date' => $invoiceDate,
                'due_date' => $data['due_date'] ?? now()->addDays(15)->toDateString(),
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
                'amount_paid_xaf' => 0,
                'declared_advance_xaf' => (int) ($data['declared_advance_xaf'] ?? 0),
                'commission_amount_xaf' => (int) ($data['commission_amount_xaf'] ?? 0),
                'payment_type' => $data['payment_type'] ?? null,
                'payer_phone' => $data['payer_phone'] ?? null,
                'status' => 'unpaid',
                'validation_status' => 'pending',
                'notes' => $data['notes'] ?? null,
                'terms' => $data['terms'] ?? null,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            $this->syncItems($invoice, $data['items'], $calc['normalized_items']);

            return $invoice;
        });

        AuditLogger::log('invoice_created', "Facture {$invoice->reference} créée", $invoice, $actor, [
            'net_payable_xaf' => $invoice->net_payable_xaf,
            'source' => $invoice->source,
        ], $request, 'billing');

        $invoice->load(['items.property', 'client', 'property', 'project', 'contract', 'commercial', 'validator', 'payments.receiver', 'payments.treasuryAccount', 'quote']);

        return response()->json($this->serializeInvoice($invoice, true), 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $invoice = Invoice::withTrashed()
            ->with([
                'items.property:id,reference,name',
                'client',
                'property:id,reference,name,city,district',
                'project:id,reference,name',
                'contract:id,reference,title',
                'commercial:id,name,email',
                'validator:id,name',
                'creator:id,name',
                'quote:id,reference',
                'payments.receiver:id,name',
                'payments.treasuryAccount:id,name,type',
            ])
            ->findOrFail($id);

        return response()->json($this->serializeInvoice($invoice, true));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canWrite($actor), 403);

        $invoice = Invoice::query()->findOrFail($id);
        abort_if($invoice->status === 'cancelled', 422, 'Une facture annulée ne peut plus être modifiée.');
        abort_if($invoice->validation_status === 'validated' && ! $actor->hasRole(RolesAndPermissions::ROLE_DG), 422, 'Une facture validée ne peut plus être modifiée.');

        $data = $this->validatePayload($request);

        DB::transaction(function () use ($invoice, $data, $actor): void {
            $invoiceDate = (string) ($data['invoice_date'] ?? $invoice->invoice_date?->toDateString() ?? now()->toDateString());
            $applyVat = (bool) ($data['apply_vat'] ?? $invoice->apply_vat);
            $applyWithholding = (bool) ($data['apply_withholding'] ?? $invoice->apply_withholding);

            $calc = BillingCalculator::compute(
                $data['items'],
                (int) ($data['discount_xaf'] ?? 0),
                $applyVat,
                $applyWithholding,
                $invoiceDate,
            );

            $client = isset($data['client_id']) ? Client::query()->find((int) $data['client_id']) : null;

            $invoice->update([
                'locale' => $data['locale'] ?? $invoice->locale,
                'title' => $data['title'],
                'source' => $data['source'] ?? $invoice->source,
                'client_id' => $client?->id,
                'client_name' => $data['client_name'] ?? $client?->display_name ?? $invoice->client_name,
                'client_phone' => $data['client_phone'] ?? $client?->phone,
                'client_email' => $data['client_email'] ?? $client?->email,
                'property_id' => $data['property_id'] ?? null,
                'project_id' => $data['project_id'] ?? null,
                'contract_id' => $data['contract_id'] ?? null,
                'commercial_id' => $data['commercial_id'] ?? $invoice->commercial_id,
                'invoice_date' => $invoiceDate,
                'due_date' => $data['due_date'] ?? $invoice->due_date,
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
                'declared_advance_xaf' => (int) ($data['declared_advance_xaf'] ?? $invoice->declared_advance_xaf),
                'commission_amount_xaf' => (int) ($data['commission_amount_xaf'] ?? $invoice->commission_amount_xaf),
                'payment_type' => $data['payment_type'] ?? $invoice->payment_type,
                'payer_phone' => $data['payer_phone'] ?? $invoice->payer_phone,
                'notes' => $data['notes'] ?? null,
                'terms' => $data['terms'] ?? null,
                'updated_by' => $actor->id,
            ]);

            $invoice->items()->delete();
            $this->syncItems($invoice, $data['items'], $calc['normalized_items']);
            $invoice->recalculatePaymentStatus();
        });

        AuditLogger::log('invoice_updated', "Facture {$invoice->reference} mise à jour", $invoice, $actor, [], $request, 'billing');

        $invoice->refresh()->load(['items.property', 'client', 'property', 'project', 'contract', 'commercial', 'validator', 'payments.receiver', 'payments.treasuryAccount', 'quote']);

        return response()->json($this->serializeInvoice($invoice, true));
    }

    public function validateInvoice(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canValidate($actor), 403);

        $invoice = Invoice::query()->findOrFail($id);
        abort_if($invoice->status === 'cancelled', 422, 'Impossible de valider une facture annulée.');

        $invoice->update([
            'validation_status' => 'validated',
            'validated_by' => $actor->id,
            'validated_at' => now(),
            'rejection_reason' => null,
            'updated_by' => $actor->id,
        ]);

        AuditLogger::log('invoice_validated', "Facture {$invoice->reference} validée", $invoice, $actor, [], $request, 'billing');

        $invoice->load(['items.property', 'client', 'property', 'commercial', 'validator', 'payments.receiver', 'payments.treasuryAccount', 'quote']);

        return response()->json($this->serializeInvoice($invoice, true));
    }

    public function rejectInvoice(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canValidate($actor), 403);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $invoice = Invoice::query()->findOrFail($id);
        abort_if($invoice->status === 'cancelled', 422, 'Facture déjà annulée.');

        $invoice->update([
            'validation_status' => 'rejected',
            'validated_by' => $actor->id,
            'validated_at' => now(),
            'rejection_reason' => $data['reason'],
            'updated_by' => $actor->id,
        ]);

        AuditLogger::log('invoice_rejected', "Facture {$invoice->reference} rejetée", $invoice, $actor, [
            'reason' => $data['reason'],
        ], $request, 'billing');

        $invoice->load(['items.property', 'client', 'property', 'commercial', 'validator', 'payments.receiver', 'payments.treasuryAccount', 'quote']);

        return response()->json($this->serializeInvoice($invoice, true));
    }

    public function cancelInvoice(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canValidate($actor), 403);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $invoice = Invoice::query()->findOrFail($id);
        abort_if($invoice->status === 'cancelled', 422, 'Facture déjà annulée.');

        $invoice->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'cancel_reason' => $data['reason'],
            'updated_by' => $actor->id,
        ]);

        AuditLogger::log('invoice_cancelled', "Facture {$invoice->reference} annulée", $invoice, $actor, [
            'reason' => $data['reason'],
        ], $request, 'billing');

        $invoice->load(['items.property', 'client', 'property', 'commercial', 'validator', 'payments.receiver', 'payments.treasuryAccount', 'quote']);

        return response()->json($this->serializeInvoice($invoice, true));
    }

    public function storePayment(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canRecordPayment($actor), 403);

        $invoice = Invoice::query()->findOrFail($id);
        abort_if($invoice->status === 'cancelled', 422, 'Impossible d’enregistrer un paiement sur une facture annulée.');

        $data = $request->validate([
            'amount_xaf' => ['required', 'integer', 'min:1'],
            'payment_method' => ['required', Rule::in(['cash', 'bank_transfer', 'check', 'mtn_momo', 'orange_money', 'card', 'other'])],
            'treasury_account_id' => ['nullable', 'integer', 'exists:financial_accounts,id'],
            'is_advance' => ['nullable', 'boolean'],
            'received_at' => ['nullable', 'date'],
            'reference' => ['nullable', 'string', 'max:120'],
            'comment' => ['nullable', 'string', 'max:1000'],
            'book_to_treasury' => ['nullable', 'boolean'],
            'proof' => ['nullable', 'file', 'max:10240'],
        ]);

        $balanceDue = $invoice->balanceDueXaf();
        abort_if($balanceDue <= 0, 422, 'Cette facture est déjà intégralement soldée.');
        abort_if((int) $data['amount_xaf'] > $balanceDue, 422, "Le montant dépasse le reste dû ({$balanceDue} FCFA).");

        $storedProof = null;
        if ($request->hasFile('proof')) {
            $storedProof = PrivateStorage::store($request->file('proof'), "invoices/{$invoice->id}/proofs");
        }

        $payment = DB::transaction(function () use ($invoice, $data, $actor, $storedProof): InvoicePayment {
            $receivedAt = (string) ($data['received_at'] ?? now()->toDateString());
            $receiptNumber = SequenceGenerator::next('receipt_payment');

            $transactionId = null;
            $shouldBook = (bool) ($data['book_to_treasury'] ?? true);
            $account = isset($data['treasury_account_id'])
                ? FinancialAccount::query()->find((int) $data['treasury_account_id'])
                : null;

            if ($shouldBook && $account) {
                $incomeCategory = FinancialCategory::query()
                    ->where('type', 'income')
                    ->where('is_active', true)
                    ->orderBy('id')
                    ->first();

                if ($incomeCategory) {
                    $tx = Transaction::query()->create([
                        'reference' => SequenceGenerator::next('transaction'),
                        'type' => 'income',
                        'account_id' => $account->id,
                        'category_id' => $incomeCategory->id,
                        'scope' => 'own',
                        'project_id' => $invoice->project_id,
                        'property_id' => $invoice->property_id,
                        'client_id' => $invoice->client_id,
                        'contract_id' => $invoice->contract_id,
                        'payment_method' => $data['payment_method'],
                        'payment_reference' => $data['reference'] ?? $receiptNumber,
                        'amount_xaf' => (int) $data['amount_xaf'],
                        'transaction_date' => $receivedAt,
                        'label' => "Règlement {$receiptNumber} — Facture {$invoice->reference}",
                        'notes' => $data['comment'] ?? null,
                        'receipt_disk' => $storedProof['disk'] ?? null,
                        'receipt_path' => $storedProof['path'] ?? null,
                        'receipt_original_name' => $storedProof['original_name'] ?? null,
                        'status' => 'validated',
                        'validated_by' => $actor->id,
                        'validated_at' => now(),
                        'created_by' => $actor->id,
                        'updated_by' => $actor->id,
                    ]);
                    $transactionId = $tx->id;
                }
            }

            $payment = InvoicePayment::query()->create([
                'invoice_id' => $invoice->id,
                'receipt_number' => $receiptNumber,
                'amount_xaf' => (int) $data['amount_xaf'],
                'payment_method' => $data['payment_method'],
                'treasury_account_id' => $account?->id,
                'transaction_id' => $transactionId,
                'is_advance' => (bool) ($data['is_advance'] ?? false),
                'received_at' => $receivedAt,
                'validated_at' => now(),
                'reference' => $data['reference'] ?? null,
                'proof_disk' => $storedProof['disk'] ?? null,
                'proof_path' => $storedProof['path'] ?? null,
                'proof_original_name' => $storedProof['original_name'] ?? null,
                'comment' => $data['comment'] ?? null,
                'received_by' => $actor->id,
            ]);

            $invoice->recalculatePaymentStatus();

            return $payment;
        });

        AuditLogger::log('invoice_payment_recorded', "Paiement {$payment->receipt_number} enregistré sur {$invoice->reference}", $invoice, $actor, [
            'amount_xaf' => $payment->amount_xaf,
            'payment_method' => $payment->payment_method,
            'transaction_id' => $payment->transaction_id,
        ], $request, 'billing');

        $invoice->refresh()->load(['items.property', 'client', 'property', 'commercial', 'validator', 'payments.receiver', 'payments.treasuryAccount', 'quote']);

        return response()->json([
            'payment_id' => $payment->id,
            'receipt_number' => $payment->receipt_number,
            'invoice' => $this->serializeInvoice($invoice, true),
        ], 201);
    }

    public function pdf(Request $request, int $id, BillingPdfService $pdfService): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $invoice = Invoice::withTrashed()->findOrFail($id);
        $pdfBytes = $pdfService->renderInvoicePdf($invoice);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$invoice->reference.'.pdf"',
        ]);
    }

    public function receiptPdf(Request $request, int $id, int $paymentId, BillingPdfService $pdfService): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canView($actor), 403);

        $invoice = Invoice::withTrashed()->findOrFail($id);
        $payment = $invoice->payments()->findOrFail($paymentId);
        $pdfBytes = $pdfService->renderPaymentReceiptPdf($invoice, $payment);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$payment->receipt_number.'.pdf"',
        ]);
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canValidate($actor), 403);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $invoice = Invoice::query()->findOrFail($id);
        $invoice->archive($data['reason'], $actor);

        AuditLogger::log('invoice_archived', "Facture {$invoice->reference} archivée", $invoice, $actor, [
            'reason' => $data['reason'],
        ], $request, 'billing');

        return response()->json(['archived' => true, 'id' => $invoice->id]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG), 403);

        $invoice = Invoice::withTrashed()->findOrFail($id);
        $invoice->restoreArchive($actor);

        AuditLogger::log('invoice_restored', "Facture {$invoice->reference} restaurée", $invoice, $actor, [], $request, 'billing');

        return response()->json(['restored' => true, 'id' => $invoice->id]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'locale' => ['nullable', Rule::in(['fr', 'en'])],
            'title' => ['required', 'string', 'max:200'],
            'source' => ['nullable', Rule::in(Invoice::SOURCES)],
            'client_id' => ['nullable', 'integer', 'exists:clients,id'],
            'client_name' => ['nullable', 'string', 'max:180'],
            'client_phone' => ['nullable', 'string', 'max:60'],
            'client_email' => ['nullable', 'email', 'max:160'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'contract_id' => ['nullable', 'integer', 'exists:contracts,id'],
            'commercial_id' => ['nullable', 'integer', 'exists:users,id'],
            'invoice_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'discount_xaf' => ['nullable', 'integer', 'min:0'],
            'apply_vat' => ['nullable', 'boolean'],
            'apply_withholding' => ['nullable', 'boolean'],
            'declared_advance_xaf' => ['nullable', 'integer', 'min:0'],
            'commission_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'payment_type' => ['nullable', 'string', 'max:32'],
            'payer_phone' => ['nullable', 'string', 'max:60'],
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
    private function syncItems(Invoice $invoice, array $rawItems, array $normalized): void
    {
        foreach (array_values($rawItems) as $idx => $item) {
            InvoiceItem::query()->create([
                'invoice_id' => $invoice->id,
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
    private function serializeInvoice(Invoice $invoice, bool $detailed): array
    {
        $base = [
            'id' => $invoice->id,
            'reference' => $invoice->reference,
            'quote_id' => $invoice->quote_id,
            'quote_reference' => $invoice->relationLoaded('quote') ? $invoice->quote?->reference : null,
            'locale' => $invoice->locale,
            'title' => $invoice->title,
            'source' => $invoice->source,
            'client_id' => $invoice->client_id,
            'client_name' => $invoice->client_name ?: $invoice->client?->display_name,
            'client_phone' => $invoice->client_phone,
            'client_email' => $invoice->client_email,
            'property_id' => $invoice->property_id,
            'property' => $invoice->relationLoaded('property') && $invoice->property ? [
                'id' => $invoice->property->id,
                'reference' => $invoice->property->reference,
                'name' => $invoice->property->name,
            ] : null,
            'project_id' => $invoice->project_id,
            'contract_id' => $invoice->contract_id,
            'commercial_id' => $invoice->commercial_id,
            'commercial' => $invoice->relationLoaded('commercial') && $invoice->commercial ? [
                'id' => $invoice->commercial->id,
                'name' => $invoice->commercial->name,
            ] : null,
            'invoice_date' => $invoice->invoice_date?->toDateString(),
            'due_date' => $invoice->due_date?->toDateString(),
            'subtotal_xaf' => (int) $invoice->subtotal_xaf,
            'discount_xaf' => (int) $invoice->discount_xaf,
            'apply_vat' => (bool) $invoice->apply_vat,
            'vat_rate_bps' => (int) $invoice->vat_rate_bps,
            'vat_amount_xaf' => (int) $invoice->vat_amount_xaf,
            'apply_withholding' => (bool) $invoice->apply_withholding,
            'withholding_rate_bps' => (int) $invoice->withholding_rate_bps,
            'withholding_amount_xaf' => (int) $invoice->withholding_amount_xaf,
            'total_ttc_xaf' => (int) $invoice->total_ttc_xaf,
            'net_payable_xaf' => (int) $invoice->net_payable_xaf,
            'amount_paid_xaf' => (int) $invoice->amount_paid_xaf,
            'balance_due_xaf' => $invoice->balanceDueXaf(),
            'declared_advance_xaf' => (int) $invoice->declared_advance_xaf,
            'commission_amount_xaf' => (int) $invoice->commission_amount_xaf,
            'status' => $invoice->status,
            'validation_status' => $invoice->validation_status,
            'validated_by' => $invoice->validated_by,
            'validator_name' => $invoice->relationLoaded('validator') ? $invoice->validator?->name : null,
            'validated_at' => $invoice->validated_at?->toIso8601String(),
            'rejection_reason' => $invoice->rejection_reason,
            'cancel_reason' => $invoice->cancel_reason,
            'deleted_at' => $invoice->deleted_at?->toIso8601String(),
            'archive_reason' => $invoice->archive_reason,
            'created_at' => $invoice->created_at?->toIso8601String(),
        ];

        if ($detailed) {
            $base['notes'] = $invoice->notes;
            $base['terms'] = $invoice->terms;
            $base['payment_type'] = $invoice->payment_type;
            $base['payer_phone'] = $invoice->payer_phone;
            $base['items'] = $invoice->relationLoaded('items') ? $invoice->items->map(fn (InvoiceItem $i): array => [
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
            $base['payments'] = $invoice->relationLoaded('payments') ? $invoice->payments->map(fn (InvoicePayment $p): array => [
                'id' => $p->id,
                'receipt_number' => $p->receipt_number,
                'amount_xaf' => (int) $p->amount_xaf,
                'payment_method' => $p->payment_method,
                'treasury_account_id' => $p->treasury_account_id,
                'treasury_account_name' => $p->relationLoaded('treasuryAccount') ? $p->treasuryAccount?->name : null,
                'transaction_id' => $p->transaction_id,
                'is_advance' => (bool) $p->is_advance,
                'received_at' => $p->received_at?->toDateString(),
                'reference' => $p->reference,
                'comment' => $p->comment,
                'receiver_name' => $p->relationLoaded('receiver') ? $p->receiver?->name : null,
                'proof_url' => ($p->proof_disk && $p->proof_path) ? PrivateStorage::temporaryUrl($p->proof_disk, $p->proof_path) : null,
                'proof_original_name' => $p->proof_original_name,
                'cancelled_at' => $p->cancelled_at?->toIso8601String(),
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
        ]) || $user->can('documents.view') || $user->can('documents.view_assigned') || $user->can('transactions.view');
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

    private function canValidate(User $user): bool
    {
        return $user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ACCOUNTANT,
        ]) || $user->can('documents.validate') || $user->can('transactions.validate');
    }

    private function canRecordPayment(User $user): bool
    {
        return $user->hasAnyRole([
            RolesAndPermissions::ROLE_DG,
            RolesAndPermissions::ROLE_ACCOUNTANT,
            RolesAndPermissions::ROLE_PROPERTY_MANAGER,
        ]) || $user->can('transactions.create') || $user->can('documents.validate');
    }
}
