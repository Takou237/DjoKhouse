<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contract_templates', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 80)->unique();
            $table->string('type', 40)->index();
            $table->string('name');
            $table->string('locale', 5)->default('fr')->index();
            $table->longText('body_html');
            $table->unsignedInteger('version')->default(1);
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('contracts', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->foreignId('template_id')->nullable()->constrained('contract_templates')->nullOnDelete();
            $table->string('locale', 5)->default('fr');
            $table->string('type', 40)->index();
            $table->string('title');
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->foreignId('guarantor_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->unsignedInteger('notice_period_days')->default(90);
            $table->unsignedBigInteger('rent_amount_xaf')->default(0);
            $table->unsignedBigInteger('deposit_amount_xaf')->default(0);
            $table->unsignedInteger('commission_rate_bps')->nullable(); // 1000 = 10.00%
            $table->unsignedBigInteger('total_amount_xaf')->default(0);
            $table->string('status', 24)->default('draft')->index(); // draft | in_review | validated | active | expired | terminated
            $table->timestamp('validated_at')->nullable();
            $table->foreignId('validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->longText('custom_body_html')->nullable();
            $table->text('special_clauses')->nullable();
            $table->string('dgi_reference', 80)->nullable();
            $table->date('dgi_registered_at')->nullable();
            $table->unsignedBigInteger('dgi_amount_xaf')->nullable();
            $table->string('pdf_disk', 32)->nullable();
            $table->string('pdf_path')->nullable();
            $table->string('signed_scan_disk', 32)->nullable();
            $table->string('signed_scan_path')->nullable();
            $table->string('signed_scan_original_name')->nullable();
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
        Schema::dropIfExists('contracts');
        Schema::dropIfExists('contract_templates');
    }
};
