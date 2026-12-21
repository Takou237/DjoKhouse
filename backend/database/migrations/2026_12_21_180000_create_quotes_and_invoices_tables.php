<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quotes', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->string('locale', 5)->default('fr');
            $table->string('title');
            $table->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->string('client_name')->nullable();
            $table->string('client_phone', 60)->nullable();
            $table->string('client_email', 160)->nullable();
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->foreignId('commercial_id')->nullable()->constrained('users')->nullOnDelete();
            $table->date('issue_date')->index();
            $table->date('valid_until')->nullable()->index();
            $table->unsignedBigInteger('subtotal_xaf')->default(0);
            $table->unsignedBigInteger('discount_xaf')->default(0);
            $table->boolean('apply_vat')->default(true);
            $table->unsignedInteger('vat_rate_bps')->default(0);
            $table->unsignedBigInteger('vat_amount_xaf')->default(0);
            $table->boolean('apply_withholding')->default(false);
            $table->unsignedInteger('withholding_rate_bps')->default(0);
            $table->unsignedBigInteger('withholding_amount_xaf')->default(0);
            $table->unsignedBigInteger('total_ttc_xaf')->default(0);
            $table->unsignedBigInteger('net_payable_xaf')->default(0);
            $table->string('status', 24)->default('draft')->index(); // draft | sent | accepted | rejected | converted | expired
            $table->text('notes')->nullable();
            $table->text('terms')->nullable();
            $table->unsignedBigInteger('converted_invoice_id')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('quote_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('quote_id')->constrained('quotes')->cascadeOnDelete();
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->string('label');
            $table->text('description')->nullable();
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->unsignedBigInteger('unit_price_xaf')->default(0);
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedBigInteger('line_total_xaf')->default(0);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('invoices', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->foreignId('quote_id')->nullable()->constrained('quotes')->nullOnDelete();
            $table->string('locale', 5)->default('fr');
            $table->string('title');
            $table->string('source', 32)->default('in_person'); // in_person | commercial_online | client_self
            $table->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->string('client_name')->nullable();
            $table->string('client_phone', 60)->nullable();
            $table->string('client_email', 160)->nullable();
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->foreignId('contract_id')->nullable()->constrained('contracts')->nullOnDelete();
            $table->foreignId('commercial_id')->nullable()->constrained('users')->nullOnDelete();
            $table->date('invoice_date')->index();
            $table->date('due_date')->nullable()->index();
            $table->unsignedBigInteger('subtotal_xaf')->default(0);
            $table->unsignedBigInteger('discount_xaf')->default(0);
            $table->boolean('apply_vat')->default(true);
            $table->unsignedInteger('vat_rate_bps')->default(0);
            $table->unsignedBigInteger('vat_amount_xaf')->default(0);
            $table->boolean('apply_withholding')->default(false);
            $table->unsignedInteger('withholding_rate_bps')->default(0);
            $table->unsignedBigInteger('withholding_amount_xaf')->default(0);
            $table->unsignedBigInteger('total_ttc_xaf')->default(0);
            $table->unsignedBigInteger('net_payable_xaf')->default(0);
            $table->unsignedBigInteger('amount_paid_xaf')->default(0);
            $table->unsignedBigInteger('declared_advance_xaf')->default(0);
            $table->unsignedBigInteger('commission_amount_xaf')->default(0);
            $table->string('payment_type', 32)->nullable();
            $table->string('payer_phone', 60)->nullable();
            $table->string('status', 24)->default('unpaid')->index(); // unpaid | partial | paid | cancelled
            $table->string('validation_status', 24)->default('pending')->index(); // pending | validated | rejected
            $table->foreignId('validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('validated_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->text('cancel_reason')->nullable();
            $table->text('notes')->nullable();
            $table->text('terms')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'validation_status', 'invoice_date'], 'idx_invoices_status_val_date');
        });

        Schema::create('invoice_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->string('label');
            $table->text('description')->nullable();
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->unsignedBigInteger('unit_price_xaf')->default(0);
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedBigInteger('line_total_xaf')->default(0);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('invoice_payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->string('receipt_number', 40)->unique();
            $table->unsignedBigInteger('amount_xaf');
            $table->string('payment_method', 32)->default('cash'); // cash | bank_transfer | check | mtn_momo | orange_money | card | other
            $table->foreignId('treasury_account_id')->nullable()->constrained('financial_accounts')->nullOnDelete();
            $table->foreignId('transaction_id')->nullable()->constrained('transactions')->nullOnDelete();
            $table->boolean('is_advance')->default(false);
            $table->date('received_at')->index();
            $table->timestamp('validated_at')->nullable();
            $table->string('reference', 120)->nullable(); // Mobile Money / bank ref
            $table->string('proof_disk', 32)->nullable();
            $table->string('proof_path')->nullable();
            $table->string('proof_original_name')->nullable();
            $table->text('comment')->nullable();
            $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_payments');
        Schema::dropIfExists('invoice_items');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('quote_items');
        Schema::dropIfExists('quotes');
    }
};
