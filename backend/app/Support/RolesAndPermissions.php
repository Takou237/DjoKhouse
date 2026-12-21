<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Référentiel unique des 7 rôles et permissions RBAC — CDC v1.0, Table 1 (p. 7).
 */
final class RolesAndPermissions
{
    public const ROLE_DG = 'dg_super_admin';

    public const ROLE_ADMIN_SYSTEM = 'admin_systeme';

    public const ROLE_ACCOUNTANT = 'comptable';

    public const ROLE_PROPERTY_MANAGER = 'gestionnaire_immo';

    public const ROLE_PROJECT_MANAGER = 'chef_projet';

    public const ROLE_COMMERCIAL = 'commercial';

    public const ROLE_ASSISTANT = 'assistant_admin';

    /**
     * Rôles soumis à la double authentification (2FA TOTP) obligatoire.
     *
     * @var list<string>
     */
    public const TWO_FACTOR_REQUIRED_ROLES = [
        self::ROLE_DG,
        self::ROLE_ADMIN_SYSTEM,
        self::ROLE_ACCOUNTANT,
    ];

    /**
     * Libellés bilingues des rôles.
     *
     * @return array<string, array{fr:string, en:string}>
     */
    public static function roleLabels(): array
    {
        return [
            self::ROLE_DG => [
                'fr' => 'Direction Générale / Super-Admin',
                'en' => 'General Management / Super-Admin',
            ],
            self::ROLE_ADMIN_SYSTEM => [
                'fr' => 'Administrateur Système',
                'en' => 'System Administrator',
            ],
            self::ROLE_ACCOUNTANT => [
                'fr' => 'Responsable Financier / Comptable',
                'en' => 'Finance Manager / Accountant',
            ],
            self::ROLE_PROPERTY_MANAGER => [
                'fr' => 'Gestionnaire Immobilier',
                'en' => 'Property Manager',
            ],
            self::ROLE_PROJECT_MANAGER => [
                'fr' => 'Chef de Projet',
                'en' => 'Project Manager',
            ],
            self::ROLE_COMMERCIAL => [
                'fr' => 'Commercial / Chargé Clientèle',
                'en' => 'Sales / Client Officer',
            ],
            self::ROLE_ASSISTANT => [
                'fr' => 'Assistant Administratif',
                'en' => 'Administrative Assistant',
            ],
        ];
    }

    /**
     * Liste exhaustive des permissions atomiques (guard: web).
     *
     * @return list<string>
     */
    public static function allPermissions(): array
    {
        return [
            // Patrimoine / Biens & Lots
            'properties.view', 'properties.view_assigned', 'properties.create', 'properties.update', 'properties.validate', 'properties.archive', 'properties.restore',
            // Tiers / Clients / CRM
            'clients.view', 'clients.view_assigned', 'clients.create', 'clients.update', 'clients.validate', 'clients.archive', 'clients.restore',
            // Projets & Tâches
            'projects.view', 'projects.view_assigned', 'projects.create', 'projects.create_assigned', 'projects.update', 'projects.update_assigned', 'projects.validate', 'projects.archive', 'projects.restore',
            // Modèles de contrats
            'contract_templates.view', 'contract_templates.create', 'contract_templates.update', 'contract_templates.validate', 'contract_templates.archive',
            // Contrats & Avenants
            'contracts.view', 'contracts.view_assigned', 'contracts.create', 'contracts.create_draft', 'contracts.update', 'contracts.validate', 'contracts.archive', 'contracts.restore',
            // Documents (quittances, EDL, devis, CRG)
            'documents.view', 'documents.view_assigned', 'documents.create', 'documents.create_assigned', 'documents.update', 'documents.validate', 'documents.archive',
            // Comptes, Caisses & Virements
            'accounts.view', 'accounts.create', 'accounts.update', 'accounts.validate', 'accounts.archive',
            // Catégories financières
            'categories.view', 'categories.create', 'categories.update', 'categories.archive',
            // Écritures Entrées / Sorties
            'transactions.view', 'transactions.create', 'transactions.create_rent', 'transactions.request_expense', 'transactions.update', 'transactions.validate', 'transactions.archive', 'transactions.restore',
            // Clôtures mensuelles / annuelles
            'fiscal_periods.view', 'fiscal_periods.create', 'fiscal_periods.update', 'fiscal_periods.validate', 'fiscal_periods.reopen',
            // Fonds mandants / Reversements
            'mandants.view', 'mandants.create', 'mandants.update', 'mandants.validate',
            // Maintenance / SAV
            'maintenance.view', 'maintenance.view_assigned', 'maintenance.create', 'maintenance.create_assigned', 'maintenance.update', 'maintenance.update_assigned', 'maintenance.validate', 'maintenance.archive',
            // Événements & Commerciaux (§ 11.1)
            'events.view', 'events.create', 'events.update', 'events.archive',
            'zones.view', 'zones.create', 'zones.update', 'zones.archive',
            // Prospects / Pipeline commercial (§ 11.2)
            'prospects.view', 'prospects.view_assigned', 'prospects.create', 'prospects.update', 'prospects.convert', 'prospects.archive',
            // Cartographie (§ 11.3)
            'map.view',
            // Rapports (§ 11.4)
            'reports.view', 'reports.create', 'reports.update', 'reports.validate', 'reports.archive',
            // Pointage quotidien (§ 11.6)
            'attendance.view', 'attendance.check_in', 'attendance.manage',
            // Devis & Factures (§ 11.7)
            'quotes.view', 'quotes.create', 'quotes.update', 'quotes.convert', 'quotes.archive',
            'invoices.view', 'invoices.create', 'invoices.update', 'invoices.validate', 'invoices.archive',
            // Registre foncier (§ 11.8)
            'land_registry.view', 'land_registry.create', 'land_registry.update', 'land_registry.validate',
            // Dashboard & Rapports
            'dashboard.global', 'dashboard.financial', 'dashboard.rental', 'dashboard.projects_assigned', 'dashboard.crm', 'dashboard.limited',
            // Administration (Utilisateurs, Rôles & Paramètres)
            'users.view', 'users.create', 'users.update', 'users.archive', 'users.restore', 'users.reset_2fa',
            'roles.view', 'roles.manage',
            'settings.view', 'settings.manage',
            // Journal d'audit (lecture seule stricte)
            'audit.view',
        ];
    }

    /**
     * Matrice rôle -> permissions (Table 1 du CDC).
     *
     * @return array<string, list<string>>
     */
    public static function matrix(): array
    {
        $all = self::allPermissions();

        return [
            // DG / Super-Admin : accès complet (audit strictement en lecture seule)
            self::ROLE_DG => $all,

            // Admin Système : technique (comptes, rôles, 2FA, paramètres, audit lecture)
            // L'accès financier reste optionnel par délégation explicite.
            self::ROLE_ADMIN_SYSTEM => [
                'users.view', 'users.create', 'users.update', 'users.archive', 'users.reset_2fa',
                'roles.view', 'roles.manage',
                'settings.view', 'settings.manage',
                'audit.view',
                'contract_templates.view', 'contract_templates.create', 'contract_templates.update',
                'attendance.view', 'attendance.check_in', 'attendance.manage',
                'map.view',
                'dashboard.limited',
            ],

            // Responsable Financier / Comptable : Contrats en LECTURE SEULE (CA-01)
            self::ROLE_ACCOUNTANT => [
                'properties.view',
                'clients.view',
                'projects.view',
                'contracts.view',
                'documents.view', 'documents.create', 'documents.update',
                'accounts.view', 'accounts.create', 'accounts.update', 'accounts.archive',
                'categories.view', 'categories.create', 'categories.update',
                'transactions.view', 'transactions.create', 'transactions.update',
                'fiscal_periods.view', 'fiscal_periods.create', 'fiscal_periods.update',
                'mandants.view', 'mandants.create', 'mandants.update',
                'maintenance.view',
                'quotes.view',
                'invoices.view', 'invoices.create', 'invoices.update', 'invoices.validate',
                'reports.view', 'reports.create',
                'attendance.check_in',
                'map.view',
                'dashboard.financial',
            ],

            // Gestionnaire Immobilier
            self::ROLE_PROPERTY_MANAGER => [
                'properties.view', 'properties.create', 'properties.update', 'properties.archive',
                'clients.view', 'clients.create', 'clients.update',
                'projects.view_assigned',
                'contract_templates.view',
                'contracts.view', 'contracts.create', 'contracts.update',
                'documents.view', 'documents.create', 'documents.update', 'documents.archive',
                'categories.view',
                'transactions.view', 'transactions.create_rent',
                'mandants.view',
                'maintenance.view', 'maintenance.create', 'maintenance.update', 'maintenance.validate',
                'land_registry.view', 'land_registry.create', 'land_registry.update',
                'quotes.view', 'quotes.create',
                'invoices.view', 'invoices.create',
                'reports.view', 'reports.create',
                'attendance.check_in',
                'map.view',
                'dashboard.rental',
            ],

            // Chef de Projet : strictement cloisonné aux projets assignés (*)
            self::ROLE_PROJECT_MANAGER => [
                'properties.view_assigned',
                'clients.view_assigned',
                'projects.view_assigned', 'projects.create_assigned', 'projects.update_assigned',
                'contracts.view_assigned',
                'documents.view_assigned', 'documents.create_assigned',
                'transactions.request_expense',
                'maintenance.view_assigned', 'maintenance.create_assigned', 'maintenance.update_assigned',
                'reports.view', 'reports.create',
                'attendance.check_in',
                'map.view',
                'dashboard.projects_assigned',
            ],

            // Commercial / Chargé Clientèle
            self::ROLE_COMMERCIAL => [
                'properties.view', 'properties.create',
                'clients.view', 'clients.create', 'clients.update', 'clients.archive',
                'projects.view_assigned',
                'contracts.view', 'contracts.create_draft',
                'documents.view', 'documents.create',
                'maintenance.view',
                'events.view', 'events.create', 'events.update',
                'zones.view',
                'prospects.view_assigned', 'prospects.create', 'prospects.update', 'prospects.convert',
                'quotes.view', 'quotes.create', 'quotes.update', 'quotes.convert',
                'invoices.view', 'invoices.create',
                'reports.view', 'reports.create',
                'attendance.check_in',
                'map.view',
                'dashboard.crm',
            ],

            // Assistant Administratif
            self::ROLE_ASSISTANT => [
                'properties.view', 'properties.create',
                'clients.view', 'clients.create', 'clients.update',
                'projects.view_assigned',
                'contracts.view', 'contracts.create_draft',
                'documents.view', 'documents.create',
                'transactions.request_expense',
                'maintenance.view', 'maintenance.create',
                'events.view',
                'zones.view',
                'prospects.view', 'prospects.create',
                'quotes.view',
                'invoices.view',
                'reports.view', 'reports.create',
                'attendance.check_in',
                'map.view',
                'dashboard.limited',
            ],
        ];
    }
}
