<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Project;
use App\Models\User;
use App\Support\RolesAndPermissions;

final class ProjectPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermissionTo('projects.view')
            || $user->hasPermissionTo('projects.view_assigned');
    }

    public function view(User $user, Project $project): bool
    {
        if ($user->hasRole(RolesAndPermissions::ROLE_DG) || $user->hasPermissionTo('projects.view')) {
            return true;
        }

        if ($user->hasPermissionTo('projects.view_assigned')) {
            return $project->isAssignedTo($user);
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->hasPermissionTo('projects.create')
            || $user->hasPermissionTo('projects.create_assigned');
    }

    public function update(User $user, Project $project): bool
    {
        if ($user->hasRole(RolesAndPermissions::ROLE_DG) || $user->hasPermissionTo('projects.update')) {
            return true;
        }

        if ($user->hasPermissionTo('projects.update_assigned')) {
            return $project->isAssignedTo($user);
        }

        return false;
    }

    public function validate(User $user, Project $project): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG)
            || $user->hasPermissionTo('projects.validate');
    }

    public function archive(User $user, Project $project): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG)
            || $user->hasPermissionTo('projects.archive');
    }

    public function restore(User $user, Project $project): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG)
            || $user->hasPermissionTo('projects.restore');
    }
}
