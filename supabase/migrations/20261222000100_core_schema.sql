-- =============================================================================
-- HireFlow Milestone 1 — Core Schema (All 26 Normalized Tables)
-- PostgreSQL 15+ / Supabase
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. organizations
CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  is_demo boolean NOT NULL DEFAULT false,
  expires_at timestamptz,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. profiles (linked 1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  email text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Auto-create profile row when a new auth user signs up (email or anonymous)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', CASE WHEN NEW.is_anonymous THEN 'Demo Visitor' ELSE split_part(COALESCE(NEW.email, 'User'), '@', 1) END),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. organization_members (FK to employees added below after employees exists)
CREATE TABLE public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'hr_manager', 'employee')),
  employee_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

-- 4. departments (head_employee_id FK added after employees exists)
CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  head_employee_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

-- 5. positions
CREATE TABLE public.positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  title text NOT NULL,
  level text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, title)
);

-- 6. employees
CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_code text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  full_name text GENERATED ALWAYS AS (trim(first_name || ' ' || last_name)) STORED,
  email text NOT NULL,
  normalized_email text GENERATED ALWAYS AS (lower(trim(email))) STORED,
  phone text,
  normalized_phone text,
  city text,
  country text,
  office_location text,
  avatar_url text,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  position_id uuid REFERENCES public.positions(id) ON DELETE SET NULL,
  manager_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  employment_type text NOT NULL DEFAULT 'full_time'
    CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'intern')),
  work_arrangement text NOT NULL DEFAULT 'hybrid'
    CHECK (work_arrangement IN ('onsite', 'hybrid', 'remote')),
  joining_date date,
  employment_status text NOT NULL DEFAULT 'onboarding'
    CHECK (employment_status IN ('onboarding', 'active', 'on_leave', 'inactive', 'archived')),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Add deferred FKs pointing to employees
ALTER TABLE public.organization_members
  ADD CONSTRAINT fk_organization_members_employee
  FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE public.departments
  ADD CONSTRAINT fk_departments_head_employee
  FOREIGN KEY (head_employee_id) REFERENCES public.employees(id) ON DELETE SET NULL;

-- 7. employee_drafts
CREATE TABLE public.employee_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  step integer NOT NULL DEFAULT 1 CHECK (step BETWEEN 1 AND 4),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. onboarding_records
CREATE TABLE public.onboarding_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  assigned_hr_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  current_stage text NOT NULL DEFAULT 'application_received'
    CHECK (current_stage IN (
      'application_received',
      'employee_details',
      'documents_pending',
      'documents_under_review',
      'verification_complete',
      'account_setup',
      'ready_to_join',
      'completed'
    )),
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  completed_at timestamptz,
  reopened_count integer NOT NULL DEFAULT 0 CHECK (reopened_count >= 0),
  required_document_count integer NOT NULL DEFAULT 0 CHECK (required_document_count >= 0),
  approved_document_count integer NOT NULL DEFAULT 0 CHECK (approved_document_count >= 0),
  total_step_count integer NOT NULL DEFAULT 0 CHECK (total_step_count >= 0),
  completed_step_count integer NOT NULL DEFAULT 0 CHECK (completed_step_count >= 0),
  total_task_count integer NOT NULL DEFAULT 0 CHECK (total_task_count >= 0),
  completed_task_count integer NOT NULL DEFAULT 0 CHECK (completed_task_count >= 0),
  progress_percentage integer NOT NULL DEFAULT 0 CHECK (progress_percentage BETWEEN 0 AND 100),
  internal_notes text,
  last_status_update timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, employee_id)
);

-- 9. onboarding_steps
CREATE TABLE public.onboarding_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  onboarding_id uuid NOT NULL REFERENCES public.onboarding_records(id) ON DELETE CASCADE,
  step_key text NOT NULL,
  title text NOT NULL,
  stage text NOT NULL
    CHECK (stage IN (
      'application_received',
      'employee_details',
      'documents_pending',
      'documents_under_review',
      'verification_complete',
      'account_setup',
      'ready_to_join',
      'completed'
    )),
  is_required boolean NOT NULL DEFAULT true,
  is_completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (onboarding_id, step_key)
);

-- 10. document_types
CREATE TABLE public.document_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  description text,
  is_mandatory_default boolean NOT NULL DEFAULT false,
  requires_expiration boolean NOT NULL DEFAULT false,
  default_expiry_warning_days integer NOT NULL DEFAULT 30 CHECK (default_expiry_warning_days >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name)
);

-- 11. position_document_requirements
CREATE TABLE public.position_document_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  position_id uuid NOT NULL REFERENCES public.positions(id) ON DELETE CASCADE,
  document_type_id uuid NOT NULL REFERENCES public.document_types(id) ON DELETE CASCADE,
  is_mandatory boolean NOT NULL DEFAULT true,
  requires_expiration boolean NOT NULL DEFAULT false,
  UNIQUE (position_id, document_type_id)
);

-- 12. employee_document_requirements
CREATE TABLE public.employee_document_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  document_type_id uuid NOT NULL REFERENCES public.document_types(id) ON DELETE CASCADE,
  is_mandatory boolean NOT NULL DEFAULT true,
  requires_expiration boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'position_template'
    CHECK (source IN ('position_template', 'custom')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, document_type_id)
);

-- 13. employee_documents (current_version_id FK added after document_versions exists)
CREATE TABLE public.employee_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  document_type_id uuid NOT NULL REFERENCES public.document_types(id) ON DELETE RESTRICT,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'missing'
    CHECK (status IN (
      'missing',
      'uploaded',
      'pending_review',
      'approved',
      'rejected',
      'expiring_soon',
      'expired'
    )),
  current_version_id uuid,
  expires_at date,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 14. document_versions
CREATE TABLE public.document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.employee_documents(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  file_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes >= 0),
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version_number)
);

-- Add deferred FK from employee_documents.current_version_id -> document_versions.id
ALTER TABLE public.employee_documents
  ADD CONSTRAINT fk_employee_documents_current_version
  FOREIGN KEY (current_version_id) REFERENCES public.document_versions(id) ON DELETE SET NULL;

-- 15. document_reviews
CREATE TABLE public.document_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.employee_documents(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.document_versions(id) ON DELETE SET NULL,
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected', 'replacement_requested')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 16. leave_types
CREATE TABLE public.leave_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  default_days integer NOT NULL DEFAULT 15 CHECK (default_days >= 0),
  is_paid boolean NOT NULL DEFAULT true,
  UNIQUE (organization_id, name)
);

-- 17. leave_balances
CREATE TABLE public.leave_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id uuid NOT NULL REFERENCES public.leave_types(id) ON DELETE CASCADE,
  year integer NOT NULL,
  allocated_days numeric(5,1) NOT NULL DEFAULT 0,
  used_days numeric(5,1) NOT NULL DEFAULT 0,
  remaining_days numeric(5,1) NOT NULL DEFAULT 0,
  UNIQUE (employee_id, leave_type_id, year)
);

-- 18. leave_requests
CREATE TABLE public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id uuid NOT NULL REFERENCES public.leave_types(id) ON DELETE RESTRICT,
  start_date date NOT NULL,
  end_date date NOT NULL,
  working_days numeric(5,1) NOT NULL CHECK (working_days > 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reason text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

-- 19. holidays
CREATE TABLE public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  holiday_date date NOT NULL,
  is_recurring boolean NOT NULL DEFAULT false,
  UNIQUE (organization_id, holiday_date, name)
);

-- 20. tasks
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE,
  onboarding_id uuid REFERENCES public.onboarding_records(id) ON DELETE CASCADE,
  assignee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'in_progress', 'completed', 'blocked')),
  priority text NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 21. task_comments
CREATE TABLE public.task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 22. notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 23. activity_logs (append-only audit stream)
CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  previous_values jsonb,
  updated_values jsonb,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 24. automation_rules
CREATE TABLE public.automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  rule_key text NOT NULL,
  name text NOT NULL,
  trigger_event text NOT NULL,
  action_description text,
  is_enabled boolean NOT NULL DEFAULT true,
  is_essential boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, rule_key)
);

-- 25. automation_executions
CREATE TABLE public.automation_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  rule_id uuid NOT NULL REFERENCES public.automation_rules(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'failed', 'skipped')),
  payload jsonb,
  error_message text,
  executed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, idempotency_key)
);

-- 26. demo_workspaces
CREATE TABLE public.demo_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_bytes_used bigint NOT NULL DEFAULT 0 CHECK (storage_bytes_used >= 0),
  storage_limit_bytes bigint NOT NULL DEFAULT 26214400 CHECK (storage_limit_bytes > 0),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- Partial Unique Constraints, Fuzzy Search & Composite Performance Indexes
-- =============================================================================

-- Exact duplicate prevention on active (non-deleted) employees
CREATE UNIQUE INDEX idx_employees_org_normalized_email_active
  ON public.employees (organization_id, normalized_email)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX idx_employees_org_code_active
  ON public.employees (organization_id, employee_code)
  WHERE deleted_at IS NULL;

-- One active document per (employee_id, document_type_id)
CREATE UNIQUE INDEX idx_employee_documents_active_per_type
  ON public.employee_documents (organization_id, employee_id, document_type_id)
  WHERE archived_at IS NULL;

-- Fuzzy name matching via pg_trgm & normalized phone lookup
CREATE INDEX idx_employees_full_name_trgm
  ON public.employees USING gin (full_name gin_trgm_ops);

CREATE INDEX idx_employees_org_normalized_phone
  ON public.employees (organization_id, normalized_phone)
  WHERE normalized_phone IS NOT NULL;

-- Operational composite indexes
CREATE INDEX idx_org_members_user_org
  ON public.organization_members (user_id, organization_id);

CREATE INDEX idx_employees_org_status_deleted
  ON public.employees (organization_id, employment_status, deleted_at);

CREATE INDEX idx_employees_org_department
  ON public.employees (organization_id, department_id);

CREATE INDEX idx_employees_org_joining_date
  ON public.employees (organization_id, joining_date);

CREATE INDEX idx_onboarding_records_org_stage
  ON public.onboarding_records (organization_id, current_stage)
  WHERE archived_at IS NULL;

CREATE INDEX idx_onboarding_steps_onboarding
  ON public.onboarding_steps (onboarding_id, sort_order);

CREATE INDEX idx_employee_documents_org_emp_status
  ON public.employee_documents (organization_id, employee_id, status)
  WHERE archived_at IS NULL;

CREATE INDEX idx_employee_documents_org_expires
  ON public.employee_documents (organization_id, expires_at)
  WHERE archived_at IS NULL AND expires_at IS NOT NULL;

CREATE INDEX idx_document_versions_doc
  ON public.document_versions (document_id, version_number DESC);

CREATE INDEX idx_leave_requests_org_status
  ON public.leave_requests (organization_id, status, start_date DESC);

CREATE INDEX idx_tasks_org_onboarding
  ON public.tasks (organization_id, onboarding_id, status);

CREATE INDEX idx_tasks_org_employee
  ON public.tasks (organization_id, employee_id, due_date);

CREATE INDEX idx_notifications_org_user_read
  ON public.notifications (organization_id, user_id, read_at, created_at DESC);

CREATE INDEX idx_activity_logs_org_created
  ON public.activity_logs (organization_id, created_at DESC);

CREATE INDEX idx_activity_logs_org_entity
  ON public.activity_logs (organization_id, entity_type, entity_id);

CREATE INDEX idx_demo_workspaces_owner
  ON public.demo_workspaces (owner_user_id);

CREATE INDEX idx_demo_workspaces_expires
  ON public.demo_workspaces (expires_at);

-- =============================================================================
-- updated_at Triggers
-- =============================================================================

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON public.departments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_positions_updated_at
  BEFORE UPDATE ON public.positions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_employee_drafts_updated_at
  BEFORE UPDATE ON public.employee_drafts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_onboarding_records_updated_at
  BEFORE UPDATE ON public.onboarding_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_employee_documents_updated_at
  BEFORE UPDATE ON public.employee_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable Supabase Realtime on notifications when publication exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END;
$$;
