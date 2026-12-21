<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('owner_statements', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->foreignId('owner_id')->constrained('clients')->cascadeOnDelete();
            $table->date('period_start');
            $table->date('period_end');
            $table->string('period_label', 60);
            $table->string('locale', 5)->default('fr');
            $table->bigInteger('gross_rent_collected_xaf')->default(0);
            $table->unsignedInteger('management_fee_bps')->default(1000); // 10.00 %
            $table->bigInteger('management_fee_xaf')->default(0);
            $table->bigInteger('expenses_deducted_xaf')->default(0);
            $table->bigInteger('withholdings_xaf')->default(0);
            $table->bigInteger('net_payable_xaf')->default(0);
            $table->json('lines')->nullable();
            $table->string('status', 30)->default('draft')->index(); // draft | validated | paid
            $table->string('pdf_disk', 40)->nullable();
            $table->string('pdf_path')->nullable();
            $table->foreignId('commission_transaction_id')->nullable()->constrained('transactions')->nullOnDelete();
            $table->foreignId('payout_transaction_id')->nullable()->constrained('transactions')->nullOnDelete();
            $table->foreignId('validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('validated_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();

            $table->index(['owner_id', 'period_start', 'period_end']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('owner_statements');
    }
};
