<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\SequenceGenerator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use LogicException;
use Tests\TestCase;

final class SequenceAndArchiveTest extends TestCase
{
    use RefreshDatabase;

    public function test_sequence_generator_returns_unique_sequential_references_rg01(): void
    {
        $first = SequenceGenerator::next('property', 2026);
        $second = SequenceGenerator::next('property', 2026);
        $contractFirst = SequenceGenerator::next('contract', 2026);
        $nextYear = SequenceGenerator::next('property', 2027);

        $this->assertSame('DJK-BIEN-2026-0001', $first);
        $this->assertSame('DJK-BIEN-2026-0002', $second);
        $this->assertSame('DJK-CTR-2026-0001', $contractFirst);
        $this->assertSame('DJK-BIEN-2027-0001', $nextYear);
    }

    public function test_force_delete_is_blocked_by_archivable_trait_rg04(): void
    {
        $user = User::factory()->create();

        $this->expectException(LogicException::class);
        $user->forceDelete();
    }
}
