<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\User;
use App\Support\RolesAndPermissions;
use Illuminate\Database\Seeder;

final class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            RolesAndPermissionsSeeder::class,
            SettingsAndTaxRatesSeeder::class,
            ContractTemplatesSeeder::class,
            TreasurySeeder::class,
        ]);

        // Compte DG / Super-Admin : démo hors prod, ou amorçage explicite via env en prod
        $explicitEmail = env('DJK_SEED_DG_EMAIL');
        $explicitPassword = env('DJK_SEED_DG_PASSWORD');
        $shouldSeedDg = ! app()->environment('production') || (! empty($explicitEmail) && ! empty($explicitPassword));

        if ($shouldSeedDg) {
            $email = (string) ($explicitEmail ?: 'dg@djokhouse.cm');
            $password = (string) ($explicitPassword ?: 'DjoKhouse@2026!');

            $dg = User::query()->firstOrCreate(
                ['email' => $email],
                [
                    'name' => 'Direction Générale DjoKhouse',
                    'phone' => '+237690000000',
                    'job_title' => 'Directeur Général',
                    'locale' => 'fr',
                    'is_active' => true,
                    'password' => $password,
                    'email_verified_at' => now(),
                ],
            );

            $dg->syncRoles([RolesAndPermissions::ROLE_DG]);
        }
    }
}
