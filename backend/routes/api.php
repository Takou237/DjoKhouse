<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\AttendanceController;
use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\ClientController;
use App\Http\Controllers\Api\V1\CommercialFieldController;
use App\Http\Controllers\Api\V1\ContractController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\MapController;
use App\Http\Controllers\Api\V1\OwnerStatementController;
use App\Http\Controllers\Api\V1\ProjectController;
use App\Http\Controllers\Api\V1\PropertyController;
use App\Http\Controllers\Api\V1\ProspectController;
use App\Http\Controllers\Api\V1\QuoteController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\SettingController;
use App\Http\Controllers\Api\V1\TaxRateController;
use App\Http\Controllers\Api\V1\TreasuryController;
use App\Http\Controllers\Api\V1\UserController;
use App\Support\DoualaTime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

Route::prefix('v1')->group(function (): void {
    // Santé de l'API (public)
    Route::get('/health', function () {
        return response()->json([
            'status' => 'ok',
            'service' => config('djokhouse.name'),
            'version' => '0.1.0',
            'timezone_storage' => config('app.timezone'),
            'timezone_display' => config('djokhouse.timezone_display'),
            'currency' => config('djokhouse.currency'),
            'timestamp_utc' => DoualaTime::nowUtc()->toIso8601String(),
        ]);
    })->name('api.v1.health');

    // Téléchargement sécurisé par URL signée temporaire (disque privé local)
    Route::get('/files/download', function (Request $request) {
        $disk = (string) $request->query('disk', 'local');
        $path = base64_decode((string) $request->query('path', ''), true);

        abort_if($path === false || $path === '' || str_contains($path, '..'), 404);
        abort_unless(Storage::disk($disk)->exists($path), 404);

        return Storage::disk($disk)->download($path);
    })->middleware('signed')->name('api.v1.files.download');

    // Authentification (rate-limited)
    Route::prefix('auth')->group(function (): void {
        Route::post('/login', [AuthController::class, 'login'])
            ->middleware('throttle:10,1')
            ->name('api.v1.auth.login');

        Route::middleware('auth:sanctum')->group(function (): void {
            Route::get('/me', [AuthController::class, 'me'])->name('api.v1.auth.me');
            Route::post('/logout', [AuthController::class, 'logout'])->name('api.v1.auth.logout');
            Route::patch('/locale', [AuthController::class, 'updateLocale'])->name('api.v1.auth.locale');

            // Setup & Challenge 2FA (accessibles avant validation complète de la session)
            Route::post('/2fa/setup', [AuthController::class, 'setupTwoFactor'])->name('api.v1.auth.2fa.setup');
            Route::post('/2fa/confirm', [AuthController::class, 'confirmTwoFactor'])
                ->middleware('throttle:10,1')
                ->name('api.v1.auth.2fa.confirm');
            Route::post('/2fa/challenge', [AuthController::class, 'challengeTwoFactor'])
                ->middleware('throttle:10,1')
                ->name('api.v1.auth.2fa.challenge');

            // Actions compte protégées par 2FA
            Route::middleware('two_factor')->group(function (): void {
                Route::post('/2fa/disable', [AuthController::class, 'disableTwoFactor'])->name('api.v1.auth.2fa.disable');
                Route::patch('/password', [AuthController::class, 'updatePassword'])->name('api.v1.auth.password');
            });
        });
    });

    // Routes métier protégées (Auth + 2FA vérifiée si applicable/obligatoire)
    Route::middleware(['auth:sanctum', 'two_factor'])->group(function (): void {
        // Utilisateurs (CRUD + archivage logique + restauration + reset 2FA)
        Route::get('/users', [UserController::class, 'index'])->name('api.v1.users.index');
        Route::post('/users', [UserController::class, 'store'])->name('api.v1.users.store');
        Route::get('/users/{id}', [UserController::class, 'show'])->whereNumber('id')->name('api.v1.users.show');
        Route::patch('/users/{id}', [UserController::class, 'update'])->whereNumber('id')->name('api.v1.users.update');
        Route::delete('/users/{id}', [UserController::class, 'destroy'])->whereNumber('id')->name('api.v1.users.destroy');
        Route::post('/users/{id}/restore', [UserController::class, 'restore'])->whereNumber('id')->name('api.v1.users.restore');
        Route::post('/users/{id}/reset-2fa', [UserController::class, 'resetTwoFactor'])->whereNumber('id')->name('api.v1.users.reset-2fa');

        // Rôles & Permissions RBAC
        Route::get('/roles', [RoleController::class, 'index'])->name('api.v1.roles.index');
        Route::put('/roles/{role}/permissions', [RoleController::class, 'syncPermissions'])->name('api.v1.roles.sync-permissions');

        // Journal d'audit (lecture seule stricte)
        Route::get('/audit-logs', [AuditLogController::class, 'index'])->name('api.v1.audit-logs.index');

        // Paramètres généraux DjoKhouse & visuels (logo / cachet)
        Route::get('/settings', [SettingController::class, 'index'])->name('api.v1.settings.index');
        Route::put('/settings', [SettingController::class, 'update'])->name('api.v1.settings.update');
        Route::post('/settings/assets/{asset}', [SettingController::class, 'uploadAsset'])->name('api.v1.settings.assets.upload');

        // Taux fiscaux historisés par date d'effet (TVA / précompte)
        Route::get('/tax-rates', [TaxRateController::class, 'index'])->name('api.v1.tax-rates.index');
        Route::post('/tax-rates', [TaxRateController::class, 'store'])->name('api.v1.tax-rates.store');
        Route::patch('/tax-rates/{taxRate}', [TaxRateController::class, 'update'])->name('api.v1.tax-rates.update');

        // Patrimoine & Biens immobiliers (Phase 1.3)
        Route::get('/properties', [PropertyController::class, 'index'])->name('api.v1.properties.index');
        Route::post('/properties', [PropertyController::class, 'store'])->name('api.v1.properties.store');
        Route::get('/properties/{id}', [PropertyController::class, 'show'])->name('api.v1.properties.show');
        Route::put('/properties/{id}', [PropertyController::class, 'update'])->name('api.v1.properties.update');
        Route::post('/properties/{id}/status', [PropertyController::class, 'changeStatus'])->name('api.v1.properties.status');
        Route::get('/properties/{id}/tree', [PropertyController::class, 'tree'])->name('api.v1.properties.tree');
        Route::get('/properties/{id}/timeline', [PropertyController::class, 'timeline'])->name('api.v1.properties.timeline');
        Route::post('/properties/{id}/archive', [PropertyController::class, 'archive'])->name('api.v1.properties.archive');
        Route::post('/properties/{id}/restore', [PropertyController::class, 'restore'])->name('api.v1.properties.restore');
        Route::post('/properties/{id}/media', [PropertyController::class, 'uploadMedia'])->name('api.v1.properties.media.upload');
        Route::patch('/properties/{id}/media/reorder', [PropertyController::class, 'reorderMedia'])->name('api.v1.properties.media.reorder');
        Route::delete('/properties/{id}/media/{mediaId}', [PropertyController::class, 'deleteMedia'])->name('api.v1.properties.media.delete');

        // Clients / Tiers CRM (Phase 1.4)
        Route::get('/clients/export', [ClientController::class, 'exportCsv'])->name('api.v1.clients.export');
        Route::get('/clients', [ClientController::class, 'index'])->name('api.v1.clients.index');
        Route::post('/clients', [ClientController::class, 'store'])->name('api.v1.clients.store');
        Route::get('/clients/{id}', [ClientController::class, 'show'])->name('api.v1.clients.show');
        Route::put('/clients/{id}', [ClientController::class, 'update'])->name('api.v1.clients.update');
        Route::post('/clients/{id}/archive', [ClientController::class, 'archive'])->name('api.v1.clients.archive');
        Route::post('/clients/{id}/restore', [ClientController::class, 'restore'])->name('api.v1.clients.restore');
        Route::post('/clients/{id}/contacts', [ClientController::class, 'storeContact'])->name('api.v1.clients.contacts.store');
        Route::delete('/clients/{id}/contacts/{contactId}', [ClientController::class, 'deleteContact'])->name('api.v1.clients.contacts.delete');
        Route::post('/clients/{id}/guarantors', [ClientController::class, 'attachGuarantor'])->name('api.v1.clients.guarantors.attach');
        Route::delete('/clients/{id}/guarantors/{guarantorId}', [ClientController::class, 'detachGuarantor'])->name('api.v1.clients.guarantors.detach');
        Route::post('/clients/{id}/documents', [ClientController::class, 'uploadDocument'])->name('api.v1.clients.documents.upload');
        Route::delete('/clients/{id}/documents/{documentId}', [ClientController::class, 'deleteDocument'])->name('api.v1.clients.documents.delete');
        Route::post('/clients/{id}/notes', [ClientController::class, 'storeNote'])->name('api.v1.clients.notes.store');

        // Projets — socle (Phase 1.5)
        Route::get('/projects', [ProjectController::class, 'index'])->name('api.v1.projects.index');
        Route::post('/projects', [ProjectController::class, 'store'])->name('api.v1.projects.store');
        Route::get('/projects/{id}', [ProjectController::class, 'show'])->whereNumber('id')->name('api.v1.projects.show');
        Route::put('/projects/{id}', [ProjectController::class, 'update'])->whereNumber('id')->name('api.v1.projects.update');
        Route::post('/projects/{id}/status', [ProjectController::class, 'changeStatus'])->whereNumber('id')->name('api.v1.projects.status');
        Route::post('/projects/{id}/archive', [ProjectController::class, 'archive'])->whereNumber('id')->name('api.v1.projects.archive');
        Route::post('/projects/{id}/restore', [ProjectController::class, 'restore'])->whereNumber('id')->name('api.v1.projects.restore');
        Route::post('/projects/{id}/team', [ProjectController::class, 'addTeamMember'])->whereNumber('id')->name('api.v1.projects.team.add');
        Route::delete('/projects/{id}/team/{userId}', [ProjectController::class, 'removeTeamMember'])->whereNumber('id')->name('api.v1.projects.team.remove');
        Route::post('/projects/{id}/clients', [ProjectController::class, 'attachClient'])->whereNumber('id')->name('api.v1.projects.clients.attach');
        Route::delete('/projects/{id}/clients/{clientId}', [ProjectController::class, 'detachClient'])->whereNumber('id')->name('api.v1.projects.clients.detach');
        Route::post('/projects/{id}/properties', [ProjectController::class, 'attachProperty'])->whereNumber('id')->name('api.v1.projects.properties.attach');
        Route::delete('/projects/{id}/properties/{propertyId}', [ProjectController::class, 'detachProperty'])->whereNumber('id')->name('api.v1.projects.properties.detach');
        Route::post('/projects/{id}/budget-lines', [ProjectController::class, 'storeBudgetLine'])->whereNumber('id')->name('api.v1.projects.budget.store');
        Route::patch('/projects/{id}/budget-lines/{lineId}', [ProjectController::class, 'updateBudgetLine'])->whereNumber('id')->name('api.v1.projects.budget.update');
        Route::delete('/projects/{id}/budget-lines/{lineId}', [ProjectController::class, 'deleteBudgetLine'])->whereNumber('id')->name('api.v1.projects.budget.delete');
        Route::post('/projects/{id}/milestones', [ProjectController::class, 'storeMilestone'])->whereNumber('id')->name('api.v1.projects.milestones.store');
        Route::patch('/projects/{id}/milestones/{milestoneId}', [ProjectController::class, 'updateMilestone'])->whereNumber('id')->name('api.v1.projects.milestones.update');
        Route::delete('/projects/{id}/milestones/{milestoneId}', [ProjectController::class, 'deleteMilestone'])->whereNumber('id')->name('api.v1.projects.milestones.delete');
        Route::post('/projects/{id}/tasks', [ProjectController::class, 'storeTask'])->whereNumber('id')->name('api.v1.projects.tasks.store');
        Route::patch('/projects/{id}/tasks/{taskId}', [ProjectController::class, 'updateTask'])->whereNumber('id')->name('api.v1.projects.tasks.update');
        Route::delete('/projects/{id}/tasks/{taskId}', [ProjectController::class, 'deleteTask'])->whereNumber('id')->name('api.v1.projects.tasks.delete');
        Route::post('/projects/{id}/reports', [ProjectController::class, 'storeReport'])->whereNumber('id')->name('api.v1.projects.reports.store');
        Route::delete('/projects/{id}/reports/{reportId}', [ProjectController::class, 'deleteReport'])->whereNumber('id')->name('api.v1.projects.reports.delete');
        Route::post('/projects/{id}/documents', [ProjectController::class, 'uploadDocument'])->whereNumber('id')->name('api.v1.projects.documents.upload');
        Route::delete('/projects/{id}/documents/{documentId}', [ProjectController::class, 'deleteDocument'])->whereNumber('id')->name('api.v1.projects.documents.delete');

        // Contrats & Génération PDF brandée (Phase 1.6)
        Route::get('/contract-templates', [ContractController::class, 'templates'])->name('api.v1.contract-templates.index');
        Route::get('/contracts', [ContractController::class, 'index'])->name('api.v1.contracts.index');
        Route::post('/contracts', [ContractController::class, 'store'])->name('api.v1.contracts.store');
        Route::get('/contracts/{id}', [ContractController::class, 'show'])->whereNumber('id')->name('api.v1.contracts.show');
        Route::put('/contracts/{id}', [ContractController::class, 'update'])->whereNumber('id')->name('api.v1.contracts.update');
        Route::post('/contracts/{id}/submit', [ContractController::class, 'submitReview'])->whereNumber('id')->name('api.v1.contracts.submit');
        Route::post('/contracts/{id}/validate', [ContractController::class, 'validateContract'])->whereNumber('id')->name('api.v1.contracts.validate');
        Route::post('/contracts/{id}/pdf', [ContractController::class, 'regeneratePdf'])->whereNumber('id')->name('api.v1.contracts.pdf');
        Route::post('/contracts/{id}/signed-scan', [ContractController::class, 'uploadSignedScan'])->whereNumber('id')->name('api.v1.contracts.signed-scan');
        Route::post('/contracts/{id}/archive', [ContractController::class, 'archive'])->whereNumber('id')->name('api.v1.contracts.archive');
        Route::post('/contracts/{id}/restore', [ContractController::class, 'restore'])->whereNumber('id')->name('api.v1.contracts.restore');

        // Trésorerie & Comptabilité simplifiée (Phase 1.7)
        Route::prefix('treasury')->group(function (): void {
            Route::get('/accounts', [TreasuryController::class, 'accounts'])->name('api.v1.treasury.accounts.index');
            Route::post('/accounts', [TreasuryController::class, 'storeAccount'])->name('api.v1.treasury.accounts.store');
            Route::get('/categories', [TreasuryController::class, 'categories'])->name('api.v1.treasury.categories.index');
            Route::post('/categories', [TreasuryController::class, 'storeCategory'])->name('api.v1.treasury.categories.store');
            Route::get('/transactions', [TreasuryController::class, 'transactions'])->name('api.v1.treasury.transactions.index');
            Route::post('/transactions', [TreasuryController::class, 'storeTransaction'])->name('api.v1.treasury.transactions.store');
            Route::post('/transfers', [TreasuryController::class, 'transfer'])->name('api.v1.treasury.transfers.store');
            Route::post('/transactions/{id}/validate', [TreasuryController::class, 'validateTransaction'])->whereNumber('id')->name('api.v1.treasury.transactions.validate');
            Route::post('/transactions/{id}/archive', [TreasuryController::class, 'archiveTransaction'])->whereNumber('id')->name('api.v1.treasury.transactions.archive');
            Route::get('/report', [TreasuryController::class, 'report'])->name('api.v1.treasury.report');
            Route::get('/report/export', [TreasuryController::class, 'exportReportCsv'])->name('api.v1.treasury.report.export');
        });

        // Dashboard KPIs par rôle (Phase 1.8)
        Route::get('/dashboard/kpis', [DashboardController::class, 'kpis'])->name('api.v1.dashboard.kpis');

        // Devis (§ 11.7 — modèle PEKEGNO)
        Route::prefix('quotes')->group(function (): void {
            Route::get('/', [QuoteController::class, 'index'])->name('api.v1.quotes.index');
            Route::post('/', [QuoteController::class, 'store'])->name('api.v1.quotes.store');
            Route::get('/{id}', [QuoteController::class, 'show'])->whereNumber('id')->name('api.v1.quotes.show');
            Route::put('/{id}', [QuoteController::class, 'update'])->whereNumber('id')->name('api.v1.quotes.update');
            Route::post('/{id}/status', [QuoteController::class, 'changeStatus'])->whereNumber('id')->name('api.v1.quotes.status');
            Route::post('/{id}/convert', [QuoteController::class, 'convertToInvoice'])->whereNumber('id')->name('api.v1.quotes.convert');
            Route::get('/{id}/pdf', [QuoteController::class, 'pdf'])->whereNumber('id')->name('api.v1.quotes.pdf');
            Route::post('/{id}/archive', [QuoteController::class, 'archive'])->whereNumber('id')->name('api.v1.quotes.archive');
            Route::post('/{id}/restore', [QuoteController::class, 'restore'])->whereNumber('id')->name('api.v1.quotes.restore');
        });

        // Factures & paiements partiels / reçus (§ 11.7 — modèle PEKEGNO)
        Route::prefix('invoices')->group(function (): void {
            Route::get('/', [InvoiceController::class, 'index'])->name('api.v1.invoices.index');
            Route::post('/', [InvoiceController::class, 'store'])->name('api.v1.invoices.store');
            Route::get('/{id}', [InvoiceController::class, 'show'])->whereNumber('id')->name('api.v1.invoices.show');
            Route::put('/{id}', [InvoiceController::class, 'update'])->whereNumber('id')->name('api.v1.invoices.update');
            Route::post('/{id}/validate', [InvoiceController::class, 'validateInvoice'])->whereNumber('id')->name('api.v1.invoices.validate');
            Route::post('/{id}/reject', [InvoiceController::class, 'rejectInvoice'])->whereNumber('id')->name('api.v1.invoices.reject');
            Route::post('/{id}/cancel', [InvoiceController::class, 'cancelInvoice'])->whereNumber('id')->name('api.v1.invoices.cancel');
            Route::post('/{id}/payments', [InvoiceController::class, 'storePayment'])->whereNumber('id')->name('api.v1.invoices.payments.store');
            Route::get('/{id}/pdf', [InvoiceController::class, 'pdf'])->whereNumber('id')->name('api.v1.invoices.pdf');
            Route::get('/{id}/payments/{paymentId}/receipt', [InvoiceController::class, 'receiptPdf'])->whereNumber(['id', 'paymentId'])->name('api.v1.invoices.payments.receipt');
            Route::post('/{id}/archive', [InvoiceController::class, 'archive'])->whereNumber('id')->name('api.v1.invoices.archive');
            Route::post('/{id}/restore', [InvoiceController::class, 'restore'])->whereNumber('id')->name('api.v1.invoices.restore');
        });

        // Événements, Commerciaux & Zones de déploiement (§ 11.1)
        Route::prefix('commercial-zones')->group(function (): void {
            Route::get('/', [CommercialFieldController::class, 'listZones'])->name('api.v1.zones.index');
            Route::post('/', [CommercialFieldController::class, 'storeZone'])->name('api.v1.zones.store');
            Route::put('/{id}', [CommercialFieldController::class, 'updateZone'])->whereNumber('id')->name('api.v1.zones.update');
            Route::post('/{id}/members', [CommercialFieldController::class, 'assignZoneMember'])->whereNumber('id')->name('api.v1.zones.members.assign');
            Route::delete('/{id}/members/{userId}', [CommercialFieldController::class, 'removeZoneMember'])->whereNumber(['id', 'userId'])->name('api.v1.zones.members.remove');
            Route::post('/{id}/archive', [CommercialFieldController::class, 'archiveZone'])->whereNumber('id')->name('api.v1.zones.archive');
        });

        Route::prefix('events')->group(function (): void {
            Route::get('/', [CommercialFieldController::class, 'listEvents'])->name('api.v1.events.index');
            Route::post('/', [CommercialFieldController::class, 'storeEvent'])->name('api.v1.events.store');
            Route::put('/{id}', [CommercialFieldController::class, 'updateEvent'])->whereNumber('id')->name('api.v1.events.update');
            Route::post('/{id}/status', [CommercialFieldController::class, 'updateEventStatus'])->whereNumber('id')->name('api.v1.events.status');
            Route::post('/{id}/archive', [CommercialFieldController::class, 'archiveEvent'])->whereNumber('id')->name('api.v1.events.archive');
        });

        Route::get('/commercial-performances', [CommercialFieldController::class, 'performances'])->name('api.v1.commercial.performances');

        // Prospects & Conversion en client (§ 11.2)
        Route::prefix('prospects')->group(function (): void {
            Route::get('/', [ProspectController::class, 'index'])->name('api.v1.prospects.index');
            Route::post('/', [ProspectController::class, 'store'])->name('api.v1.prospects.store');
            Route::get('/{id}', [ProspectController::class, 'show'])->whereNumber('id')->name('api.v1.prospects.show');
            Route::put('/{id}', [ProspectController::class, 'update'])->whereNumber('id')->name('api.v1.prospects.update');
            Route::post('/{id}/status', [ProspectController::class, 'changeStatus'])->whereNumber('id')->name('api.v1.prospects.status');
            Route::post('/{id}/activities', [ProspectController::class, 'storeActivity'])->whereNumber('id')->name('api.v1.prospects.activities.store');
            Route::post('/{id}/convert', [ProspectController::class, 'convert'])->whereNumber('id')->name('api.v1.prospects.convert');
            Route::post('/{id}/archive', [ProspectController::class, 'archive'])->whereNumber('id')->name('api.v1.prospects.archive');
            Route::post('/{id}/restore', [ProspectController::class, 'restore'])->whereNumber('id')->name('api.v1.prospects.restore');
        });

        // Cartographie Google Maps (§ 11.3)
        Route::prefix('map')->group(function (): void {
            Route::get('/markers', [MapController::class, 'markers'])->name('api.v1.map.markers');
            Route::post('/services', [MapController::class, 'storeService'])->name('api.v1.map.services.store');
            Route::delete('/services/{id}', [MapController::class, 'deleteService'])->whereNumber('id')->name('api.v1.map.services.delete');
        });

        // Rapports — dépôt, validation DG & exports automatiques (§ 11.4)
        Route::prefix('reports')->group(function (): void {
            Route::get('/', [ReportController::class, 'index'])->name('api.v1.reports.index');
            Route::post('/', [ReportController::class, 'store'])->name('api.v1.reports.store');
            Route::get('/auto-export/{type}', [ReportController::class, 'autoExport'])->name('api.v1.reports.auto-export');
            Route::post('/{id}/review', [ReportController::class, 'review'])->whereNumber('id')->name('api.v1.reports.review');
            Route::get('/{id}/download', [ReportController::class, 'download'])->whereNumber('id')->name('api.v1.reports.download');
            Route::post('/{id}/archive', [ReportController::class, 'archive'])->whereNumber('id')->name('api.v1.reports.archive');
        });

        // Pointage quotidien du personnel (§ 11.6)
        Route::prefix('attendance')->group(function (): void {
            Route::get('/me', [AttendanceController::class, 'me'])->name('api.v1.attendance.me');
            Route::post('/check-in', [AttendanceController::class, 'checkIn'])->name('api.v1.attendance.check-in');
            Route::post('/check-out', [AttendanceController::class, 'checkOut'])->name('api.v1.attendance.check-out');
            Route::get('/export', [AttendanceController::class, 'exportCsv'])->name('api.v1.attendance.export');
            Route::get('/', [AttendanceController::class, 'index'])->name('api.v1.attendance.index');
        });

        // Fonds mandants & CRG propriétaires (Phase 2.1)
        Route::prefix('owner-statements')->group(function (): void {
            Route::get('/balances', [OwnerStatementController::class, 'balances'])->name('api.v1.owner-statements.balances');
            Route::get('/', [OwnerStatementController::class, 'index'])->name('api.v1.owner-statements.index');
            Route::post('/preview', [OwnerStatementController::class, 'preview'])->name('api.v1.owner-statements.preview');
            Route::post('/', [OwnerStatementController::class, 'store'])->name('api.v1.owner-statements.store');
            Route::post('/{id}/validate', [OwnerStatementController::class, 'validateStatement'])->whereNumber('id')->name('api.v1.owner-statements.validate');
            Route::post('/{id}/pay', [OwnerStatementController::class, 'payStatement'])->whereNumber('id')->name('api.v1.owner-statements.pay');
            Route::post('/{id}/archive', [OwnerStatementController::class, 'archive'])->whereNumber('id')->name('api.v1.owner-statements.archive');
        });
    });
});
