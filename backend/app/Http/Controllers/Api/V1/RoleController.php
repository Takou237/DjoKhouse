<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

final class RoleController extends Controller
{
    public function index(): JsonResponse
    {
        Gate::authorize('roles.view');

        $labels = RolesAndPermissions::roleLabels();
        $roles = Role::query()
            ->with('permissions:id,name')
            ->orderBy('name')
            ->get()
            ->map(fn (Role $role): array => [
                'id' => $role->id,
                'name' => $role->name,
                'labels' => $labels[$role->name] ?? ['fr' => $role->name, 'en' => $role->name],
                'two_factor_required' => in_array($role->name, RolesAndPermissions::TWO_FACTOR_REQUIRED_ROLES, true),
                'permissions' => $role->permissions->pluck('name')->values()->all(),
            ]);

        $permissions = Permission::query()->orderBy('name')->pluck('name')->values()->all();

        return response()->json([
            'roles' => $roles,
            'permissions' => $permissions,
        ]);
    }

    public function syncPermissions(Request $request, Role $role): JsonResponse
    {
        Gate::authorize('roles.manage');

        $data = $request->validate([
            'permissions' => ['required', 'array'],
            'permissions.*' => ['string', 'exists:permissions,name'],
        ]);

        // Protection : le rôle DG conserve toujours les droits d'audit/roles/users critiques
        $old = $role->permissions->pluck('name')->values()->all();
        $permissions = $data['permissions'];

        if ($role->name === RolesAndPermissions::ROLE_DG) {
            $permissions = array_values(array_unique(array_merge($permissions, [
                'users.view', 'users.create', 'users.update', 'users.archive', 'users.restore',
                'roles.view', 'roles.manage', 'audit.view', 'settings.view', 'settings.manage',
            ])));
        }

        $role->syncPermissions($permissions);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        AuditLogger::log('role_permissions_updated', "Mise à jour des permissions du rôle {$role->name}", $role, $request->user(), [
            'old_permissions' => $old,
            'new_permissions' => $permissions,
        ], $request, 'roles');

        return response()->json([
            'role' => $role->name,
            'permissions' => $role->fresh()?->permissions->pluck('name')->values()->all() ?? [],
        ]);
    }
}
