<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class FinancialAccount extends Model
{
    use Archivable;
    use HasFactory;

    public const TYPES = ['cash', 'bank', 'mobile_money'];

    protected $fillable = [
        'name',
        'type',
        'provider',
        'account_number',
        'initial_balance_xaf',
        'currency',
        'is_active',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'initial_balance_xaf' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class, 'account_id');
    }

    /**
     * Solde temps réel entier BIGINT (initial + entrées/virements entrants - sorties/virements sortants).
     */
    public function currentBalanceXaf(): int
    {
        $rows = $this->transactions()
            ->where('status', 'validated')
            ->selectRaw('type, SUM(amount_xaf) as total')
            ->groupBy('type')
            ->pluck('total', 'type');

        $inflows = (int) ($rows['income'] ?? 0) + (int) ($rows['transfer_in'] ?? 0);
        $outflows = (int) ($rows['expense'] ?? 0) + (int) ($rows['transfer_out'] ?? 0);

        return (int) $this->initial_balance_xaf + $inflows - $outflows;
    }
}
