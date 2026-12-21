<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Contract;
use App\Models\ContractTemplate;
use App\Models\FinancialAccount;
use App\Models\FinancialCategory;
use App\Models\Transaction;
use App\Models\User;
use App\Services\ContractPdfService;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class ContractController extends Controller
{
    use AuthorizesRequests;

    public function __construct(
        private readonly ContractPdfService $pdfService,
    ) {}

    public function templates(Request $request): JsonResponse
    {
        $query = ContractTemplate::query()->where('is_active', true);
        if ($locale = (string) $request->query('locale', '')) {
            $query->where('locale', $locale);
        }
        if ($type = (string) $request->query('type', '')) {
            $query->where('type', $type);
        }

        return response()->json([
            'data' => $query->orderBy('locale')->orderBy('name')->get([
                'id', 'code', 'type', 'name', 'locale', 'body_html', 'version',
            ]),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('viewAny', Contract::class);

        $query = Contract::query()->with([
            'property:id,reference,name',
            'client:id,reference,is_company,company_name,first_name,last_name',
            'project:id,reference,title',
            'template:id,name,type,locale',
        ]);

        if (! $actor->hasRole(RolesAndPermissions::ROLE_DG) && ! $actor->hasPermissionTo('contracts.view')) {
            $query->whereHas('project', function ($p) use ($actor): void {
                $p->where('project_manager_id', $actor->id)
                    ->orWhereHas('team', fn ($t) => $t->where('users.id', $actor->id));
            });
        }

        if ($request->boolean('archived')) {
            $query->onlyTrashed();
        }
        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($sub) use ($search): void {
                $sub->where('reference', 'like', "%{$search}%")
                    ->orWhere('title', 'like', "%{$search}%")
                    ->orWhere('dgi_reference', 'like', "%{$search}%");
            });
        }
        if ($type = (string) $request->query('type', '')) {
            $query->where('type', $type);
        }
        if ($status = (string) $request->query('status', '')) {
            $query->where('status', $status);
        }
        if ($propertyId = $request->query('property_id')) {
            $query->where('property_id', (int) $propertyId);
        }
        if ($clientId = $request->query('client_id')) {
            $query->where('client_id', (int) $clientId);
        }

        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);
        $paginator = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'data' => $paginator->getCollection()->map(fn (Contract $c) => $this->formatContract($c)),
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
        $this->authorize('create', Contract::class);

        $data = $request->validate([
            'template_id' => ['nullable', 'integer', 'exists:contract_templates,id'],
            'locale' => ['nullable', Rule::in(['fr', 'en'])],
            'type' => ['required', Rule::in(ContractTemplate::TYPES)],
            'title' => ['required', 'string', 'max:255'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'client_id' => ['nullable', 'integer', 'exists:clients,id'],
            'owner_id' => ['nullable', 'integer', 'exists:clients,id'],
            'guarantor_id' => ['nullable', 'integer', 'exists:clients,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'notice_period_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'rent_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'deposit_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'advance_months' => ['nullable', 'integer', 'min:0', 'max:60'],
            'commission_rate_bps' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'total_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'custom_body_html' => ['nullable', 'string'],
            'special_clauses' => ['nullable', 'string', 'max:5000'],
        ]);

        $contract = DB::transaction(function () use ($data, $actor): Contract {
            $reference = SequenceGenerator::next('contract');

            $contract = Contract::query()->create([
                'reference' => $reference,
                'template_id' => $data['template_id'] ?? null,
                'locale' => $data['locale'] ?? 'fr',
                'type' => $data['type'],
                'title' => $data['title'],
                'property_id' => $data['property_id'] ?? null,
                'client_id' => $data['client_id'] ?? null,
                'owner_id' => $data['owner_id'] ?? null,
                'guarantor_id' => $data['guarantor_id'] ?? null,
                'project_id' => $data['project_id'] ?? null,
                'start_date' => $data['start_date'] ?? null,
                'end_date' => $data['end_date'] ?? null,
                'notice_period_days' => (int) ($data['notice_period_days'] ?? 90),
                'rent_amount_xaf' => (int) ($data['rent_amount_xaf'] ?? 0),
                'deposit_amount_xaf' => (int) ($data['deposit_amount_xaf'] ?? 0),
                'advance_months' => (int) ($data['advance_months'] ?? 0),
                'commission_rate_bps' => $data['commission_rate_bps'] ?? null,
                'total_amount_xaf' => (int) ($data['total_amount_xaf'] ?? 0),
                'status' => 'draft',
                'custom_body_html' => $data['custom_body_html'] ?? null,
                'special_clauses' => $data['special_clauses'] ?? null,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            $this->pdfService->generate($contract);

            AuditLogger::log(
                'contract_created',
                "Contrat {$contract->reference} créé (brouillon)",
                $contract,
                $actor,
                ['reference' => $contract->reference],
                logName: 'contracts',
            );

            return $contract;
        });

        return response()->json($this->formatContract($contract->fresh([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ]), true), 201);
    }

    public function show(int $id): JsonResponse
    {
        $contract = Contract::withTrashed()->with([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ])->findOrFail($id);
        $this->authorize('view', $contract);

        return response()->json($this->formatContract($contract, true));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $contract = Contract::query()->findOrFail($id);
        $this->authorize('update', $contract);

        $data = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'client_id' => ['nullable', 'integer', 'exists:clients,id'],
            'owner_id' => ['nullable', 'integer', 'exists:clients,id'],
            'guarantor_id' => ['nullable', 'integer', 'exists:clients,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'notice_period_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'rent_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'deposit_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'advance_months' => ['nullable', 'integer', 'min:0', 'max:60'],
            'commission_rate_bps' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'total_amount_xaf' => ['nullable', 'integer', 'min:0'],
            'custom_body_html' => ['nullable', 'string'],
            'special_clauses' => ['nullable', 'string', 'max:5000'],
            'dgi_reference' => ['nullable', 'string', 'max:80'],
            'dgi_registered_at' => ['nullable', 'date'],
            'dgi_amount_xaf' => ['nullable', 'integer', 'min:0'],
        ]);

        $contract->fill($data);
        $contract->updated_by = $actor->id;
        $contract->save();

        $this->pdfService->generate($contract);

        AuditLogger::log(
            'contract_updated',
            "Contrat {$contract->reference} mis à jour",
            $contract,
            $actor,
            ['reference' => $contract->reference],
            logName: 'contracts',
        );

        return response()->json($this->formatContract($contract->fresh([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ]), true));
    }

    public function submitReview(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $contract = Contract::query()->findOrFail($id);
        $this->authorize('update', $contract);

        if ($contract->status !== 'draft') {
            return response()->json(['message' => 'Seul un brouillon peut être soumis à validation.'], 422);
        }

        $contract->status = 'in_review';
        $contract->updated_by = $actor->id;
        $contract->save();

        $this->pdfService->generate($contract);

        AuditLogger::log(
            'contract_submitted',
            "Contrat {$contract->reference} soumis à validation DG",
            $contract,
            $actor,
            logName: 'contracts',
        );

        return response()->json($this->formatContract($contract->fresh([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ]), true));
    }

    public function validateContract(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $contract = Contract::query()->findOrFail($id);
        $this->authorize('validate', $contract);

        if (! in_array($contract->status, ['draft', 'in_review'], true)) {
            return response()->json(['message' => 'Ce contrat ne peut plus être validé.'], 422);
        }

        $commissionBookedXaf = 0;

        DB::transaction(function () use ($contract, $actor, $request, &$commissionBookedXaf): void {
            $contract->status = 'validated';
            $contract->validated_at = now();
            $contract->validated_by = $actor->id;
            $contract->updated_by = $actor->id;
            $contract->save();

            // Enregistrement automatique de la commission en trésorerie (fonds propres DjoKhouse)
            $commissionBookedXaf = $this->bookContractCommission($contract, $actor, $request->integer('account_id') ?: null);
        });

        // Régénération officielle AVEC cachet et SANS filigrane (CA-04)
        $this->pdfService->generate($contract);

        AuditLogger::log(
            'contract_validated',
            "Contrat {$contract->reference} validé par la DG (PDF officiel cacheté)",
            $contract,
            $actor,
            ['commission_booked_xaf' => $commissionBookedXaf],
            logName: 'contracts',
        );

        $payload = $this->formatContract($contract->fresh([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ]), true);
        $payload['commission_booked_xaf'] = $commissionBookedXaf;

        return response()->json($payload);
    }

    /**
     * Crée automatiquement une écriture d'entrée (fonds propres) pour la commission du contrat validé.
     */
    private function bookContractCommission(Contract $contract, User $actor, ?int $accountId = null): int
    {
        if (! $contract->commission_rate_bps || $contract->commission_rate_bps <= 0) {
            return 0;
        }

        $isSale = in_array($contract->type, ['sale_mandate', 'sale_agreement'], true);
        $isManagement = $contract->type === 'management_mandate';
        if (! $isSale && ! $isManagement) {
            return 0;
        }

        $baseAmount = $isSale
            ? $contract->total_amount_xaf
            : ($contract->rent_amount_xaf > 0 ? $contract->rent_amount_xaf : $contract->total_amount_xaf);

        if ($baseAmount <= 0) {
            return 0;
        }

        $commissionXaf = intdiv($baseAmount * $contract->commission_rate_bps, 10000);
        if ($commissionXaf <= 0) {
            return 0;
        }

        $categoryCode = $isSale ? 'INC-FEE-SALE' : 'INC-FEE-MGT';
        $category = FinancialCategory::query()->where('code', $categoryCode)->first();

        // Idempotence : éviter tout doublon sur le même contrat
        $alreadyExists = Transaction::query()
            ->where('contract_id', $contract->id)
            ->where('type', 'income')
            ->when($category, fn ($q) => $q->where('category_id', $category->id))
            ->exists();
        if ($alreadyExists) {
            return 0;
        }

        $account = $accountId
            ? FinancialAccount::query()->where('is_active', true)->find($accountId)
            : null;
        $account ??= FinancialAccount::query()->where('is_active', true)->where('type', 'cash')->orderBy('id')->first()
            ?? FinancialAccount::query()->where('is_active', true)->orderBy('id')->first();

        if (! $account) {
            return 0;
        }

        $paymentMethod = match ($account->type) {
            'bank' => 'bank_transfer',
            'mobile_money' => str_contains(strtolower($account->name), 'orange') ? 'orange_money' : 'mtn_momo',
            default => 'cash',
        };

        $label = $isSale
            ? "Commission de vente — {$contract->reference} ({$contract->title})"
            : "Commission gestion locative — {$contract->reference} ({$contract->title})";

        $tx = Transaction::query()->create([
            'reference' => SequenceGenerator::next('transaction'),
            'type' => 'income',
            'account_id' => $account->id,
            'category_id' => $category?->id,
            'scope' => 'own',
            'owner_id' => $contract->owner_id,
            'project_id' => $contract->project_id,
            'property_id' => $contract->property_id,
            'client_id' => $contract->client_id,
            'contract_id' => $contract->id,
            'payment_method' => $paymentMethod,
            'payment_reference' => $contract->reference,
            'amount_xaf' => $commissionXaf,
            'transaction_date' => now()->toDateString(),
            'label' => $label,
            'notes' => 'Écriture générée automatiquement lors de la validation DG du contrat.',
            'status' => 'validated',
            'validated_by' => $actor->id,
            'validated_at' => now(),
            'created_by' => $actor->id,
            'updated_by' => $actor->id,
        ]);

        AuditLogger::log(
            'commission_booked',
            "Commission {$tx->reference} ({$commissionXaf} FCFA) enregistrée en caisse suite au contrat {$contract->reference}",
            $tx,
            $actor,
            ['contract_id' => $contract->id, 'amount_xaf' => $commissionXaf, 'account_id' => $account->id],
            logName: 'treasury',
        );

        return $commissionXaf;
    }

    public function regeneratePdf(int $id): JsonResponse
    {
        $contract = Contract::query()->findOrFail($id);
        $this->authorize('view', $contract);

        $this->pdfService->generate($contract);

        return response()->json($this->formatContract($contract->fresh([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ]), true));
    }

    public function uploadSignedScan(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $contract = Contract::query()->findOrFail($id);
        $this->authorize('update', $contract);

        $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:20480'],
        ]);

        $stored = PrivateStorage::store($request->file('file'), "contracts/{$contract->id}/signed");

        $contract->forceFill([
            'signed_scan_disk' => $stored['disk'],
            'signed_scan_path' => $stored['path'],
            'signed_scan_original_name' => $stored['original_name'],
            'status' => $contract->status === 'validated' ? 'active' : $contract->status,
            'updated_by' => $actor->id,
        ])->save();

        AuditLogger::log(
            'contract_signed_uploaded',
            "Scan signé déposé pour le contrat {$contract->reference}",
            $contract,
            $actor,
            logName: 'contracts',
        );

        return response()->json($this->formatContract($contract->fresh([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ]), true));
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $contract = Contract::query()->findOrFail($id);
        $this->authorize('archive', $contract);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $commissionReversedXaf = 0;

        DB::transaction(function () use ($contract, $data, $actor, &$commissionReversedXaf): void {
            $contract->archive($data['reason'], $actor);

            // Retirer automatiquement de la caisse toute commission générée par ce contrat
            $feeCategoryIds = FinancialCategory::query()
                ->whereIn('code', ['INC-FEE-SALE', 'INC-FEE-MGT'])
                ->pluck('id');

            $commissionTxs = Transaction::query()
                ->where('contract_id', $contract->id)
                ->where('type', 'income')
                ->when($feeCategoryIds->isNotEmpty(), fn ($q) => $q->whereIn('category_id', $feeCategoryIds))
                ->get();

            foreach ($commissionTxs as $tx) {
                $commissionReversedXaf += (int) $tx->amount_xaf;
                $tx->archive("Suppression du contrat {$contract->reference} : {$data['reason']}", $actor);

                AuditLogger::log(
                    'commission_reversed',
                    "Commission {$tx->reference} ({$tx->amount_xaf} FCFA) retirée de la caisse suite à la suppression du contrat {$contract->reference}",
                    $tx,
                    $actor,
                    ['contract_id' => $contract->id, 'amount_xaf' => $tx->amount_xaf],
                    logName: 'treasury',
                );
            }
        });

        AuditLogger::log(
            'contract_archived',
            "Contrat {$contract->reference} archivé",
            $contract,
            $actor,
            ['reason' => $data['reason'], 'commission_reversed_xaf' => $commissionReversedXaf],
            logName: 'contracts',
        );

        return response()->json([
            'message' => 'Contrat archivé avec succès.',
            'commission_reversed_xaf' => $commissionReversedXaf,
        ]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $contract = Contract::withTrashed()->findOrFail($id);
        $this->authorize('restore', $contract);

        DB::transaction(function () use ($contract, $actor): void {
            $contract->restoreArchive($actor);

            // Restaurer les commissions archivées liées à ce contrat
            $feeCategoryIds = FinancialCategory::query()
                ->whereIn('code', ['INC-FEE-SALE', 'INC-FEE-MGT'])
                ->pluck('id');

            $archivedTxs = Transaction::onlyTrashed()
                ->where('contract_id', $contract->id)
                ->where('type', 'income')
                ->when($feeCategoryIds->isNotEmpty(), fn ($q) => $q->whereIn('category_id', $feeCategoryIds))
                ->get();

            foreach ($archivedTxs as $tx) {
                $tx->restoreArchive($actor);
            }
        });

        AuditLogger::log(
            'contract_restored',
            "Contrat {$contract->reference} restauré",
            $contract,
            $actor,
            logName: 'contracts',
        );

        return response()->json($this->formatContract($contract->fresh([
            'property', 'client', 'owner', 'guarantor', 'project', 'template', 'validator',
        ]), true));
    }

    /**
     * @return array<string, mixed>
     */
    private function formatContract(Contract $c, bool $withPreview = false): array
    {
        $clientName = $c->client
            ? ($c->client->is_company
                ? ($c->client->company_name ?: $c->client->reference)
                : trim(($c->client->first_name ?? '').' '.($c->client->last_name ?? '')))
            : null;

        $payload = [
            'id' => $c->id,
            'reference' => $c->reference,
            'template_id' => $c->template_id,
            'template_name' => $c->template?->name,
            'locale' => $c->locale,
            'type' => $c->type,
            'title' => $c->title,
            'property_id' => $c->property_id,
            'property_name' => $c->property?->name,
            'property_reference' => $c->property?->reference,
            'client_id' => $c->client_id,
            'client_name' => $clientName,
            'owner_id' => $c->owner_id,
            'guarantor_id' => $c->guarantor_id,
            'project_id' => $c->project_id,
            'project_reference' => $c->project?->reference,
            'start_date' => $c->start_date?->toDateString(),
            'end_date' => $c->end_date?->toDateString(),
            'notice_period_days' => $c->notice_period_days,
            'rent_amount_xaf' => $c->rent_amount_xaf,
            'deposit_amount_xaf' => $c->deposit_amount_xaf,
            'advance_months' => $c->advance_months,
            'commission_rate_bps' => $c->commission_rate_bps,
            'total_amount_xaf' => $c->total_amount_xaf,
            'status' => $c->status,
            'is_stamped' => $c->isValidatedOrActive(),
            'validated_at' => $c->validated_at?->toIso8601String(),
            'validator_name' => $c->relationLoaded('validator') ? $c->validator?->name : null,
            'special_clauses' => $c->special_clauses,
            'dgi_reference' => $c->dgi_reference,
            'dgi_registered_at' => $c->dgi_registered_at?->toDateString(),
            'dgi_amount_xaf' => $c->dgi_amount_xaf,
            'pdf_url' => $c->pdf_path ? PrivateStorage::temporaryUrl($c->pdf_disk ?? 'local', $c->pdf_path) : null,
            'signed_scan_url' => $c->signed_scan_path ? PrivateStorage::temporaryUrl($c->signed_scan_disk ?? 'local', $c->signed_scan_path) : null,
            'signed_scan_original_name' => $c->signed_scan_original_name,
            'deleted_at' => $c->deleted_at?->toIso8601String(),
            'archive_reason' => $c->archive_reason,
            'created_at' => $c->created_at?->toIso8601String(),
        ];

        if ($withPreview) {
            $payload['rendered_preview_html'] = $this->pdfService->renderHtmlPreview($c);
        }

        return $payload;
    }
}
