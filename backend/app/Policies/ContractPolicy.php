<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Contract;
use App\Models\User;
use App\Support\RolesAndPermissions;

final class ContractPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermissionTo('contracts.view')
            || $user->hasPermissionTo('contracts.view_assigned');
    }

    public function view(User $user, Contract $contract): bool
    {
        if ($user->hasRole(RolesAndPermissions::ROLE_DG) || $user->hasPermissionTo('contracts.view')) {
            return true;
        }

        if ($user->hasPermissionTo('contracts.view_assigned') && $contract->project) {
            return $contract->project->isAssignedTo($user);
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG)
            || $user->hasPermissionTo('contracts.create')
            || $user->hasPermissionTo('contracts.create_draft');
    }

    public function update(User $user, Contract $contract): bool
    {
        if ($user->hasRole(RolesAndPermissions::ROLE_DG) || $user->hasPermissionTo('contracts.update')) {
            return true;
        }

        // Commercial / Assistant peuvent modifier uniquement un brouillon qu'ils ont créé
        if ($user->hasPermissionTo('contracts.create_draft') && $contract->status === 'draft' && (int) $contract->created_by === (int) $user->id) {
            return true;
        }

        return false;
    }

    public function validate(User $user, Contract $contract): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG)
            || $user->hasPermissionTo('contracts.validate');
    }

    public function archive(User $user, Contract $contract): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG)
            || $user->hasPermissionTo('contracts.archive');
    }

    public function restore(User $user, Contract $contract): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG)
            || $user->hasPermissionTo('contracts.restore');
    }
}
