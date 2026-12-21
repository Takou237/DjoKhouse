<?php

declare(strict_types=1);

namespace App\Support\Concerns;

use App\Models\User;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Auth;
use InvalidArgumentException;
use LogicException;

/**
 * Archivage logique obligatoire (RG-04).
 * Aucune donnée métier ne peut être supprimée physiquement par un utilisateur.
 */
trait Archivable
{
    use SoftDeletes;

    protected static function bootArchivable(): void
    {
        static::forceDeleting(function (): void {
            throw new LogicException(
                'Physical deletion (forceDelete) is strictly forbidden by business rule RG-04. Use archive() instead.'
            );
        });
    }

    /**
     * Archive logiquement l'enregistrement avec motif obligatoire.
     */
    public function archive(string $reason, ?User $actor = null): bool
    {
        $trimmed = trim($reason);
        if ($trimmed === '') {
            throw new InvalidArgumentException('An archive reason is mandatory (RG-04).');
        }

        $actorId = $actor?->id ?? Auth::id();

        $this->forceFill([
            'archive_reason' => $trimmed,
            'archived_by' => $actorId,
        ])->save();

        return (bool) $this->delete();
    }

    /**
     * Restaure un enregistrement archivé (réservé à la Direction Générale).
     */
    public function restoreArchive(?User $actor = null): bool
    {
        if (! $this->trashed()) {
            return false;
        }

        $restored = (bool) $this->restore();
        if ($restored) {
            $this->forceFill([
                'archive_reason' => null,
                'archived_by' => null,
            ])->save();
        }

        return $restored;
    }
}
