<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\ClientContact;
use App\Models\ClientDocument;
use App\Models\ClientNote;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use App\Support\SequenceGenerator;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ClientController extends Controller
{
    use AuthorizesRequests;

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('viewAny', Client::class);

        $query = Client::query()->withCount(['contacts', 'documents', 'guarantors', 'propertiesOwned']);

        if ($request->boolean('with_archived')) {
            $query->withTrashed();
        }

        if (! $actor->can('clients.view') && $actor->can('clients.view_assigned')) {
            $query->where('created_by', $actor->id);
        }

        if ($search = trim((string) $request->input('search', ''))) {
            $like = '%'.$search.'%';
            $query->where(function ($q) use ($like): void {
                $q->where('display_name', 'like', $like)
                    ->orWhere('reference', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('rccm', 'like', $like)
                    ->orWhere('niu', 'like', $like)
                    ->orWhere('city', 'like', $like);
            });
        }

        if ($request->filled('is_company')) {
            $query->where('is_company', $request->boolean('is_company'));
        }

        if ($category = trim((string) $request->input('category', ''))) {
            $query->whereJsonContains('categories', $category);
        }

        if ($city = trim((string) $request->input('city', ''))) {
            $query->where('city', 'like', '%'.$city.'%');
        }

        $perPage = min(max((int) $request->input('per_page', 20), 1), 100);
        $paginator = $query->orderByDesc('id')->paginate($perPage);

        $statsBase = Client::query();
        if (! $actor->can('clients.view') && $actor->can('clients.view_assigned')) {
            $statsBase->where('created_by', $actor->id);
        }

        $stats = [
            'total' => (clone $statsBase)->count(),
            'individuals' => (clone $statsBase)->where('is_company', false)->count(),
            'companies' => (clone $statsBase)->where('is_company', true)->count(),
            'expiring_docs' => ClientDocument::query()
                ->whereNotNull('expires_at')
                ->whereDate('expires_at', '<=', now()->addDays(30)->toDateString())
                ->count(),
        ];

        return response()->json([
            'data' => collect($paginator->items())->map(fn (Client $c) => $this->transformClient($c))->values(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
            'stats' => $stats,
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('viewAny', Client::class);

        $query = Client::query()->orderBy('reference');
        if (! $actor->can('clients.view') && $actor->can('clients.view_assigned')) {
            $query->where('created_by', $actor->id);
        }
        if ($category = trim((string) $request->input('category', ''))) {
            $query->whereJsonContains('categories', $category);
        }
        if ($request->filled('is_company')) {
            $query->where('is_company', $request->boolean('is_company'));
        }

        $rows = $query->get();

        return response()->streamDownload(function () use ($rows): void {
            $handle = fopen('php://output', 'wb');
            if ($handle === false) {
                return;
            }
            fputcsv($handle, ['Reference', 'Type', 'Nom / Raison sociale', 'Categories', 'Telephone', 'Email', 'Ville', 'RCCM', 'NIU'], ';');
            foreach ($rows as $c) {
                fputcsv($handle, [
                    $c->reference,
                    $c->is_company ? 'Morale' : 'Physique',
                    $c->display_name,
                    implode(', ', $c->categories ?? []),
                    $c->phone ?? '',
                    $c->email ?? '',
                    $c->city ?? '',
                    $c->rccm ?? '',
                    $c->niu ?? '',
                ], ';');
            }
            fclose($handle);
        }, 'djokhouse-clients.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->authorize('create', Client::class);

        $data = $this->validateClient($request, false);
        $data['display_name'] = $this->computeDisplayName($data);

        $client = DB::transaction(function () use ($data, $actor): Client {
            $data['reference'] = SequenceGenerator::next('client');
            $data['created_by'] = $actor->id;

            /** @var Client $client */
            $client = Client::query()->create($data);

            return $client;
        });

        AuditLogger::log(
            'client_created',
            "Création du tiers {$client->reference} ({$client->display_name})",
            $client,
            $actor,
            ['reference' => $client->reference, 'is_company' => $client->is_company, 'categories' => $client->categories],
            $request,
            'clients',
        );

        return response()->json($this->transformClient($client, true), 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $client = Client::withTrashed()
            ->with([
                'contacts',
                'documents.uploader:id,name',
                'noteEntries.author:id,name',
                'guarantors:id,reference,display_name,phone,email',
                'propertiesOwned:id,reference,name,property_type,status,city,owner_id',
                'creator:id,name',
            ])
            ->withCount(['contacts', 'documents', 'guarantors', 'propertiesOwned'])
            ->findOrFail($id);

        $this->authorize('view', $client);

        return response()->json($this->transformClient($client, true));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        $data = $this->validateClient($request, true);
        $merged = array_merge($client->only([
            'is_company', 'first_name', 'last_name', 'company_name', 'display_name',
        ]), $data);
        $data['display_name'] = $this->computeDisplayName($merged);

        $before = $client->only(array_keys($data));
        $client->fill($data)->save();

        AuditLogger::log(
            'client_updated',
            "Mise à jour du tiers {$client->reference}",
            $client,
            $actor,
            ['before' => $before, 'after' => $client->only(array_keys($data))],
            $request,
            'clients',
        );

        $client->load(['contacts', 'documents.uploader:id,name', 'noteEntries.author:id,name', 'guarantors']);

        return response()->json($this->transformClient($client, true));
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $client = Client::query()->findOrFail($id);
        $this->authorize('archive', $client);

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $client->archive($data['reason'], $actor);

        AuditLogger::log(
            'client_archived',
            "Archivage du tiers {$client->reference}",
            $client,
            $actor,
            ['reason' => $data['reason']],
            $request,
            'clients',
        );

        return response()->json(['message' => 'Tiers archivé.', 'id' => $client->id]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $client = Client::withTrashed()->findOrFail($id);
        $this->authorize('restore', $client);

        $client->restoreArchive($actor);

        AuditLogger::log(
            'client_restored',
            "Restauration du tiers {$client->reference}",
            $client,
            $actor,
            [],
            $request,
            'clients',
        );

        return response()->json($this->transformClient($client, true));
    }

    public function storeContact(Request $request, int $id): JsonResponse
    {
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:160'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:60'],
            'secondary_phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:160'],
            'bank_name' => ['nullable', 'string', 'max:120'],
            'bank_account' => ['nullable', 'string', 'max:120'],
            'mobile_money_operator' => ['nullable', 'string', Rule::in(['mtn', 'orange'])],
            'mobile_money_number' => ['nullable', 'string', 'max:60'],
            'is_primary' => ['nullable', 'boolean'],
        ]);

        if (! empty($data['is_primary'])) {
            $client->contacts()->update(['is_primary' => false]);
        }

        $contact = $client->contacts()->create($data);

        return response()->json($contact, 201);
    }

    public function deleteContact(Request $request, int $id, int $contactId): JsonResponse
    {
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        ClientContact::query()
            ->where('client_id', $client->id)
            ->where('id', $contactId)
            ->firstOrFail()
            ->delete();

        return response()->json(null, 204);
    }

    public function attachGuarantor(Request $request, int $id): JsonResponse
    {
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        $data = $request->validate([
            'guarantor_id' => ['required', 'integer', 'exists:clients,id', Rule::notIn([$client->id])],
            'relationship' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $client->guarantors()->syncWithoutDetaching([
            $data['guarantor_id'] => [
                'relationship' => $data['relationship'] ?? null,
                'notes' => $data['notes'] ?? null,
            ],
        ]);

        return response()->json(['guarantors' => $client->guarantors()->get(['clients.id', 'reference', 'display_name', 'phone', 'email'])], 201);
    }

    public function detachGuarantor(Request $request, int $id, int $guarantorId): JsonResponse
    {
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        $client->guarantors()->detach($guarantorId);

        return response()->json(null, 204);
    }

    public function uploadDocument(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        $data = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'doc_type' => ['required', 'string', Rule::in(ClientDocument::DOC_TYPES)],
            'title' => ['nullable', 'string', 'max:180'],
            'expires_at' => ['nullable', 'date'],
        ]);

        try {
            $stored = PrivateStorage::store(
                file: $request->file('file'),
                directory: "clients/{$client->id}/{$data['doc_type']}",
                allowedMimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
                maxBytes: 10 * 1024 * 1024,
            );
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage(), 'code' => 'INVALID_FILE'], 422);
        }

        $doc = ClientDocument::query()->create([
            'client_id' => $client->id,
            'doc_type' => $data['doc_type'],
            'title' => $data['title'] ?? null,
            'disk' => $stored['disk'],
            'path' => $stored['path'],
            'original_name' => $stored['original_name'],
            'mime_type' => $stored['mime_type'],
            'size_bytes' => $stored['size_bytes'],
            'expires_at' => $data['expires_at'] ?? null,
            'uploaded_by' => $actor->id,
        ]);

        AuditLogger::log(
            'client_document_uploaded',
            "Upload document ({$doc->doc_type}) sur {$client->reference}",
            $client,
            $actor,
            ['document_id' => $doc->id, 'original_name' => $doc->original_name],
            $request,
            'clients',
        );

        return response()->json($this->transformDocument($doc), 201);
    }

    public function deleteDocument(Request $request, int $id, int $documentId): JsonResponse
    {
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        $doc = ClientDocument::query()
            ->where('client_id', $client->id)
            ->where('id', $documentId)
            ->firstOrFail();

        Storage::disk($doc->disk)->delete($doc->path);
        $doc->delete();

        return response()->json(null, 204);
    }

    public function storeNote(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $client = Client::query()->findOrFail($id);
        $this->authorize('update', $client);

        $data = $request->validate([
            'channel' => ['required', 'string', Rule::in(ClientNote::CHANNELS)],
            'content' => ['required', 'string', 'min:2', 'max:5000'],
            'occurred_at' => ['nullable', 'date'],
        ]);

        $note = ClientNote::query()->create([
            'client_id' => $client->id,
            'channel' => $data['channel'],
            'content' => $data['content'],
            'author_id' => $actor->id,
            'occurred_at' => $data['occurred_at'] ?? now(),
        ]);

        $note->load('author:id,name');

        return response()->json([
            'id' => $note->id,
            'channel' => $note->channel,
            'content' => $note->content,
            'author' => $note->author?->name,
            'occurred_at' => $note->occurred_at?->toIso8601String(),
        ], 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateClient(Request $request, bool $partial): array
    {
        $req = $partial ? 'sometimes' : 'required';
        $isCompany = $request->boolean('is_company');

        $rules = [
            'is_company' => [$req, 'boolean'],
            'categories' => [$req, 'array', 'min:1'],
            'categories.*' => ['string', Rule::in(Client::CATEGORIES)],
            'civility' => ['nullable', 'string', 'max:20'],
            'first_name' => [$partial ? 'sometimes' : ($isCompany ? 'nullable' : 'required'), 'nullable', 'string', 'max:120'],
            'last_name' => [$partial ? 'sometimes' : ($isCompany ? 'nullable' : 'required'), 'nullable', 'string', 'max:120'],
            'birth_date' => ['nullable', 'date'],
            'nationality' => ['nullable', 'string', 'max:100'],
            'profession' => ['nullable', 'string', 'max:120'],
            'employer' => ['nullable', 'string', 'max:160'],
            'monthly_income_xaf' => ['nullable', 'integer', 'min:0'],
            'id_type' => ['nullable', 'string', 'max:40'],
            'id_number' => ['nullable', 'string', 'max:100'],
            'company_name' => [$partial ? 'sometimes' : ($isCompany ? 'required' : 'nullable'), 'nullable', 'string', 'max:180'],
            'legal_form' => ['nullable', 'string', 'max:60'],
            'rccm' => [$partial ? 'sometimes' : ($isCompany ? 'required' : 'nullable'), 'nullable', 'string', 'max:120'],
            'niu' => [$partial ? 'sometimes' : ($isCompany ? 'required' : 'nullable'), 'nullable', 'string', 'max:120'],
            'headquarters_address' => ['nullable', 'string', 'max:255'],
            'legal_representative' => ['nullable', 'string', 'max:160'],
            'phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:160'],
            'city' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
            'supplier_specialty' => ['nullable', 'string', 'max:140'],
            'payment_terms' => ['nullable', 'string', 'max:160'],
            'supplier_rating' => ['nullable', 'integer', 'between:1,5'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ];

        return $request->validate($rules);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function computeDisplayName(array $data): string
    {
        if (! empty($data['is_company'])) {
            return trim((string) ($data['company_name'] ?? $data['display_name'] ?? 'Entreprise'));
        }

        $name = trim(implode(' ', array_filter([
            $data['first_name'] ?? null,
            $data['last_name'] ?? null,
        ])));

        return $name !== '' ? $name : trim((string) ($data['display_name'] ?? 'Client'));
    }

    /**
     * @return array<string, mixed>
     */
    private function transformClient(Client $c, bool $detailed = false): array
    {
        $base = [
            'id' => $c->id,
            'reference' => $c->reference,
            'is_company' => $c->is_company,
            'categories' => $c->categories ?? [],
            'display_name' => $c->display_name,
            'civility' => $c->civility,
            'first_name' => $c->first_name,
            'last_name' => $c->last_name,
            'birth_date' => $c->birth_date?->format('Y-m-d'),
            'nationality' => $c->nationality,
            'profession' => $c->profession,
            'employer' => $c->employer,
            'monthly_income_xaf' => $c->monthly_income_xaf,
            'id_type' => $c->id_type,
            'id_number' => $c->id_number,
            'company_name' => $c->company_name,
            'legal_form' => $c->legal_form,
            'rccm' => $c->rccm,
            'niu' => $c->niu,
            'headquarters_address' => $c->headquarters_address,
            'legal_representative' => $c->legal_representative,
            'phone' => $c->phone,
            'email' => $c->email,
            'city' => $c->city,
            'address' => $c->address,
            'supplier_specialty' => $c->supplier_specialty,
            'payment_terms' => $c->payment_terms,
            'supplier_rating' => $c->supplier_rating,
            'notes' => $c->notes,
            'contacts_count' => $c->contacts_count ?? 0,
            'documents_count' => $c->documents_count ?? 0,
            'guarantors_count' => $c->guarantors_count ?? 0,
            'properties_count' => $c->properties_owned_count ?? 0,
            'archive_reason' => $c->archive_reason,
            'deleted_at' => $c->deleted_at?->toIso8601String(),
            'created_at' => $c->created_at?->toIso8601String(),
        ];

        if ($detailed) {
            $base['contacts'] = $c->relationLoaded('contacts') ? $c->contacts->values() : [];
            $base['documents'] = $c->relationLoaded('documents')
                ? $c->documents->map(fn (ClientDocument $d) => $this->transformDocument($d))->values()
                : [];
            $base['note_entries'] = $c->relationLoaded('noteEntries')
                ? $c->noteEntries->map(fn (ClientNote $n) => [
                    'id' => $n->id,
                    'channel' => $n->channel,
                    'content' => $n->content,
                    'author' => $n->author?->name,
                    'occurred_at' => $n->occurred_at?->toIso8601String(),
                ])->values()
                : [];
            $base['guarantors'] = $c->relationLoaded('guarantors')
                ? $c->guarantors->map(fn (Client $g) => [
                    'id' => $g->id,
                    'reference' => $g->reference,
                    'display_name' => $g->display_name,
                    'phone' => $g->phone,
                    'email' => $g->email,
                    'relationship' => $g->pivot?->relationship,
                ])->values()
                : [];
            $base['properties_owned'] = $c->relationLoaded('propertiesOwned')
                ? $c->propertiesOwned->values()
                : [];
        }

        return $base;
    }

    /**
     * @return array<string, mixed>
     */
    private function transformDocument(ClientDocument $d): array
    {
        $isExpired = $d->expires_at !== null && $d->expires_at->isPast();
        $isExpiringSoon = $d->expires_at !== null && ! $isExpired && $d->expires_at->lte(now()->addDays(30));

        return [
            'id' => $d->id,
            'doc_type' => $d->doc_type,
            'title' => $d->title,
            'original_name' => $d->original_name,
            'mime_type' => $d->mime_type,
            'size_bytes' => $d->size_bytes,
            'expires_at' => $d->expires_at?->format('Y-m-d'),
            'is_expired' => $isExpired,
            'is_expiring_soon' => $isExpiringSoon,
            'url' => PrivateStorage::temporaryUrl($d->disk, $d->path, 30),
            'uploaded_by' => $d->relationLoaded('uploader') ? $d->uploader?->name : null,
            'created_at' => $d->created_at?->toIso8601String(),
        ];
    }
}
