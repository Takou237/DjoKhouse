# Schéma relationnel (ERD) — DjoKhouse PostgreSQL 16

Raffinage détaillé de la **Figure 4** (p. 16) et de la **Table 4** du cahier des charges v1.0.

```mermaid
erDiagram
    users ||--o{ audit_logs : "génère"
    users ||--o{ notifications : "reçoit"
    users ||--o{ approval_requests : "demande/valide"
    users ||--o{ project_users : "assigné"

    clients ||--o{ client_contacts : "possède"
    clients ||--o{ client_documents : "justifie"
    clients ||--o{ client_notes : "historise"
    clients ||--o{ properties : "est_propriétaire"
    clients ||--o{ contracts : "signe"
    clients ||--o{ leads : "prospect"
    clients ||--o{ owner_statements : "reçoit_CRG"

    properties ||--o{ properties : "parent_id"
    properties ||--o{ property_media : "médias"
    properties ||--o{ contracts : "concerne"
    properties ||--o{ inspections : "EDL"
    properties ||--o{ maintenance_tickets : "incident"
    properties ||--o{ leads : "cible"

    projects ||--o{ project_users : "équipe"
    projects ||--o{ project_milestones : "jalons"
    projects ||--o{ project_tasks : "tâches"
    projects ||--o{ project_reports : "rapports"
    projects ||--o{ project_budget_lines : "budget"
    projects ||--o{ contracts : "rattache"
    projects ||--o{ transactions : "impute"
    projects ||--o{ maintenance_tickets : "concerne"

    contract_templates ||--o{ contracts : "instancie"
    contracts ||--o{ contract_versions : "versionne"
    contracts ||--o{ payment_schedules : "échéances"
    contracts ||--o{ deposits : "caution"
    contracts ||--o{ inspections : "EDL"
    contracts ||--o{ transactions : "lie"

    inspections ||--o{ inspection_items : "pièces"

    financial_accounts ||--o{ transactions : "mouvemente"
    categories ||--o{ categories : "parent_id"
    categories ||--o{ transactions : "classe"
    fiscal_periods ||--o{ transactions : "verrouille"
    tax_rates ||--o{ transactions : "taux_effet"
    payment_schedules ||--o{ transactions : "règle"
    owner_statements ||--o{ transactions : "reverse"
```

## Tables transverses clés

| Table | Rôle |
| :--- | :--- |
| `settings` | Paramètres DjoKhouse (identité, logo, cachet, RCCM, NIU, seuils validation, formats numérotation). |
| `tax_rates` | Historique des taux TVA / précompte avec `effective_from`, `effective_to` et règles d'exigibilité. |
| `number_sequences` | Compteurs atomiques (`prefix`, `year`, `last_value`) pour **RG-01**. |
| `approval_requests` | Circuit polymorphique de double validation (niveau 1 / DG, statut, motif). |
| `audit_logs` | Journal immuable append-only (avant/après JSONB, acteur, rôle, IP, user-agent, horodatage UTC). |
| `notifications` | Notifications in-app & file e-mail transactionnels. |

## Index & contraintes PostgreSQL recommandés
- **Partial unique indexes** sur les références (`WHERE deleted_at IS NULL`) pour rester compatible avec le *Soft Delete*.
- Contraintes `CHECK` sur les montants positifs (`amount_xaf >= 0`) et types de comptes/statuts.
- Trigger `BEFORE UPDATE OR DELETE ON audit_logs` levant une exception pour garantir l'immutabilité.
- Colonnes `tsvector` + index GIN sur `contracts` pour la recherche plein texte (Phase 2).
