<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table): void {
            $table->index(['status', 'type', 'transaction_date'], 'idx_transactions_status_type_date');
            $table->index(['account_id', 'status', 'type'], 'idx_transactions_account_status_type');
            $table->index(['category_id', 'status', 'type'], 'idx_transactions_category_status_type');
        });

        Schema::table('contracts', function (Blueprint $table): void {
            $table->index(['status', 'end_date'], 'idx_contracts_status_end_date');
        });

        Schema::table('properties', function (Blueprint $table): void {
            $table->index(['status', 'property_type'], 'idx_properties_status_type');
        });

        Schema::table('projects', function (Blueprint $table): void {
            $table->index(['status', 'project_manager_id'], 'idx_projects_status_manager');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropIndex('idx_projects_status_manager');
        });

        Schema::table('properties', function (Blueprint $table): void {
            $table->dropIndex('idx_properties_status_type');
        });

        Schema::table('contracts', function (Blueprint $table): void {
            $table->dropIndex('idx_contracts_status_end_date');
        });

        Schema::table('transactions', function (Blueprint $table): void {
            $table->dropIndex('idx_transactions_category_status_type');
            $table->dropIndex('idx_transactions_account_status_type');
            $table->dropIndex('idx_transactions_status_type_date');
        });
    }
};
