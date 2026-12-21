<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Contract;
use App\Models\FinancialAccount;
use App\Models\FinancialCategory;
use App\Models\OwnerStatement;
use App\Models\Transaction;
use App\Models\User;
use App\Services\OwnerStatementPdfService;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use App\Support\SequenceGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;

final class OwnerStatementController extends Controller
{
    public function __construct(
        private readonly OwnerStatementPdfService $pdfService,
    ) {}

    public function balances(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('mandants.view'),
            403,
        );

        // Propriétaires ayant au moins une écriture mandant, un mandat de gestion, ou catégorie owner
        $ownerIdsFromTx = Transaction::query()
            ->where('scope', 'mandant')
            ->whereNotNull('owner_id')
            ->distinct()
            ->pluck('owner_id');

        $ownerIdsFromContracts = Contract::query()
            ->where('type', 'management_mandate')
            ->whereNotNull('owner_id')
            ->distinct()
            ->pluck('owner_id');

        $owners = Client::query()
            ->whereIn('id', $ownerIdsFromTx->merge($ownerIdsFromContracts)->unique()->values())
            ->orWhereJsonContains('categories', 'owner')
            ->orderBy('last_name')
            ->orderBy('company_name')
            ->get();

        $payoutCategoryId = FinancialCategory::query()->where('code', 'EXP-MND')->value('id');

        $balances = $owners->map(function (Client $owner) use ($payoutCategoryId): array {
            $txs = Transaction::query()
                ->where('scope', 'mandant')
                ->where('owner_id', $owner->id)
                ->where('status', 'validated')
                ->get();

            $grossRent = (int) $txs->where('type', 'income')->sum('amount_xaf');
            $payouts = (int) $txs
                ->where('type', 'expense')
                ->when($payoutCategoryId, fn ($c) => $c->where('category_id', $payoutCategoryId))
                ->sum('amount_xaf');
            $expenses = (int) $txs
                ->where('type', 'expense')
                ->when($payoutCategoryId, fn ($c) => $c->where('category_id', '!=', $payoutCategoryId))
                ->sum('amount_xaf');

            $mandate = Contract::query()
                ->where('owner_id', $owner->id)
                ->where('type', 'management_mandate')
                ->whereIn('status', ['validated', 'active'])
                ->latest('id')
                ->first();

            $feeBps = (int) ($mandate?->commission_rate_bps ?? 1000);
            $estimatedFee = intdiv($grossRent * $feeBps, 10000);
            $alreadyPaidStatements = (int) OwnerStatement::query()
                ->where('owner_id', $owner->id)
                ->where('status', 'paid')
                ->sum('net_payable_xaf');

            $netBalance = $grossRent - $estimatedFee - $expenses - $payouts;

            return [
                'owner_id' => $owner->id,
                'owner_name' => $owner->display_name,
                'phone' => $owner->phone,
                'email' => $owner->email,
                'gross_rent_collected_xaf' => $grossRent,
                'management_fee_bps' => $feeBps,
                'estimated_fee_xaf' => $estimatedFee,
                'expenses_xaf' => $expenses,
                'payouts_xaf' => $payouts,
                'paid_statements_xaf' => $alreadyPaidStatements,
                'net_balance_xaf' => $netBalance,
            ];
        })->values();

        return response()->json([
            'data' => $balances,
            'totals' => [
                'gross_rent_xaf' => (int) $balances->sum('gross_rent_collected_xaf'),
                'expenses_xaf' => (int) $balances->sum('expenses_xaf'),
                'payouts_xaf' => (int) $balances->sum('payouts_xaf'),
                'net_balance_xaf' => (int) $balances->sum('net_balance_xaf'),
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('mandants.view'),
            403,
        );

        $query = OwnerStatement::query()->with(['owner', 'creator:id,name', 'validator:id,name']);

        if ($request->boolean('with_archived')) {
            $query->withTrashed();
        }
        if ($ownerId = $request->integer('owner_id')) {
            $query->where('owner_id', $ownerId);
        }
        if ($status = (string) $request->query('status', '')) {
            $query->where('status', $status);
        }

        $items = $query->orderByDesc('period_end')->orderByDesc('id')->get();

        return response()->json([
            'data' => $items->map(fn (OwnerStatement $s): array => $this->format($s))->values(),
        ]);
    }

    public function preview(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('mandants.view'),
            403,
        );

        $data = $request->validate([
            'owner_id' => ['required', 'integer', 'exists:clients,id'],
            'period_start' => ['required', 'date'],
            'period_end' => ['required', 'date', 'after_or_equal:period_start'],
            'management_fee_bps' => ['nullable', 'integer', 'min:0', 'max:5000'],
            'withholdings_xaf' => ['nullable', 'integer', 'min:0'],
        ]);

        return response()->json($this->computePeriod(
            (int) $data['owner_id'],
            $data['period_start'],
            $data['period_end'],
            isset($data['management_fee_bps']) ? (int) $data['management_fee_bps'] : null,
            (int) ($data['withholdings_xaf'] ?? 0),
        ));
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('mandants.create'),
            403,
        );

        $data = $request->validate([
            'owner_id' => ['required', 'integer', 'exists:clients,id'],
            'period_start' => ['required', 'date'],
            'period_end' => ['required', 'date', 'after_or_equal:period_start'],
            'period_label' => ['nullable', 'string', 'max:60'],
            'locale' => ['nullable', Rule::in(['fr', 'en'])],
            'management_fee_bps' => ['nullable', 'integer', 'min:0', 'max:5000'],
            'withholdings_xaf' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $calc = $this->computePeriod(
            (int) $data['owner_id'],
            $data['period_start'],
            $data['period_end'],
            isset($data['management_fee_bps']) ? (int) $data['management_fee_bps'] : null,
            (int) ($data['withholdings_xaf'] ?? 0),
        );

        $statement = OwnerStatement::query()->create([
            'reference' => SequenceGenerator::next('owner_statement'),
            'owner_id' => (int) $data['owner_id'],
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
            'period_label' => $data['period_label'] ?? substr($data['period_start'], 0, 7),
            'locale' => $data['locale'] ?? 'fr',
            'gross_rent_collected_xaf' => $calc['gross_rent_collected_xaf'],
            'management_fee_bps' => $calc['management_fee_bps'],
            'management_fee_xaf' => $calc['management_fee_xaf'],
            'expenses_deducted_xaf' => $calc['expenses_deducted_xaf'],
            'withholdings_xaf' => $calc['withholdings_xaf'],
            'net_payable_xaf' => $calc['net_payable_xaf'],
            'lines' => $calc['lines'],
            'status' => 'draft',
            'notes' => $data['notes'] ?? null,
            'created_by' => $actor->id,
        ]);

        $this->pdfService->generate($statement);

        AuditLogger::log(
            'crg_created',
            "Création CRG {$statement->reference}",
            $statement,
            $actor,
            ['net_payable_xaf' => $statement->net_payable_xaf],
            $request,
            'mandants',
        );

        return response()->json(
            $this->format($statement->fresh(['owner', 'creator:id,name', 'validator:id,name']) ?? $statement),
            201,
        );
    }

    public function validateStatement(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('mandants.validate'),
            403,
        );

        $statement = OwnerStatement::query()->with('owner')->findOrFail($id);
        abort_if($statement->status !== 'draft', 422, 'Seul un CRG brouillon peut être validé.');

        $accountId = $request->integer('account_id') ?: null;

        DB::transaction(function () use ($statement, $actor, $accountId): void {
            $commissionTxId = $statement->commission_transaction_id;

            if ($statement->management_fee_xaf > 0 && ! $commissionTxId) {
                $account = $accountId
                    ? FinancialAccount::query()->findOrFail($accountId)
                    : FinancialAccount::query()->where('is_active', true)->orderBy('id')->firstOrFail();

                $feeCategory = FinancialCategory::query()->where('code', 'INC-FEE-MGT')->first();

                $commissionTx = Transaction::query()->create([
                    'reference' => SequenceGenerator::next('transaction'),
                    'type' => 'income',
                    'account_id' => $account->id,
                    'category_id' => $feeCategory?->id,
                    'scope' => 'own',
                    'owner_id' => $statement->owner_id,
                    'payment_method' => $account->type === 'bank' ? 'bank_transfer' : 'cash',
                    'amount_xaf' => $statement->management_fee_xaf,
                    'transaction_date' => now('UTC')->toDateString(),
                    'label' => "Honoraires gestion CRG {$statement->reference}",
                    'status' => 'validated',
                    'validated_by' => $actor->id,
                    'validated_at' => now('UTC'),
                    'created_by' => $actor->id,
                ]);
                $commissionTxId = $commissionTx->id;
            }

            $statement->forceFill([
                'status' => 'validated',
                'commission_transaction_id' => $commissionTxId,
                'validated_by' => $actor->id,
                'validated_at' => now('UTC'),
            ])->save();
        });

        $this->pdfService->generate($statement->fresh(['owner']) ?? $statement);

        AuditLogger::log(
            'crg_validated',
            "Validation DG CRG {$statement->reference}",
            $statement,
            $actor,
            ['management_fee_xaf' => $statement->management_fee_xaf],
            $request,
            'mandants',
        );

        return response()->json(
            $this->format($statement->fresh(['owner', 'creator:id,name', 'validator:id,name']) ?? $statement),
        );
    }

    public function payStatement(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('mandants.validate'),
            403,
        );

        $data = $request->validate([
            'account_id' => ['nullable', 'integer', 'exists:financial_accounts,id'],
            'payment_method' => ['nullable', Rule::in(Transaction::PAYMENT_METHODS)],
            'payment_reference' => ['nullable', 'string', 'max:120'],
        ]);

        $statement = OwnerStatement::query()->with('owner')->findOrFail($id);
        abort_if($statement->status !== 'validated', 422, 'Le CRG doit être validé avant le reversement.');

        DB::transaction(function () use ($statement, $actor, $data): void {
            $payoutTxId = $statement->payout_transaction_id;

            if ($statement->net_payable_xaf > 0 && ! $payoutTxId) {
                $account = isset($data['account_id'])
                    ? FinancialAccount::query()->findOrFail((int) $data['account_id'])
                    : FinancialAccount::query()->where('is_active', true)->orderBy('id')->firstOrFail();

                $payoutCategory = FinancialCategory::query()->where('code', 'EXP-MND')->first();

                $payoutTx = Transaction::query()->create([
                    'reference' => SequenceGenerator::next('transaction'),
                    'type' => 'expense',
                    'account_id' => $account->id,
                    'category_id' => $payoutCategory?->id,
                    'scope' => 'mandant',
                    'owner_id' => $statement->owner_id,
                    'payment_method' => $data['payment_method'] ?? ($account->type === 'bank' ? 'bank_transfer' : 'cash'),
                    'payment_reference' => $data['payment_reference'] ?? null,
                    'amount_xaf' => $statement->net_payable_xaf,
                    'transaction_date' => now('UTC')->toDateString(),
                    'label' => "Reversement mandant CRG {$statement->reference}",
                    'status' => 'validated',
                    'validated_by' => $actor->id,
                    'validated_at' => now('UTC'),
                    'created_by' => $actor->id,
                ]);
                $payoutTxId = $payoutTx->id;
            }

            $statement->forceFill([
                'status' => 'paid',
                'payout_transaction_id' => $payoutTxId,
                'paid_at' => now('UTC'),
            ])->save();
        });

        $this->pdfService->generate($statement->fresh(['owner']) ?? $statement);

        AuditLogger::log(
            'crg_paid',
            "Paiement reversement CRG {$statement->reference}",
            $statement,
            $actor,
            ['net_payable_xaf' => $statement->net_payable_xaf],
            $request,
            'mandants',
        );

        return response()->json(
            $this->format($statement->fresh(['owner', 'creator:id,name', 'validator:id,name']) ?? $statement),
        );
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless(
            $actor->hasRole(RolesAndPermissions::ROLE_DG)
                || $actor->hasPermissionTo('mandants.update'),
            403,
        );

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $statement = OwnerStatement::query()->findOrFail($id);
        $statement->archive($data['reason'], $actor);

        return response()->json(['message' => 'CRG archivé.']);
    }

    /**
     * @return array{
     *     gross_rent_collected_xaf: int,
     *     management_fee_bps: int,
     *     management_fee_xaf: int,
     *     expenses_deducted_xaf: int,
     *     withholdings_xaf: int,
     *     net_payable_xaf: int,
     *     lines: list<array<string, mixed>>
     * }
     */
    private function computePeriod(
        int $ownerId,
        string $periodStart,
        string $periodEnd,
        ?int $feeBpsOverride = null,
        int $withholdingsXaf = 0,
    ): array {
        $payoutCategoryId = FinancialCategory::query()->where('code', 'EXP-MND')->value('id');

        $txs = Transaction::query()
            ->where('scope', 'mandant')
            ->where('owner_id', $ownerId)
            ->where('status', 'validated')
            ->whereBetween('transaction_date', [$periodStart, $periodEnd])
            ->when($payoutCategoryId, fn ($q) => $q->where(fn ($sub) => $sub->whereNull('category_id')->orWhere('category_id', '!=', $payoutCategoryId)))
            ->orderBy('transaction_date')
            ->orderBy('id')
            ->get();

        $grossRent = (int) $txs->where('type', 'income')->sum('amount_xaf');
        $expenses = (int) $txs->where('type', 'expense')->sum('amount_xaf');

        $feeBps = $feeBpsOverride;
        if ($feeBps === null) {
            $mandate = Contract::query()
                ->where('owner_id', $ownerId)
                ->where('type', 'management_mandate')
                ->whereIn('status', ['validated', 'active'])
                ->latest('id')
                ->first();
            $feeBps = (int) ($mandate?->commission_rate_bps ?? 1000);
        }

        $feeXaf = intdiv($grossRent * $feeBps, 10000);
        $netPayable = $grossRent - $feeXaf - $expenses - $withholdingsXaf;

        $lines = $txs->map(fn (Transaction $t): array => [
            'transaction_id' => $t->id,
            'reference' => $t->reference,
            'date' => $t->transaction_date?->format('Y-m-d'),
            'label' => $t->label,
            'type' => $t->type,
            'amount_xaf' => $t->amount_xaf,
        ])->values()->all();

        return [
            'gross_rent_collected_xaf' => $grossRent,
            'management_fee_bps' => $feeBps,
            'management_fee_xaf' => $feeXaf,
            'expenses_deducted_xaf' => $expenses,
            'withholdings_xaf' => $withholdingsXaf,
            'net_payable_xaf' => $netPayable,
            'lines' => $lines,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function format(OwnerStatement $s): array
    {
        $pdfUrl = null;
        if ($s->pdf_path) {
            $pdfUrl = URL::temporarySignedRoute('api.v1.files.download', now()->addMinutes(30), [
                'disk' => $s->pdf_disk ?? 'local',
                'path' => base64_encode($s->pdf_path),
            ]);
        }

        return [
            'id' => $s->id,
            'reference' => $s->reference,
            'owner_id' => $s->owner_id,
            'owner_name' => $s->relationLoaded('owner') ? $s->owner?->display_name : null,
            'period_start' => $s->period_start?->format('Y-m-d'),
            'period_end' => $s->period_end?->format('Y-m-d'),
            'period_label' => $s->period_label,
            'locale' => $s->locale,
            'gross_rent_collected_xaf' => $s->gross_rent_collected_xaf,
            'management_fee_bps' => $s->management_fee_bps,
            'management_fee_xaf' => $s->management_fee_xaf,
            'expenses_deducted_xaf' => $s->expenses_deducted_xaf,
            'withholdings_xaf' => $s->withholdings_xaf,
            'net_payable_xaf' => $s->net_payable_xaf,
            'lines' => $s->lines ?? [],
            'status' => $s->status,
            'pdf_url' => $pdfUrl,
            'commission_transaction_id' => $s->commission_transaction_id,
            'payout_transaction_id' => $s->payout_transaction_id,
            'creator_name' => $s->relationLoaded('creator') ? $s->creator?->name : null,
            'validator_name' => $s->relationLoaded('validator') ? $s->validator?->name : null,
            'validated_at' => $s->validated_at?->toIso8601String(),
            'paid_at' => $s->paid_at?->toIso8601String(),
            'notes' => $s->notes,
            'deleted_at' => $s->deleted_at?->toIso8601String(),
            'created_at' => $s->created_at?->toIso8601String(),
        ];
    }
}
