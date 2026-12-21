const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
const API_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, "");
export const API_BASE_URL = API_ORIGIN;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public errors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export async function ensureCsrfCookie(): Promise<void> {
  await fetch(`${API_ORIGIN}/sanctum/csrf-cookie`, {
    method: "GET",
    credentials: "include",
  });
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const method = (options.method ?? "GET").toUpperCase();

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    if (!getCookie("XSRF-TOKEN")) {
      await ensureCsrfCookie();
    }
  }

  const xsrf = getCookie("XSRF-TOKEN");

  const response = await fetch(`${API_BASE}${normalized}`, {
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    let payload: {
      message?: string;
      code?: string;
      errors?: Record<string, string[]>;
    } = {};
    try {
      payload = await response.json();
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(
      response.status,
      payload.message ?? `HTTP ${response.status}`,
      payload.code,
      payload.errors,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  timezone_storage: string;
  timezone_display: string;
  currency: string;
  timestamp_utc: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  commercial_zone_id?: number | null;
  commercial_zone_name?: string | null;
  service_location_id?: number | null;
  service_location_name?: string | null;
  project_id?: number | null;
  project_name?: string | null;
  locale: "fr" | "en";
  is_active: boolean;
  roles: string[];
  direct_permissions?: string[];
  permissions: string[];
  two_factor_enabled: boolean;
  two_factor_required: boolean;
  last_login_at: string | null;
  last_login_ip: string | null;
  is_locked: boolean;
  archive_reason: string | null;
  deleted_at: string | null;
  created_at: string | null;
}

export interface MeResponse {
  user: AuthUser;
  two_factor_verified: boolean;
  two_factor_setup_required: boolean;
  two_factor_required: boolean;
}

export interface RoleInfo {
  id: number;
  name: string;
  labels: { fr: string; en: string };
  two_factor_required: boolean;
  permissions: string[];
}

export interface AuditLogEntry {
  id: number;
  log_name: string;
  event: string | null;
  description: string;
  subject_type: string | null;
  subject_id: number | null;
  causer: { id: number; name: string; email: string } | null;
  role_name: string | null;
  ip_address: string | null;
  user_agent: string | null;
  properties: Record<string, unknown>;
  created_at: string | null;
}

export type PropertyOwnershipType = "own" | "mandate";
export type PropertyType =
  | "land"
  | "house"
  | "building"
  | "apartment"
  | "commercial"
  | "warehouse"
  | "parking";
export type PropertyStatus =
  | "available"
  | "reserved"
  | "rented"
  | "for_sale"
  | "sold"
  | "under_construction"
  | "maintenance"
  | "archived";

export type PropertyMediaCategory =
  | "photo"
  | "plan"
  | "land_title"
  | "certificate"
  | "urbanism"
  | "diagnostic"
  | "other";

export interface PropertyMediaItem {
  id: number;
  category: PropertyMediaCategory;
  title: string | null;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  is_primary: boolean;
  sort_order: number;
  url: string;
  uploaded_by: string | null;
  created_at: string | null;
}

export interface PropertyStatusHistoryItem {
  id: number;
  from_status: string | null;
  to_status: string;
  reason: string | null;
  actor: string | null;
  created_at: string | null;
}

export interface PropertyItem {
  id: number;
  reference: string;
  parent_id: number | null;
  parent: { id: number; reference: string; name: string } | null;
  name: string;
  ownership_type: PropertyOwnershipType;
  owner_id: number | null;
  owner_name: string | null;
  property_type: PropertyType;
  status: PropertyStatus;
  city: string;
  neighborhood: string | null;
  landmark: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  area_sqm: number | null;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: string | null;
  amenities: Record<string, boolean>;
  reference_rent_xaf: number | null;
  reference_sale_price_xaf: number | null;
  monthly_charges_xaf: number | null;
  deposit_amount_xaf: number | null;
  advance_months: number | null;
  land_title_number: string | null;
  description: string | null;
  children_count: number;
  primary_photo_url: string | null;
  archive_reason: string | null;
  deleted_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  creator?: { id: number; name: string } | null;
  media?: PropertyMediaItem[];
  children?: PropertyItem[];
  status_histories?: PropertyStatusHistoryItem[];
}

export interface PropertyListResponse {
  data: PropertyItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
  stats: {
    total: number;
    available: number;
    rented: number;
    for_sale: number;
    under_construction: number;
    maintenance: number;
  };
}

export interface PropertyTimelineEvent {
  type: string;
  title: string;
  description: string | null;
  actor: string | null;
  occurred_at: string | null;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (!getCookie("XSRF-TOKEN")) {
    await ensureCsrfCookie();
  }
  const xsrf = getCookie("XSRF-TOKEN");

  const response = await fetch(`${API_BASE}${normalized}`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
    },
    body: formData,
  });

  if (!response.ok) {
    let payload: { message?: string; code?: string; errors?: Record<string, string[]> } = {};
    try {
      payload = await response.json();
    } catch {
      // ignore
    }
    throw new ApiError(
      response.status,
      payload.message ?? `HTTP ${response.status}`,
      payload.code,
      payload.errors,
    );
  }

  return response.json() as Promise<T>;
}

export type ClientCategory =
  | "tenant"
  | "owner"
  | "buyer"
  | "prospect"
  | "guarantor"
  | "supplier"
  | "partner";

export type ClientDocType =
  | "cni"
  | "passport"
  | "residence_proof"
  | "payslip"
  | "bylaws"
  | "tax_clearance"
  | "rib"
  | "other";

export type ClientNoteChannel = "note" | "call" | "email" | "meeting";

export interface ClientContactItem {
  id: number;
  full_name: string;
  job_title: string | null;
  phone: string | null;
  secondary_phone: string | null;
  email: string | null;
  bank_name: string | null;
  bank_account: string | null;
  mobile_money_operator: "mtn" | "orange" | null;
  mobile_money_number: string | null;
  is_primary: boolean;
}

export interface ClientDocumentItem {
  id: number;
  doc_type: ClientDocType;
  title: string | null;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  expires_at: string | null;
  is_expired: boolean;
  is_expiring_soon: boolean;
  url: string;
  uploaded_by: string | null;
  created_at: string | null;
}

export interface ClientNoteItem {
  id: number;
  channel: ClientNoteChannel;
  content: string;
  author: string | null;
  occurred_at: string | null;
}

export interface ClientGuarantorItem {
  id: number;
  reference: string;
  display_name: string;
  phone: string | null;
  email: string | null;
  relationship: string | null;
}

export interface ClientItem {
  id: number;
  reference: string;
  is_company: boolean;
  categories: ClientCategory[];
  display_name: string;
  civility: string | null;
  first_name: string | null;
  last_name: string | null;
  birth_date: string | null;
  nationality: string | null;
  profession: string | null;
  employer: string | null;
  monthly_income_xaf: number | null;
  id_type: string | null;
  id_number: string | null;
  company_name: string | null;
  legal_form: string | null;
  rccm: string | null;
  niu: string | null;
  headquarters_address: string | null;
  legal_representative: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  supplier_specialty: string | null;
  payment_terms: string | null;
  supplier_rating: number | null;
  notes: string | null;
  contacts_count: number;
  documents_count: number;
  guarantors_count: number;
  properties_count: number;
  archive_reason: string | null;
  deleted_at: string | null;
  created_at: string | null;
  contacts?: ClientContactItem[];
  documents?: ClientDocumentItem[];
  note_entries?: ClientNoteItem[];
  guarantors?: ClientGuarantorItem[];
}

export interface ClientListResponse {
  data: ClientItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
  stats: {
    total: number;
    individuals: number;
    companies: number;
    expiring_docs: number;
  };
}

export const API_EXPORT_BASE = API_BASE;

export type ProjectType =
  | "promotion"
  | "subdivision"
  | "renovation"
  | "managed_mandate"
  | "custom";

export type ProjectStatus =
  | "draft"
  | "studying"
  | "approved"
  | "in_progress"
  | "on_hold"
  | "completed"
  | "cancelled";

export type ProjectMilestoneStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "delayed";

export type ProjectTaskPriority = "low" | "medium" | "high" | "urgent";
export type ProjectTaskStatus =
  | "todo"
  | "in_progress"
  | "review"
  | "done"
  | "blocked";

export type ProjectReportPhase = "before" | "during" | "after" | "general";

export type ProjectDocCategory =
  | "plan"
  | "permit"
  | "quote"
  | "contract"
  | "report"
  | "photo"
  | "other";

export interface ProjectManagerRef {
  id: number;
  name: string;
  email: string;
}

export interface ProjectBudgetSummary {
  planned_expenses_xaf: number;
  actual_expenses_xaf: number;
  expense_variance_xaf: number;
  planned_income_xaf: number;
  actual_income_xaf: number;
  income_variance_xaf: number;
  planned_margin_xaf: number;
  actual_margin_xaf: number;
}

export interface ProjectSummaryItem {
  id: number;
  reference: string;
  code: string | null;
  title: string;
  type: ProjectType;
  city: string | null;
  district: string | null;
  status: ProjectStatus;
  progress_percent: number;
  start_date_planned: string | null;
  end_date_planned: string | null;
  budget_planned_xaf: number;
  budget_actual_xaf: number;
  revenue_planned_xaf: number;
  revenue_actual_xaf: number;
  manager: ProjectManagerRef | null;
  deleted_at: string | null;
  archive_reason: string | null;
  created_at: string | null;
}

export interface ProjectListResponse {
  data: ProjectSummaryItem[];
  counts_by_status: Record<ProjectStatus, number>;
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface ProjectBudgetLineItem {
  id: number;
  type: "expense" | "income";
  category: string;
  label: string;
  planned_amount_xaf: number;
  actual_amount_xaf: number;
  variance_xaf: number;
  notes: string | null;
}

export interface ProjectMilestoneItem {
  id: number;
  title: string;
  description: string | null;
  due_date: string | null;
  completed_at: string | null;
  status: ProjectMilestoneStatus;
  sort_order: number;
}

export interface ProjectTaskItem {
  id: number;
  milestone_id: number | null;
  depends_on_task_id: number | null;
  assigned_to: number | null;
  assignee_name: string | null;
  title: string;
  description: string | null;
  priority: ProjectTaskPriority;
  status: ProjectTaskStatus;
  due_date: string | null;
  progress_percent: number;
}

export interface ProjectReportItem {
  id: number;
  report_date: string;
  title: string;
  summary: string | null;
  phase: ProjectReportPhase;
  author_name: string | null;
  photo_url: string | null;
  original_name: string | null;
}

export interface ProjectDocumentItem {
  id: number;
  category: ProjectDocCategory;
  title: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  uploader_name: string | null;
  download_url: string;
  created_at: string | null;
}

export interface ProjectStatusHistoryItem {
  id: number;
  from_status: ProjectStatus | null;
  to_status: ProjectStatus;
  reason: string | null;
  actor_name: string | null;
  created_at: string | null;
}

export interface ProjectDetailItem {
  id: number;
  reference: string;
  code: string | null;
  title: string;
  type: ProjectType;
  description: string | null;
  city: string | null;
  district: string | null;
  address: string | null;
  project_manager_id: number | null;
  manager: ProjectManagerRef | null;
  start_date_planned: string | null;
  end_date_planned: string | null;
  start_date_actual: string | null;
  end_date_actual: string | null;
  status: ProjectStatus;
  allowed_transitions: ProjectStatus[];
  budget_planned_xaf: number;
  revenue_planned_xaf: number;
  budget_summary: ProjectBudgetSummary;
  progress_percent: number;
  team: Array<{
    id: number;
    name: string;
    email: string;
    role_in_project: string;
  }>;
  clients: Array<{
    id: number;
    reference: string;
    display_name: string;
    is_company: boolean;
    categories: string[];
    role_in_project: string;
  }>;
  properties: Array<{
    id: number;
    reference: string;
    name: string;
    city: string | null;
    property_type: string;
    status: string;
  }>;
  status_histories: ProjectStatusHistoryItem[];
  budget_lines: ProjectBudgetLineItem[];
  milestones: ProjectMilestoneItem[];
  tasks: ProjectTaskItem[];
  reports: ProjectReportItem[];
  documents: ProjectDocumentItem[];
  deleted_at: string | null;
  archive_reason: string | null;
  created_at: string | null;
}

export type ContractType =
  | "lease_furnished"
  | "lease_unfurnished"
  | "lease_commercial"
  | "lease_seasonal"
  | "management_mandate"
  | "sale_mandate"
  | "sale_agreement"
  | "works_contract";

export type ContractStatus =
  | "draft"
  | "in_review"
  | "validated"
  | "active"
  | "expired"
  | "terminated";

export interface ContractTemplateItem {
  id: number;
  code: string;
  type: ContractType;
  name: string;
  locale: "fr" | "en";
  body_html: string;
  version: number;
}

export interface ContractItem {
  id: number;
  reference: string;
  template_id: number | null;
  template_name: string | null;
  locale: "fr" | "en";
  type: ContractType;
  title: string;
  property_id: number | null;
  property_name: string | null;
  property_reference: string | null;
  client_id: number | null;
  client_name: string | null;
  owner_id: number | null;
  guarantor_id: number | null;
  project_id: number | null;
  project_reference: string | null;
  start_date: string | null;
  end_date: string | null;
  notice_period_days: number;
  rent_amount_xaf: number;
  deposit_amount_xaf: number;
  advance_months: number;
  commission_rate_bps: number | null;
  total_amount_xaf: number;
  status: ContractStatus;
  is_stamped: boolean;
  validated_at: string | null;
  validator_name: string | null;
  special_clauses: string | null;
  dgi_reference: string | null;
  dgi_registered_at: string | null;
  dgi_amount_xaf: number | null;
  pdf_url: string | null;
  signed_scan_url: string | null;
  signed_scan_original_name: string | null;
  rendered_preview_html?: string;
  deleted_at: string | null;
  archive_reason: string | null;
  created_at: string | null;
}

export interface ContractListResponse {
  data: ContractItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface FinancialAccountItem {
  id: number;
  name: string;
  type: "cash" | "bank" | "mobile_money";
  provider: string | null;
  account_number: string | null;
  initial_balance_xaf: number;
  current_balance_xaf: number;
  currency: string;
  is_active: boolean;
}

export interface FinancialCategoryItem {
  id: number;
  parent_id: number | null;
  type: "income" | "expense";
  code: string | null;
  name_fr: string;
  name_en: string;
  requires_receipt: boolean;
  is_deposit: boolean;
  is_active: boolean;
}

export interface TransactionItem {
  id: number;
  reference: string;
  type: "income" | "expense" | "transfer_out" | "transfer_in";
  transfer_group_id: string | null;
  account_id: number;
  account_name: string | null;
  category_id: number | null;
  category_name_fr: string | null;
  category_name_en: string | null;
  scope: "own" | "mandant";
  payment_method: string;
  payment_reference: string | null;
  amount_xaf: number;
  transaction_date: string;
  label: string;
  notes: string | null;
  receipt_url: string | null;
  receipt_original_name: string | null;
  status: "pending" | "validated" | "rejected";
  creator_name: string | null;
}

export interface TreasuryReportRow {
  category_id: number | null;
  code: string | null;
  name_fr: string;
  name_en: string;
  type: "income" | "expense";
  total_xaf: number;
  count: number;
}

export interface DashboardKpisResponse {
  role: string | null;
  permissions_scope: {
    finance: boolean;
    properties: boolean;
    projects: boolean;
    contracts: boolean;
    clients: boolean;
  };
  kpis: {
    total_balance_xaf: number;
    income_xaf: number;
    expense_xaf: number;
    total_properties: number;
    rented_properties: number;
    occupancy_rate: number;
    total_clients: number;
    projects_total: number;
    projects_in_progress: number;
    projects_completed: number;
  };
  expiring_counts: {
    d30: number;
    d60: number;
    d90: number;
  };
  expiring_contracts: Array<{
    id: number;
    reference: string;
    title: string;
    end_date: string | null;
    property_name: string | null;
    client_name: string | null;
  }>;
  accounts_summary: Array<{
    id: number;
    name: string;
    type: "cash" | "bank" | "mobile_money";
    balance_xaf: number;
  }>;
  monthly_cashflow: Array<{
    month: string;
    label: string;
    income_xaf: number;
    expense_xaf: number;
  }>;
  category_breakdown: Array<{
    name_fr: string;
    name_en: string;
    type: "income" | "expense";
    total_xaf: number;
  }>;
}

export type QuoteStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "rejected"
  | "converted"
  | "expired";

export type InvoiceStatus = "unpaid" | "partial" | "paid" | "cancelled";
export type InvoiceValidationStatus = "pending" | "validated" | "rejected";
export type InvoiceSource = "in_person" | "commercial_online" | "client_self";

export interface BillingLineItem {
  id?: number;
  property_id?: number | null;
  label: string;
  description?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  unit_price_xaf: number;
  quantity: number;
  line_total_xaf?: number;
}

export interface InvoicePaymentItem {
  id: number;
  receipt_number: string;
  amount_xaf: number;
  payment_method: string;
  treasury_account_id: number | null;
  treasury_account_name: string | null;
  transaction_id: number | null;
  is_advance: boolean;
  received_at: string | null;
  reference: string | null;
  comment: string | null;
  receiver_name: string | null;
  proof_url: string | null;
  proof_original_name: string | null;
  cancelled_at: string | null;
}

export interface QuoteItem {
  id: number;
  reference: string;
  locale: "fr" | "en";
  title: string;
  client_id: number | null;
  client_name: string | null;
  client_phone: string | null;
  client_email: string | null;
  property_id: number | null;
  property: { id: number; reference: string; name: string } | null;
  project_id: number | null;
  commercial_id: number | null;
  commercial: { id: number; name: string } | null;
  issue_date: string | null;
  valid_until: string | null;
  subtotal_xaf: number;
  discount_xaf: number;
  apply_vat: boolean;
  vat_rate_bps: number;
  vat_amount_xaf: number;
  apply_withholding: boolean;
  withholding_rate_bps: number;
  withholding_amount_xaf: number;
  total_ttc_xaf: number;
  net_payable_xaf: number;
  status: QuoteStatus;
  converted_invoice_id: number | null;
  converted_invoice: { id: number; reference: string; status: string } | null;
  notes?: string | null;
  terms?: string | null;
  items?: BillingLineItem[];
  deleted_at: string | null;
  archive_reason: string | null;
  created_at: string | null;
}

export interface InvoiceItem {
  id: number;
  reference: string;
  quote_id: number | null;
  quote_reference: string | null;
  locale: "fr" | "en";
  title: string;
  source: InvoiceSource;
  client_id: number | null;
  client_name: string | null;
  client_phone: string | null;
  client_email: string | null;
  property_id: number | null;
  property: { id: number; reference: string; name: string } | null;
  project_id: number | null;
  contract_id: number | null;
  commercial_id: number | null;
  commercial: { id: number; name: string } | null;
  invoice_date: string | null;
  due_date: string | null;
  subtotal_xaf: number;
  discount_xaf: number;
  apply_vat: boolean;
  vat_rate_bps: number;
  vat_amount_xaf: number;
  apply_withholding: boolean;
  withholding_rate_bps: number;
  withholding_amount_xaf: number;
  total_ttc_xaf: number;
  net_payable_xaf: number;
  amount_paid_xaf: number;
  balance_due_xaf: number;
  declared_advance_xaf: number;
  commission_amount_xaf: number;
  status: InvoiceStatus;
  validation_status: InvoiceValidationStatus;
  validated_by: number | null;
  validator_name: string | null;
  validated_at: string | null;
  rejection_reason: string | null;
  cancel_reason: string | null;
  notes?: string | null;
  terms?: string | null;
  items?: BillingLineItem[];
  payments?: InvoicePaymentItem[];
  deleted_at: string | null;
  archive_reason: string | null;
  created_at: string | null;
}

export interface InvoiceListResponse {
  data: InvoiceItem[];
  summary: {
    total_invoiced_xaf: number;
    total_paid_xaf: number;
    total_due_xaf: number;
    pending_validation_count: number;
    unpaid_count: number;
  };
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface QuoteListResponse {
  data: QuoteItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export type CommercialEventType =
  | "trade_show"
  | "open_house"
  | "field_trip"
  | "webinar"
  | "group_visit"
  | "other";

export type CommercialEventStatus =
  | "upcoming"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface CommercialZoneAssignmentItem {
  id: number;
  user_id: number;
  user_name: string | null;
  monthly_prospect_target: number;
  monthly_sales_target_xaf: number;
  is_active: boolean;
}

export interface CommercialZoneItem {
  id: number;
  name: string;
  city: string;
  districts: string | null;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  is_active: boolean;
  events_count: number;
  assignments: CommercialZoneAssignmentItem[];
  deleted_at: string | null;
}

export interface EventTeamMemberItem {
  id: number;
  user_id: number;
  user_name: string | null;
  role: string;
  attendance_status: "expected" | "present" | "absent";
}

export interface CommercialEventItem {
  id: number;
  reference: string;
  title: string;
  type: CommercialEventType;
  status: CommercialEventStatus;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  venue: string | null;
  address: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  zone_id: number | null;
  zone: { id: number; name: string; city: string } | null;
  budget_planned_xaf: number;
  budget_actual_xaf: number;
  prospect_target: number;
  prospects_collected: number;
  summary: string | null;
  team: EventTeamMemberItem[];
  deleted_at: string | null;
}

export interface CommercialEventListResponse {
  data: CommercialEventItem[];
  counts: {
    all: number;
    upcoming: number;
    in_progress: number;
    completed: number;
    cancelled: number;
  };
}

export interface CommercialPerformanceItem {
  user_id: number;
  name: string;
  email: string;
  role: string | null;
  zones: string[];
  events_count: number;
  quotes_count: number;
  invoices_count: number;
  invoiced_xaf: number;
  collected_xaf: number;
  commissions_xaf: number;
}

export type ProspectStatus =
  | "new"
  | "contacted"
  | "qualified"
  | "visit_scheduled"
  | "negotiation"
  | "converted"
  | "lost";

export type ProspectSource =
  | "event"
  | "zone"
  | "social_media"
  | "referral"
  | "website"
  | "walk_in"
  | "other";

export type ProspectInterestType =
  | "rent"
  | "buy"
  | "invest"
  | "construction"
  | "other";

export interface ProspectActivityItem {
  id: number;
  type: "note" | "call" | "email" | "visit" | "status_change" | "conversion";
  content: string;
  occurred_at: string | null;
  author_name: string | null;
}

export interface ProspectItem {
  id: number;
  reference: string;
  display_name: string;
  is_company: boolean;
  company_name: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  district: string | null;
  status: ProspectStatus;
  lost_reason: string | null;
  source: ProspectSource;
  interest_type: ProspectInterestType;
  budget_xaf: number;
  assigned_to: number | null;
  assignee: { id: number; name: string; email: string } | null;
  commercial_zone_id: number | null;
  zone: { id: number; name: string; city: string } | null;
  event_id: number | null;
  event: { id: number; reference: string; title: string; status: string } | null;
  property_id: number | null;
  property: {
    id: number;
    reference: string;
    name: string;
    city: string | null;
    district: string | null;
    property_type: string;
  } | null;
  client_id: number | null;
  client: {
    id: number;
    reference: string;
    display_name: string;
    categories: string[];
  } | null;
  contract_id: number | null;
  next_action_at: string | null;
  converted_at: string | null;
  notes: string | null;
  archived: boolean;
  activities?: ProspectActivityItem[];
  created_at: string | null;
  updated_at: string | null;
}

export interface ProspectListResponse {
  data: ProspectItem[];
  counts_by_status: Record<ProspectStatus, number>;
  stats: {
    total: number;
    pipeline_xaf: number;
    negotiation: number;
    converted: number;
    conversion_rate: number;
  };
}

export interface MapMarkerItem {
  kind: "property" | "service" | "zone";
  id: number;
  reference: string;
  title: string;
  category: string;
  status: string;
  ownership_type?: string;
  city: string | null;
  district: string | null;
  address: string | null;
  phone?: string | null;
  email?: string | null;
  description?: string | null;
  latitude: number;
  longitude: number;
  area_sqm?: number | null;
  reference_rent_xaf?: number | null;
  reference_sale_price_xaf?: number | null;
  land_title_number?: string | null;
  parcel_geojson?: Record<string, unknown> | null;
}

export interface MapMarkersResponse {
  markers: MapMarkerItem[];
  summary: {
    properties_count: number;
    services_count: number;
    zones_count: number;
    unmapped_properties_count: number;
  };
}

export type ReportCategory =
  | "field"
  | "commercial"
  | "event"
  | "construction"
  | "financial"
  | "land"
  | "weekly"
  | "monthly"
  | "other";

export type ReportStatus = "draft" | "submitted" | "validated" | "archived";

export interface ReportItem {
  id: number;
  reference: string;
  title: string;
  category: ReportCategory;
  status: ReportStatus;
  period_start: string | null;
  period_end: string | null;
  summary: string | null;
  file_name: string | null;
  file_size: number | null;
  has_file: boolean;
  download_url: string | null;
  author: { id: number; name: string } | null;
  reviewer: { id: number; name: string } | null;
  reviewed_at: string | null;
  review_comment: string | null;
  archived: boolean;
  created_at: string | null;
}

export interface ReportListResponse {
  data: ReportItem[];
  counts_by_status: Record<ReportStatus, number>;
  stats: {
    total: number;
    submitted: number;
    validated: number;
    draft: number;
  };
}

export type AttendanceStatus =
  | "present"
  | "late"
  | "absent"
  | "leave"
  | "field_mission"
  | "remote";

export type AttendanceMode = "office" | "field" | "remote";

export interface AttendanceRecordItem {
  id: number;
  user_id: number;
  user: { id: number; name: string; email: string } | null;
  work_date: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
  worked_minutes: number;
  status: AttendanceStatus;
  work_mode: AttendanceMode;
  latitude: number | null;
  longitude: number | null;
  note: string | null;
}

export interface AttendanceMeResponse {
  today: AttendanceRecordItem | null;
  history: AttendanceRecordItem[];
  stats: {
    month_minutes: number;
    month_hours: number;
    days_logged: number;
  };
}

export interface AttendanceTeamResponse {
  data: AttendanceRecordItem[];
  stats: {
    total: number;
    present: number;
    late: number;
    total_hours: number;
  };
}

export type LandLegalStatus =
  | "tf_established"
  | "subdivision_in_progress"
  | "registration_in_progress"
  | "abandonment_cert"
  | "sale_convention";

export type LandDevelopmentStage =
  | "acquisition"
  | "subdivision_study"
  | "demarcation_vrd"
  | "marketing"
  | "notarial_closing"
  | "delivered";

export type LandNotaryStep =
  | "technical_file"
  | "urbanism_cert"
  | "sale_deed"
  | "dgi_registration"
  | "mutation_tf"
  | "title_withdrawn";

export interface LandDossierItem {
  id: number;
  reference: string;
  property_id: number | null;
  property: {
    id: number;
    reference: string;
    name: string;
    city: string | null;
    neighborhood: string | null;
    status: string;
  } | null;
  title: string;
  land_title_number: string | null;
  lot_number: string | null;
  conservation_office: string | null;
  area_sqm: number | null;
  legal_status: LandLegalStatus;
  development_stage: LandDevelopmentStage;
  notary_name: string | null;
  notary_phone: string | null;
  notary_step: LandNotaryStep;
  encumbrances: string | null;
  acquisition_price_xaf: number;
  notes: string | null;
  creator_name: string | null;
  archive_reason: string | null;
  deleted_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}
