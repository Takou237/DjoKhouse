<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Client;
use App\Models\User;
use App\Support\RolesAndPermissions;

final class ClientPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('clients.view') || $user->can('clients.view_assigned');
    }

    public function view(User $user, Client $client): bool
    {
        if ($user->can('clients.view')) {
            return true;
        }

        if ($user->can('clients.view_assigned')) {
            return $client->created_by === $user->id;
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->can('clients.create');
    }

    public function update(User $user, Client $client): bool
    {
        return $user->can('clients.update');
    }

    public function archive(User $user, Client $client): bool
    {
        return $user->can('clients.archive');
    }

    public function restore(User $user, Client $client): bool
    {
        return $user->hasRole(RolesAndPermissions::ROLE_DG) || $user->can('clients.restore');
    }
}
