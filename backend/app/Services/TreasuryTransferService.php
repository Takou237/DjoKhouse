<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\FinancialAccount;
use App\Models\Transaction;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\SequenceGenerator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

final class TreasuryTransferService
{
    /**
     * Virement interne atomique (RG-06) : crée en DB::transaction les deux écritures
     * liées (transfer_out + transfer_in) exclues des totaux CA et charges (CA-05).
     *
     * @return array{group_id:string, out:Transaction, in:Transaction}
     */
    public function transfer(
        FinancialAccount $fromAccount,
        FinancialAccount $toAccount,
        int $amountXaf,
        string $date,
        string $label,
        User $actor,
        string $paymentMethod = 'bank_transfer',
        ?string $notes = null,
    ): array {
        if ($fromAccount->id === $toAccount->id) {
            throw new InvalidArgumentException('Source and destination accounts must be different.');
        }

        if ($amountXaf <= 0) {
            throw new InvalidArgumentException('Transfer amount must be positive.');
        }

        return DB::transaction(function () use ($fromAccount, $toAccount, $amountXaf, $date, $label, $actor, $paymentMethod, $notes): array {
            $groupId = (string) Str::uuid();

            $out = Transaction::query()->create([
                'reference' => SequenceGenerator::next('transaction'),
                'type' => 'transfer_out',
                'transfer_group_id' => $groupId,
                'account_id' => $fromAccount->id,
                'scope' => 'own',
                'payment_method' => $paymentMethod,
                'amount_xaf' => $amountXaf,
                'transaction_date' => $date,
                'label' => $label." → {$toAccount->name}",
                'notes' => $notes,
                'status' => 'validated',
                'validated_by' => $actor->id,
                'validated_at' => now(),
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            $in = Transaction::query()->create([
                'reference' => SequenceGenerator::next('transaction'),
                'type' => 'transfer_in',
                'transfer_group_id' => $groupId,
                'account_id' => $toAccount->id,
                'scope' => 'own',
                'payment_method' => $paymentMethod,
                'amount_xaf' => $amountXaf,
                'transaction_date' => $date,
                'label' => $label." ← {$fromAccount->name}",
                'notes' => $notes,
                'status' => 'validated',
                'validated_by' => $actor->id,
                'validated_at' => now(),
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);

            AuditLogger::log(
                'treasury_transfer',
                "Virement interne {$fromAccount->name} → {$toAccount->name} ({$amountXaf} XAF)",
                $out,
                $actor,
                [
                    'group_id' => $groupId,
                    'out_ref' => $out->reference,
                    'in_ref' => $in->reference,
                    'amount_xaf' => $amountXaf,
                ],
                logName: 'treasury',
            );

            return ['group_id' => $groupId, 'out' => $out, 'in' => $in];
        });
    }
}
