<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('prospects', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->string('display_name', 180);
            $table->boolean('is_company')->default(false);
            $table->string('company_name', 180)->nullable();
            $table->string('phone', 60)->nullable();
            $table->string('email', 160)->nullable();
            $table->string('city', 100)->nullable();
            $table->string('district', 120)->nullable();

            $table->string('status', 30)->default('new')->index();
            $table->string('lost_reason', 255)->nullable();
            $table->string('source', 40)->default('other')->index();
            $table->string('interest_type', 30)->default('buy');
            $table->unsignedBigInteger('budget_xaf')->default(0);

            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('commercial_zone_id')->nullable()->constrained('commercial_zones')->nullOnDelete();
            $table->foreignId('event_id')->nullable()->constrained('events')->nullOnDelete();
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->foreignId('contract_id')->nullable()->constrained('contracts')->nullOnDelete();

            $table->timestamp('next_action_at')->nullable();
            $table->timestamp('converted_at')->nullable();
            $table->text('notes')->nullable();

            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'assigned_to']);
            $table->index(['commercial_zone_id', 'status']);
        });

        Schema::create('prospect_activities', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('prospect_id')->constrained('prospects')->cascadeOnDelete();
            $table->string('type', 30)->default('note'); // note | call | email | visit | status_change | conversion
            $table->text('content');
            $table->timestamp('occurred_at')->useCurrent();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('prospect_activities');
        Schema::dropIfExists('prospects');
    }
};
