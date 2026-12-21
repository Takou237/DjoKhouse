<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->string('code', 40)->nullable()->index();
            $table->string('title');
            $table->string('type', 32)->index(); // promotion, subdivision, renovation, managed_mandate, custom
            $table->text('description')->nullable();
            $table->string('city', 120)->nullable()->index();
            $table->string('district', 120)->nullable();
            $table->string('address')->nullable();
            $table->foreignId('project_manager_id')->nullable()->constrained('users')->nullOnDelete();
            $table->date('start_date_planned')->nullable();
            $table->date('end_date_planned')->nullable();
            $table->date('start_date_actual')->nullable();
            $table->date('end_date_actual')->nullable();
            $table->string('status', 32)->default('draft')->index();
            $table->unsignedBigInteger('budget_planned_xaf')->default(0);
            $table->unsignedBigInteger('revenue_planned_xaf')->default(0);
            $table->unsignedTinyInteger('progress_percent')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('project_status_histories', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->string('from_status', 32)->nullable();
            $table->string('to_status', 32);
            $table->text('reason')->nullable();
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('project_users', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role_in_project', 40)->default('member');
            $table->timestamps();
            $table->unique(['project_id', 'user_id']);
        });

        Schema::create('project_clients', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('client_id')->constrained('clients')->cascadeOnDelete();
            $table->string('role_in_project', 40)->default('beneficiary');
            $table->timestamps();
            $table->unique(['project_id', 'client_id']);
        });

        Schema::create('project_properties', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained('properties')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['project_id', 'property_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_properties');
        Schema::dropIfExists('project_clients');
        Schema::dropIfExists('project_users');
        Schema::dropIfExists('project_status_histories');
        Schema::dropIfExists('projects');
    }
};
