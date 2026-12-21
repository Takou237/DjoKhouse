<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\FinancialAccount;
use App\Models\FinancialCategory;
use App\Models\Transaction;
use App\Models\User;
use App\Services\TreasuryTransferService;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class TreasuryController extends Controller
{
    public function __construct(
        private readonly TreasuryTransferService $transferService,
    ) {}

    // --- Comptes / Caisses ---
    public function accounts(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('accounts.view')
                || $actor->hasPermissionTo('transactions.view'),
            403
        );

        $accounts = FinancialAccount::query()->orderBy('type')->orderBy('name')->get();
        $totalBalance = 0;
        $data = $accounts->map(function (FinancialAccount $a) use (&$totalBalance): array {
            $balance = $a->currentBalanceXaf();
            $totalBalance += $balance;

            return [
                'id' => $a->id,
                'name' => $a->name,
                'type' => $a->type,
                'provider' => $a->provider,
                'account_number' => $a->account_number,
                'initial_balance_xaf' => $a->initial_balance_xaf,
                'current_balance_xaf' => $balance,
                'currency' => $a->currency,
                'is_active' => $a->is_active,
            ];
        });

        return response()->json([
            'data' => $data,
            'total_balance_xaf' => $totalBalance,
        ]);
    }

    public function storeAccount(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('accounts.create'), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'type' => ['required', Rule::in(FinancialAccount::TYPES)],
            'provider' => ['nullable', 'string', 'max:120'],
            'account_number' => ['nullable', 'string', 'max:120'],
            'initial_balance_xaf' => ['nullable', 'integer'],
        ]);

        $account = FinancialAccount::query()->create([
            'name' => $data['name'],
            'type' => $data['type'],
            'provider' => $data['provider'] ?? null,
            'account_number' => $data['account_number'] ?? null,
            'initial_balance_xaf' => (int) ($data['initial_balance_xaf'] ?? 0),
            'currency' => 'XAF',
            'is_active' => true,
        ]);

        AuditLogger::log('account_created', "Compte {$account->name} créé", $account, $actor, logName: 'treasury');

        return response()->json([
            'id' => $account->id,
            'name' => $account->name,
            'type' => $account->type,
            'current_balance_xaf' => $account->currentBalanceXaf(),
        ], 201);
    }

    // --- Catégories ---
    public function categories(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('categories.view')
                || $actor->hasPermissionTo('transactions.view')
                || $actor->hasPermissionTo('transactions.request_expense'),
            403
        );

        $query = FinancialCategory::query()->with('children')->whereNull('parent_id');
        if ($type = (string) $request->query('type', '')) {
            $query->where('type', $type);
        }

        $flat = FinancialCategory::query()->orderBy('type')->orderBy('name_fr');
        if ($type) {
            $flat->where('type', $type);
        }

        return response()->json([
            'tree' => $query->orderBy('type')->orderBy('name_fr')->get(),
            'data' => $flat->get(),
        ]);
    }

    public function storeCategory(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('categories.create'), 403);

        $data = $request->validate([
            'parent_id' => ['nullable', 'integer', 'exists:financial_categories,id'],
            'type' => ['required', Rule::in(FinancialCategory::TYPES)],
            'code' => ['nullable', 'string', 'max:40', 'unique:financial_categories,code'],
            'name_fr' => ['required', 'string', 'max:120'],
            'name_en' => ['required', 'string', 'max:120'],
            'requires_receipt' => ['nullable', 'boolean'],
            'is_deposit' => ['nullable', 'boolean'],
        ]);

        $cat = FinancialCategory::query()->create([
            'parent_id' => $data['parent_id'] ?? null,
            'type' => $data['type'],
            'code' => $data['code'] ?? null,
            'name_fr' => $data['name_fr'],
            'name_en' => $data['name_en'],
            'requires_receipt' => (bool) ($data['requires_receipt'] ?? false),
            'is_deposit' => (bool) ($data['is_deposit'] ?? false),
            'is_active' => true,
        ]);

        return response()->json($cat, 201);
    }

    // --- Journal des écritures ---
    public function transactions(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('transactions.view'), 403);

        $query = Transaction::query()->with([
            'account:id,name,type',
            'category:id,name_fr,name_en,type,code',
            'project:id,reference,title',
            'property:id,reference,name',
            'creator:id,name',
        ]);

        if ($request->boolean('archived')) {
            $query->onlyTrashed();
        }
        if ($type = (string) $request->query('type', '')) {
            $query->where('type', $type);
        }
        if ($scope = (string) $request->query('scope', '')) {
            $query->where('scope', $scope);
        }
        if ($accountId = $request->query('account_id')) {
            $query->where('account_id', (int) $accountId);
        }
        if ($categoryId = $request->query('category_id')) {
            $query->where('category_id', (int) $categoryId);
        }
        if ($projectId = $request->query('project_id')) {
            $query->where('project_id', (int) $projectId);
        }
        if ($from = (string) $request->query('from', '')) {
            $query->whereDate('transaction_date', '>=', $from);
        }
        if ($to = (string) $request->query('to', '')) {
            $query->whereDate('transaction_date', '<=', $to);
        }
        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($sub) use ($search): void {
                $sub->where('reference', 'like', "%{$search}%")
                    ->orWhere('label', 'like', "%{$search}%")
                    ->orWhere('payment_reference', 'like', "%{$search}%");
            });
        }

        // Totaux CA & charges (CA-05 : virements internes EXCLUS)
        $totalsBase = (clone $query)->where('status', 'validated');
        $totalIncome = (int) (clone $totalsBase)->where('type', 'income')->sum('amount_xaf');
        $totalExpense = (int) (clone $totalsBase)->where('type', 'expense')->sum('amount_xaf');

        $perPage = min(max((int) $request->query('per_page', 30), 1), 100);
        $paginator = $query->orderByDesc('transaction_date')->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'data' => $paginator->getCollection()->map(fn (Transaction $t) => $this->formatTransaction($t)),
            'totals' => [
                'income_xaf' => $totalIncome,
                'expense_xaf' => $totalExpense,
                'net_xaf' => $totalIncome - $totalExpense,
            ],
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function storeTransaction(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $data = $request->validate([
            'type' => ['required', Rule::in(['income', 'expense'])],
            'account_id' => ['required', 'integer', 'exists:financial_accounts,id'],
            'category_id' => ['required', 'integer', 'exists:financial_categories,id'],
            'scope' => ['nullable', Rule::in(Transaction::SCOPES)],
            'owner_id' => ['nullable', 'integer', 'exists:clients,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'property_id' => ['nullable', 'integer', 'exists:properties,id'],
            'client_id' => ['nullable', 'integer', 'exists:clients,id'],
            'contract_id' => ['nullable', 'integer', 'exists:contracts,id'],
            'payment_method' => ['required', Rule::in(Transaction::PAYMENT_METHODS)],
            'payment_reference' => ['nullable', 'string', 'max:120'],
            'amount_xaf' => ['required', 'integer', 'min:1'],
            'transaction_date' => ['required', 'date'],
            'label' => ['required', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'receipt' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:15360'],
        ]);

        // RBAC conforme Table 1
        $canFullCreate = $actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('transactions.create');
        $canRent = $actor->hasPermissionTo('transactions.create_rent') && $data['type'] === 'income';
        $canRequestExpense = $actor->hasPermissionTo('transactions.request_expense') && $data['type'] === 'expense';
        abort_unless($canFullCreate || $canRent || $canRequestExpense, 403);

        // RG-07 : pièce justificative obligatoire si la catégorie l'exige
        $category = FinancialCategory::query()->findOrFail((int) $data['category_id']);
        if ($category->requires_receipt && ! $request->hasFile('receipt')) {
            return response()->json([
                'message' => "Pièce justificative obligatoire pour la catégorie « {$category->name_fr} » (RG-07).",
            ], 422);
        }

        $receiptDisk = null;
        $receiptPath = null;
        $receiptOriginal = null;
        if ($request->hasFile('receipt')) {
            $stored = PrivateStorage::store($request->file('receipt'), 'treasury/receipts');
            $receiptDisk = $stored['disk'];
            $receiptPath = $stored['path'];
            $receiptOriginal = $stored['original_name'];
        }

        $status = $canFullCreate ? 'validated' : 'pending';
        $tx = Transaction::query()->create([
            'reference' => SequenceGenerator::next('transaction'),
            'type' => $data['type'],
            'account_id' => (int) $data['account_id'],
            'category_id' => $category->id,
            'scope' => $data['scope'] ?? 'own',
            'owner_id' => $data['owner_id'] ?? null,
            'project_id' => $data['project_id'] ?? null,
            'property_id' => $data['property_id'] ?? null,
            'client_id' => $data['client_id'] ?? null,
            'contract_id' => $data['contract_id'] ?? null,
            'payment_method' => $data['payment_method'],
            'payment_reference' => $data['payment_reference'] ?? null,
            'amount_xaf' => (int) $data['amount_xaf'],
            'transaction_date' => $data['transaction_date'],
            'label' => $data['label'],
            'notes' => $data['notes'] ?? null,
            'receipt_disk' => $receiptDisk,
            'receipt_path' => $receiptPath,
            'receipt_original_name' => $receiptOriginal,
            'status' => $status,
            'validated_by' => $status === 'validated' ? $actor->id : null,
            'validated_at' => $status === 'validated' ? now() : null,
            'created_by' => $actor->id,
            'updated_by' => $actor->id,
        ]);

        AuditLogger::log(
            'transaction_created',
            "Écriture {$tx->reference} ({$tx->type} {$tx->amount_xaf} XAF)",
            $tx,
            $actor,
            ['reference' => $tx->reference, 'status' => $status],
            logName: 'treasury',
        );

        return response()->json($this->formatTransaction($tx->fresh(['account', 'category', 'project', 'property', 'creator'])), 201);
    }

    public function transfer(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('transactions.create'), 403);

        $data = $request->validate([
            'from_account_id' => ['required', 'integer', 'exists:financial_accounts,id'],
            'to_account_id' => ['required', 'integer', 'exists:financial_accounts,id', 'different:from_account_id'],
            'amount_xaf' => ['required', 'integer', 'min:1'],
            'transaction_date' => ['required', 'date'],
            'label' => ['required', 'string', 'max:255'],
            'payment_method' => ['nullable', Rule::in(Transaction::PAYMENT_METHODS)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $from = FinancialAccount::query()->findOrFail((int) $data['from_account_id']);
        $to = FinancialAccount::query()->findOrFail((int) $data['to_account_id']);

        $result = $this->transferService->transfer(
            $from,
            $to,
            (int) $data['amount_xaf'],
            $data['transaction_date'],
            $data['label'],
            $actor,
            $data['payment_method'] ?? 'bank_transfer',
            $data['notes'] ?? null,
        );

        return response()->json([
            'group_id' => $result['group_id'],
            'out' => $this->formatTransaction($result['out']->fresh(['account', 'creator'])),
            'in' => $this->formatTransaction($result['in']->fresh(['account', 'creator'])),
        ], 201);
    }

    public function validateTransaction(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('transactions.validate'), 403);

        $tx = Transaction::query()->findOrFail($id);
        $tx->forceFill([
            'status' => 'validated',
            'validated_by' => $actor->id,
            'validated_at' => now(),
            'updated_by' => $actor->id,
        ])->save();

        AuditLogger::log('transaction_validated', "Écriture {$tx->reference} validée", $tx, $actor, logName: 'treasury');

        return response()->json($this->formatTransaction($tx->fresh(['account', 'category', 'project', 'property', 'creator'])));
    }

    public function archiveTransaction(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('transactions.archive'), 403);

        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']]);
        $tx = Transaction::query()->findOrFail($id);
        $tx->archive($data['reason'], $actor);

        AuditLogger::log('transaction_archived', "Écriture {$tx->reference} archivée", $tx, $actor, ['reason' => $data['reason']], logName: 'treasury');

        return response()->json(['message' => 'Écriture archivée.']);
    }

    // --- Bilan par catégorie (CA-05 : hors virements internes) ---
    public function report(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->hasRole(RolesAndPermissions::ROLE_DG) || $actor->hasPermissionTo('transactions.view'), 403);

        $query = Transaction::query()
            ->where('status', 'validated')
            ->whereIn('type', ['income', 'expense']);

        if ($from = (string) $request->query('from', '')) {
            $query->whereDate('transaction_date', '>=', $from);
        }
        if ($to = (string) $request->query('to', '')) {
            $query->whereDate('transaction_date', '<=', $to);
        }
        if ($scope = (string) $request->query('scope', '')) {
            $query->where('scope', $scope);
        }

        $grouped = $query
            ->selectRaw('category_id, type, SUM(amount_xaf) as total_xaf, COUNT(*) as count_tx')
            ->groupBy('category_id', 'type')
            ->get();

        $categories = FinancialCategory::query()->get()->keyBy('id');

        $rows = $grouped->map(function ($row) use ($categories): array {
            $cat = $categories->get($row->category_id);

            return [
                'category_id' => $row->category_id,
                'code' => $cat?->code,
                'name_fr' => $cat?->name_fr ?? 'Non catégorisé',
                'name_en' => $cat?->name_en ?? 'Uncategorized',
                'type' => $row->type,
                'total_xaf' => (int) $row->total_xaf,
                'count' => (int) $row->count_tx,
            ];
        })->values();

        $totalIncome = (int) $rows->where('type', 'income')->sum('total_xaf');
        $totalExpense = (int) $rows->where('type', 'expense')->sum('total_xaf');

        return response()->json([
            'rows' => $rows,
            'totals' => [
                'income_xaf' => $totalIncome,
                'expense_xaf' => $totalExpense,
                'net_xaf' => $totalIncome - $totalExpense,
            ],
        ]);
    }

    public function exportReportCsv(Request $request): StreamedResponse
    {
        $report = $this->report($request)->getData(true);

        return response()->streamDownload(function () use ($report): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }
            fputcsv($handle, ['Type', 'Code', 'Catégorie (FR)', 'Category (EN)', 'Nombre', 'Total (XAF)'], ';');
            foreach ($report['rows'] as $row) {
                fputcsv($handle, [
                    $row['type'],
                    $row['code'] ?? '',
                    $row['name_fr'],
                    $row['name_en'],
                    $row['count'],
                    $row['total_xaf'],
                ], ';');
            }
            fclose($handle);
        }, 'djokhouse-bilan-categories.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatTransaction(Transaction $t): array
    {
        return [
            'id' => $t->id,
            'reference' => $t->reference,
            'type' => $t->type,
            'transfer_group_id' => $t->transfer_group_id,
            'account_id' => $t->account_id,
            'account_name' => $t->account?->name,
            'category_id' => $t->category_id,
            'category_name_fr' => $t->category?->name_fr,
            'category_name_en' => $t->category?->name_en,
            'scope' => $t->scope,
            'project_id' => $t->project_id,
            'project_reference' => $t->project?->reference,
            'property_id' => $t->property_id,
            'property_name' => $t->property?->name,
            'payment_method' => $t->payment_method,
            'payment_reference' => $t->payment_reference,
            'amount_xaf' => $t->amount_xaf,
            'transaction_date' => $t->transaction_date?->toDateString(),
            'label' => $t->label,
            'notes' => $t->notes,
            'receipt_url' => $t->receipt_path ? PrivateStorage::temporaryUrl($t->receipt_disk ?? 'local', $t->receipt_path) : null,
            'receipt_original_name' => $t->receipt_original_name,
            'status' => $t->status,
            'creator_name' => $t->relationLoaded('creator') ? $t->creator?->name : null,
            'deleted_at' => $t->deleted_at?->toIso8601String(),
        ];
    }
}
