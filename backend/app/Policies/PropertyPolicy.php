<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Property;
use App\Models\User;
use App\Support\RolesAndPermissions;

final class PropertyPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('properties.view') || $user->can('properties.view_assigned');
    }

    public function view(User $user, Property $property): bool
    {
        if ($user->can('properties.view')) {
            return true;
        }

        // En attendant le pivot project_properties (Phase 1.5), chef_projet voit uniquement ses biens créés ou liés.
        if ($user->can('properties.view_assigned')) {
            return $property->created_by === $user->id;
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->can('properties.create');
    }

    public function update(User $user, Property $property): bool
    {
        return $user->can('properties.update');
    }

    public function archive(User $user, Property $property): bool
    {
        return $user->can('properties.archive');
    }

    public function restore(User $user, Property $property): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG) || $user->can('properties.restore');
    }
}
