<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('commercial_zones', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 160);
            $table->string('city', 120);
            $table->string('districts')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('commercial_zone_assignments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('zone_id')->constrained('commercial_zones')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->unsignedInteger('monthly_prospect_target')->default(0);
            $table->unsignedBigInteger('monthly_sales_target_xaf')->default(0);
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['zone_id', 'user_id']);
        });

        Schema::create('events', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->string('title', 200);
            $table->string('type', 40)->default('open_house')->index(); // trade_show | open_house | field_trip | webinar | group_visit | other
            $table->string('status', 24)->default('upcoming')->index(); // upcoming | in_progress | completed | cancelled
            $table->text('description')->nullable();
            $table->dateTime('starts_at')->index();
            $table->dateTime('ends_at')->nullable();
            $table->string('venue', 200)->nullable();
            $table->string('address')->nullable();
            $table->string('city', 120)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->foreignId('zone_id')->nullable()->constrained('commercial_zones')->nullOnDelete();
            $table->unsignedBigInteger('budget_planned_xaf')->default(0);
            $table->unsignedBigInteger('budget_actual_xaf')->default(0);
            $table->unsignedInteger('prospect_target')->default(0);
            $table->unsignedInteger('prospects_collected')->default(0);
            $table->text('summary')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('event_team_members', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('event_id')->constrained('events')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role', 80)->default('commercial');
            $table->string('attendance_status', 24)->default('expected'); // expected | present | absent
            $table->timestamps();

            $table->unique(['event_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_team_members');
        Schema::dropIfExists('events');
        Schema::dropIfExists('commercial_zone_assignments');
        Schema::dropIfExists('commercial_zones');
    }
};
