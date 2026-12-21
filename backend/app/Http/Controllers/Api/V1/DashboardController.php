<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Contract;
use App\Models\FinancialAccount;
use App\Models\FinancialCategory;
use App\Models\Project;
use App\Models\Property;
use App\Models\Transaction;
use App\Models\User;
use App\Support\RolesAndPermissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

final class DashboardController extends Controller
{
    public function kpis(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $isDg = $actor->hasRole(RolesAndPermissions::ROLE_DG);

        $canFinance = $isDg || $actor->hasPermissionTo('transactions.view') || $actor->hasPermissionTo('accounts.view');
        $canProperties = $isDg || $actor->hasPermissionTo('properties.view') || $actor->hasPermissionTo('properties.view_assigned');
        $canProjects = $isDg || $actor->hasPermissionTo('projects.view') || $actor->hasPermissionTo('projects.view_assigned');
        $canContracts = $isDg || $actor->hasPermissionTo('contracts.view') || $actor->hasPermissionTo('contracts.view_assigned');
        $canClients = $isDg || $actor->hasPermissionTo('clients.view') || $actor->hasPermissionTo('clients.view_assigned');

        $scopeSignature = sprintf(
            '%d%d%d%d%d',
            (int) $canFinance,
            (int) $canProperties,
            (int) $canProjects,
            (int) $canContracts,
            (int) $canClients,
        );
        $cacheKey = sprintf('dashboard.kpis.v1.u%d.s%s', $actor->id, $scopeSignature);
        $cacheTtl = (int) config('djokhouse.dashboard_cache_ttl_seconds', 60);

        $compute = function () use ($actor, $isDg, $canFinance, $canProperties, $canProjects, $canContracts, $canClients): array {

            // Patrimoine
            $totalProperties = 0;
            $rentedProperties = 0;
            $occupancyRate = 0.0;
            if ($canProperties) {
                $totalProperties = Property::query()->count();
                $rentedProperties = Property::query()->where('status', 'rented')->count();
                $occupancyRate = $totalProperties > 0 ? round(($rentedProperties / $totalProperties) * 100, 1) : 0.0;
            }

            // Clients
            $totalClients = $canClients ? Client::query()->count() : 0;

            // Projets (respecte CA-01 pour chef_projet)
            $projectsInProgress = 0;
            $projectsCompleted = 0;
            $projectsTotal = 0;
            if ($canProjects) {
                $pQuery = Project::query();
                if (! $isDg && ! $actor->hasPermissionTo('projects.view')) {
                    $pQuery->where(function ($sub) use ($actor): void {
                        $sub->where('project_manager_id', $actor->id)
                            ->orWhereHas('team', fn ($t) => $t->where('users.id', $actor->id));
                    });
                }
                $projectsTotal = (clone $pQuery)->count();
                $projectsInProgress = (clone $pQuery)->whereIn('status', ['approved', 'in_progress'])->count();
                $projectsCompleted = (clone $pQuery)->where('status', 'completed')->count();
            }

            // Contrats arrivant à échéance (30 / 60 / 90 jours)
            $expiringContracts = [];
            $expiringCounts = ['d30' => 0, 'd60' => 0, 'd90' => 0];
            if ($canContracts) {
                $today = now()->toDateString();
                $d30 = now()->addDays(30)->toDateString();
                $d60 = now()->addDays(60)->toDateString();
                $d90 = now()->addDays(90)->toDateString();

                $cBase = Contract::query()->whereIn('status', ['validated', 'active'])->whereNotNull('end_date');
                if (! $isDg && ! $actor->hasPermissionTo('contracts.view')) {
                    $cBase->whereHas('project', function ($p) use ($actor): void {
                        $p->where('project_manager_id', $actor->id)
                            ->orWhereHas('team', fn ($t) => $t->where('users.id', $actor->id));
                    });
                }

                $expiringCounts = [
                    'd30' => (clone $cBase)->whereBetween('end_date', [$today, $d30])->count(),
                    'd60' => (clone $cBase)->whereBetween('end_date', [$today, $d60])->count(),
                    'd90' => (clone $cBase)->whereBetween('end_date', [$today, $d90])->count(),
                ];

                $expiringContracts = (clone $cBase)
                    ->with(['client:id,reference,is_company,company_name,first_name,last_name', 'property:id,name'])
                    ->whereBetween('end_date', [$today, $d90])
                    ->orderBy('end_date')
                    ->limit(6)
                    ->get()
                    ->map(fn (Contract $c) => [
                        'id' => $c->id,
                        'reference' => $c->reference,
                        'title' => $c->title,
                        'end_date' => $c->end_date?->toDateString(),
                        'property_name' => $c->property?->name,
                        'client_name' => $c->client
                            ? ($c->client->is_company
                                ? ($c->client->company_name ?: $c->client->reference)
                                : trim(($c->client->first_name ?? '').' '.($c->client->last_name ?? '')))
                            : null,
                    ])
                    ->values()
                    ->all();
            }

            // Trésorerie (uniquement si autorisé finance)
            $totalBalanceXaf = 0;
            $monthlyCashflow = [];
            $categoryBreakdown = [];
            $incomeTotal = 0;
            $expenseTotal = 0;
            $accountsSummary = [];

            if ($canFinance) {
                $accounts = FinancialAccount::query()->orderBy('type')->orderBy('name')->get();
                foreach ($accounts as $acc) {
                    $bal = $acc->currentBalanceXaf();
                    $totalBalanceXaf += $bal;
                    $accountsSummary[] = [
                        'id' => $acc->id,
                        'name' => $acc->name,
                        'type' => $acc->type,
                        'balance_xaf' => $bal,
                    ];
                }

                $validTx = Transaction::query()
                    ->where('status', 'validated')
                    ->whereIn('type', ['income', 'expense']);

                $incomeTotal = (int) (clone $validTx)->where('type', 'income')->sum('amount_xaf');
                $expenseTotal = (int) (clone $validTx)->where('type', 'expense')->sum('amount_xaf');

                // 6 derniers mois
                for ($i = 5; $i >= 0; $i--) {
                    $monthDate = now()->subMonths($i);
                    $ym = $monthDate->format('Y-m');
                    $monthStart = $monthDate->copy()->startOfMonth()->toDateString();
                    $monthEnd = $monthDate->copy()->endOfMonth()->toDateString();

                    $inc = (int) Transaction::query()
                        ->where('status', 'validated')
                        ->where('type', 'income')
                        ->whereBetween('transaction_date', [$monthStart, $monthEnd])
                        ->sum('amount_xaf');
                    $exp = (int) Transaction::query()
                        ->where('status', 'validated')
                        ->where('type', 'expense')
                        ->whereBetween('transaction_date', [$monthStart, $monthEnd])
                        ->sum('amount_xaf');

                    $monthlyCashflow[] = [
                        'month' => $ym,
                        'label' => $monthDate->translatedFormat('M Y'),
                        'income_xaf' => $inc,
                        'expense_xaf' => $exp,
                    ];
                }

                $categories = FinancialCategory::query()->get()->keyBy('id');
                $categoryBreakdown = (clone $validTx)
                    ->selectRaw('category_id, type, SUM(amount_xaf) as total_xaf')
                    ->groupBy('category_id', 'type')
                    ->orderByDesc('total_xaf')
                    ->limit(6)
                    ->get()
                    ->map(function ($row) use ($categories): array {
                        $cat = $categories->get($row->category_id);

                        return [
                            'name_fr' => $cat?->name_fr ?? 'Autre',
                            'name_en' => $cat?->name_en ?? 'Other',
                            'type' => $row->type,
                            'total_xaf' => (int) $row->total_xaf,
                        ];
                    })
                    ->values()
                    ->all();
            }

            return [
                'role' => $actor->primaryRoleName(),
                'permissions_scope' => [
                    'finance' => $canFinance,
                    'properties' => $canProperties,
                    'projects' => $canProjects,
                    'contracts' => $canContracts,
                    'clients' => $canClients,
                ],
                'kpis' => [
                    'total_balance_xaf' => $totalBalanceXaf,
                    'income_xaf' => $incomeTotal,
                    'expense_xaf' => $expenseTotal,
                    'total_properties' => $totalProperties,
                    'rented_properties' => $rentedProperties,
                    'occupancy_rate' => $occupancyRate,
                    'total_clients' => $totalClients,
                    'projects_total' => $projectsTotal,
                    'projects_in_progress' => $projectsInProgress,
                    'projects_completed' => $projectsCompleted,
                ],
                'expiring_counts' => $expiringCounts,
                'expiring_contracts' => $expiringContracts,
                'accounts_summary' => $accountsSummary,
                'monthly_cashflow' => $monthlyCashflow,
                'category_breakdown' => $categoryBreakdown,
            ];
        };

        $payload = $cacheTtl > 0
            ? Cache::remember($cacheKey, now()->addSeconds($cacheTtl), $compute)
            : $compute();

        return response()->json($payload);
    }
}
