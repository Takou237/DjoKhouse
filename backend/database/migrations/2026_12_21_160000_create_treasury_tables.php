<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_accounts', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 120);
            $table->string('type', 24)->index(); // cash | bank | mobile_money
            $table->string('provider', 120)->nullable();
            $table->string('account_number', 120)->nullable();
            $table->bigInteger('initial_balance_xaf')->default(0);
            $table->string('currency', 3)->default('XAF');
            $table->boolean('is_active')->default(true)->index();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('financial_categories', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('financial_categories')->nullOnDelete();
            $table->string('type', 16)->index(); // income | expense
            $table->string('code', 40)->nullable()->unique();
            $table->string('name_fr', 120);
            $table->string('name_en', 120);
            $table->boolean('requires_receipt')->default(false);
            $table->boolean('is_deposit')->default(false);
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('transactions', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->string('type', 24)->index(); // income | expense | transfer_out | transfer_in
            $table->uuid('transfer_group_id')->nullable()->index();
            $table->foreignId('account_id')->constrained('financial_accounts')->restrictOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('financial_categories')->nullOnDelete();
            $table->string('scope', 16)->default('own')->index(); // own | mandant
            $table->foreignId('owner_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->foreignId('contract_id')->nullable()->constrained('contracts')->nullOnDelete();
            $table->string('payment_method', 32)->default('cash'); // cash | bank_transfer | check | mtn_momo | orange_money | card | other
            $table->string('payment_reference', 120)->nullable();
            $table->unsignedBigInteger('amount_xaf');
            $table->date('transaction_date')->index();
            $table->string('label');
            $table->text('notes')->nullable();
            $table->string('receipt_disk', 32)->nullable();
            $table->string('receipt_path')->nullable();
            $table->string('receipt_original_name')->nullable();
            $table->string('status', 24)->default('validated')->index(); // pending | validated | rejected
            $table->foreignId('validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('validated_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('transactions');
        Schema::dropIfExists('financial_categories');
        Schema::dropIfExists('financial_accounts');
    }
};
