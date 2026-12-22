-- =============================================================================
-- HireFlow Milestone 1 — Workspace-Isolated RLS Policies & Private Storage
-- =============================================================================

-- Security-definer helper functions (avoid RLS recursion on organization_members)
CREATE OR REPLACE FUNCTION public.auth_org_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id
  FROM public.organization_members
  WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.auth_org_role(p_org_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.organization_members
  WHERE organization_id = p_org_id
    AND user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.auth_org_employee_id(p_org_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT employee_id
  FROM public.organization_members
  WHERE organization_id = p_org_id
    AND user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_hr_or_admin(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.auth_org_role(p_org_id) IN ('admin', 'hr_manager'), false);
$$;

-- =============================================================================
-- Enable RLS on ALL 26 tables
-- =============================================================================

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.position_document_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_document_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_workspaces ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 1. organizations
-- =============================================================================
CREATE POLICY "organizations_select_member"
  ON public.organizations FOR SELECT TO authenticated
  USING (id IN (SELECT public.auth_org_ids()));

CREATE POLICY "organizations_update_admin"
  ON public.organizations FOR UPDATE TO authenticated
  USING (public.auth_org_role(id) = 'admin')
  WITH CHECK (public.auth_org_role(id) = 'admin');

-- =============================================================================
-- 2. profiles
-- =============================================================================
CREATE POLICY "profiles_select_self_or_coworker"
  ON public.profiles FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR id IN (
      SELECT om.user_id
      FROM public.organization_members om
      WHERE om.organization_id IN (SELECT public.auth_org_ids())
    )
  );

CREATE POLICY "profiles_insert_self"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- =============================================================================
-- 3. organization_members
-- =============================================================================
CREATE POLICY "org_members_select_same_org"
  ON public.organization_members FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY "org_members_manage_admin"
  ON public.organization_members FOR ALL TO authenticated
  USING (public.auth_org_role(organization_id) = 'admin')
  WITH CHECK (public.auth_org_role(organization_id) = 'admin');

-- =============================================================================
-- 4. departments & 5. positions
-- =============================================================================
CREATE POLICY "departments_select_member"
  ON public.departments FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY "departments_write_hr_admin"
  ON public.departments FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "positions_select_member"
  ON public.positions FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY "positions_write_hr_admin"
  ON public.positions FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

-- =============================================================================
-- 6. employees (HR/Admin full workspace; Employee strictly own profile)
-- =============================================================================
CREATE POLICY "employees_select_scoped"
  ON public.employees FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "employees_insert_hr_admin"
  ON public.employees FOR INSERT TO authenticated
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "employees_update_scoped"
  ON public.employees FOR UPDATE TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND id = public.auth_org_employee_id(organization_id)
    )
  )
  WITH CHECK (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "employees_delete_hr_admin"
  ON public.employees FOR DELETE TO authenticated
  USING (public.is_hr_or_admin(organization_id));

-- =============================================================================
-- 7. employee_drafts
-- =============================================================================
CREATE POLICY "employee_drafts_manage_own_hr_admin"
  ON public.employee_drafts FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id) AND created_by = auth.uid())
  WITH CHECK (public.is_hr_or_admin(organization_id) AND created_by = auth.uid());

-- =============================================================================
-- 8. onboarding_records & 9. onboarding_steps
-- =============================================================================
CREATE POLICY "onboarding_records_select_scoped"
  ON public.onboarding_records FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "onboarding_records_write_hr_admin"
  ON public.onboarding_records FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "onboarding_steps_select_scoped"
  ON public.onboarding_steps FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR EXISTS (
      SELECT 1
      FROM public.onboarding_records r
      WHERE r.id = onboarding_steps.onboarding_id
        AND r.organization_id = onboarding_steps.organization_id
        AND r.employee_id = public.auth_org_employee_id(onboarding_steps.organization_id)
    )
  );

CREATE POLICY "onboarding_steps_write_hr_admin"
  ON public.onboarding_steps FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

-- =============================================================================
-- 10-15. Document Types, Requirements, Documents, Versions, Reviews
-- =============================================================================
CREATE POLICY "document_types_select_member"
  ON public.document_types FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY "document_types_write_hr_admin"
  ON public.document_types FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "position_doc_reqs_select_member"
  ON public.position_document_requirements FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY "position_doc_reqs_write_hr_admin"
  ON public.position_document_requirements FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "employee_doc_reqs_select_scoped"
  ON public.employee_document_requirements FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "employee_doc_reqs_write_hr_admin"
  ON public.employee_document_requirements FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "employee_documents_select_scoped"
  ON public.employee_documents FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "employee_documents_insert_scoped"
  ON public.employee_documents FOR INSERT TO authenticated
  WITH CHECK (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
      AND status IN ('missing', 'uploaded', 'pending_review')
    )
  );

CREATE POLICY "employee_documents_update_scoped"
  ON public.employee_documents FOR UPDATE TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
    )
  )
  WITH CHECK (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
      AND status IN ('uploaded', 'pending_review')
    )
  );

CREATE POLICY "employee_documents_delete_hr_admin"
  ON public.employee_documents FOR DELETE TO authenticated
  USING (public.is_hr_or_admin(organization_id));

CREATE POLICY "document_versions_select_scoped"
  ON public.document_versions FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR EXISTS (
      SELECT 1
      FROM public.employee_documents d
      WHERE d.id = document_versions.document_id
        AND d.organization_id = document_versions.organization_id
        AND d.employee_id = public.auth_org_employee_id(document_versions.organization_id)
    )
  );

CREATE POLICY "document_versions_insert_scoped"
  ON public.document_versions FOR INSERT TO authenticated
  WITH CHECK (
    public.is_hr_or_admin(organization_id)
    OR EXISTS (
      SELECT 1
      FROM public.employee_documents d
      WHERE d.id = document_versions.document_id
        AND d.organization_id = document_versions.organization_id
        AND d.employee_id = public.auth_org_employee_id(document_versions.organization_id)
    )
  );

CREATE POLICY "document_versions_delete_hr_admin"
  ON public.document_versions FOR DELETE TO authenticated
  USING (public.is_hr_or_admin(organization_id));

CREATE POLICY "document_reviews_select_scoped"
  ON public.document_reviews FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR EXISTS (
      SELECT 1
      FROM public.employee_documents d
      WHERE d.id = document_reviews.document_id
        AND d.organization_id = document_reviews.organization_id
        AND d.employee_id = public.auth_org_employee_id(document_reviews.organization_id)
    )
  );

CREATE POLICY "document_reviews_write_hr_admin"
  ON public.document_reviews FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

-- =============================================================================
-- 16-19. Leave Management & Holidays
-- =============================================================================
CREATE POLICY "leave_types_select_member"
  ON public.leave_types FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY "leave_types_write_hr_admin"
  ON public.leave_types FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "leave_balances_select_scoped"
  ON public.leave_balances FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "leave_balances_write_hr_admin"
  ON public.leave_balances FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "leave_requests_select_scoped"
  ON public.leave_requests FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "leave_requests_insert_scoped"
  ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND employee_id = public.auth_org_employee_id(organization_id)
    )
  );

CREATE POLICY "leave_requests_update_hr_admin"
  ON public.leave_requests FOR UPDATE TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "leave_requests_delete_hr_admin"
  ON public.leave_requests FOR DELETE TO authenticated
  USING (public.is_hr_or_admin(organization_id));

CREATE POLICY "holidays_select_member"
  ON public.holidays FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY "holidays_write_hr_admin"
  ON public.holidays FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

-- =============================================================================
-- 20-21. Tasks & Task Comments
-- =============================================================================
CREATE POLICY "tasks_select_scoped"
  ON public.tasks FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND (
        employee_id = public.auth_org_employee_id(organization_id)
        OR assignee_id = auth.uid()
      )
    )
  );

CREATE POLICY "tasks_write_hr_admin"
  ON public.tasks FOR ALL TO authenticated
  USING (public.is_hr_or_admin(organization_id))
  WITH CHECK (public.is_hr_or_admin(organization_id));

CREATE POLICY "task_comments_select_scoped"
  ON public.task_comments FOR SELECT TO authenticated
  USING (
    public.is_hr_or_admin(organization_id)
    OR EXISTS (
      SELECT 1
      FROM public.tasks t
      WHERE t.id = task_comments.task_id
        AND t.organization_id = task_comments.organization_id
        AND (
          t.employee_id = public.auth_org_employee_id(task_comments.organization_id)
          OR t.assignee_id = auth.uid()
        )
    )
  );

CREATE POLICY "task_comments_insert_scoped"
  ON public.task_comments FOR INSERT TO authenticated
  WITH CHECK (
    public.is_hr_or_admin(organization_id)
    OR (
      organization_id IN (SELECT public.auth_org_ids())
      AND author_id = auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.tasks t
        WHERE t.id = task_comments.task_id
          AND t.organization_id = task_comments.organization_id
          AND (
            t.employee_id = public.auth_org_employee_id(task_comments.organization_id)
            OR t.assignee_id = auth.uid()
          )
      )
    )
  );

-- =============================================================================
-- 22. notifications
-- =============================================================================
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT TO authenticated
  USING (
    organization_id IN (SELECT public.auth_org_ids())
    AND user_id = auth.uid()
  );

CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE TO authenticated
  USING (
    organization_id IN (SELECT public.auth_org_ids())
    AND user_id = auth.uid()
  )
  WITH CHECK (
    organization_id IN (SELECT public.auth_org_ids())
    AND user_id = auth.uid()
  );

CREATE POLICY "notifications_insert_hr_admin"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.is_hr_or_admin(organization_id));

-- =============================================================================
-- 23. activity_logs (APPEND-ONLY: no UPDATE or DELETE policies for authenticated)
-- =============================================================================
CREATE POLICY "activity_logs_select_role_scoped"
  ON public.activity_logs FOR SELECT TO authenticated
  USING (
    public.auth_org_role(organization_id) = 'admin'
    OR (
      public.auth_org_role(organization_id) = 'hr_manager'
      AND entity_type NOT IN ('organization', 'role_change')
    )
  );

CREATE POLICY "activity_logs_insert_member"
  ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (organization_id IN (SELECT public.auth_org_ids()));

-- =============================================================================
-- 24-25. automation_rules & automation_executions
-- =============================================================================
CREATE POLICY "automation_rules_select_hr_admin"
  ON public.automation_rules FOR SELECT TO authenticated
  USING (public.is_hr_or_admin(organization_id));

CREATE POLICY "automation_rules_write_admin"
  ON public.automation_rules FOR ALL TO authenticated
  USING (public.auth_org_role(organization_id) = 'admin')
  WITH CHECK (public.auth_org_role(organization_id) = 'admin');

CREATE POLICY "automation_executions_select_hr_admin"
  ON public.automation_executions FOR SELECT TO authenticated
  USING (public.is_hr_or_admin(organization_id));

CREATE POLICY "automation_executions_insert_hr_admin"
  ON public.automation_executions FOR INSERT TO authenticated
  WITH CHECK (public.is_hr_or_admin(organization_id));

-- =============================================================================
-- 26. demo_workspaces
-- =============================================================================
CREATE POLICY "demo_workspaces_select_owner"
  ON public.demo_workspaces FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

CREATE POLICY "demo_workspaces_update_owner"
  ON public.demo_workspaces FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

-- =============================================================================
-- Private Supabase Storage Bucket: employee-documents
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'employee-documents',
  'employee-documents',
  false,
  5242880,
  ARRAY['application/pdf', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Safe UUID parser for storage folder segments (avoids cast error on 'demo-templates')
CREATE OR REPLACE FUNCTION public.safe_uuid(p_text text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN p_text::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

-- Read-only access to shared fictional DEMO PDF templates for authenticated users
DROP POLICY IF EXISTS "employee_documents_read_demo_templates" ON storage.objects;
CREATE POLICY "employee_documents_read_demo_templates"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'employee-documents'
    AND (storage.foldername(name))[1] = 'demo-templates'
  );

-- Workspace-isolated reads on {organization_id}/{employee_id}/...
DROP POLICY IF EXISTS "employee_documents_select_workspace" ON storage.objects;
CREATE POLICY "employee_documents_select_workspace"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'employee-documents'
    AND public.safe_uuid((storage.foldername(name))[1]) IN (SELECT public.auth_org_ids())
    AND (
      public.is_hr_or_admin(public.safe_uuid((storage.foldername(name))[1]))
      OR (storage.foldername(name))[2] = public.auth_org_employee_id(public.safe_uuid((storage.foldername(name))[1]))::text
    )
  );

-- Workspace-isolated uploads
DROP POLICY IF EXISTS "employee_documents_insert_workspace" ON storage.objects;
CREATE POLICY "employee_documents_insert_workspace"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'employee-documents'
    AND public.safe_uuid((storage.foldername(name))[1]) IN (SELECT public.auth_org_ids())
    AND (
      public.is_hr_or_admin(public.safe_uuid((storage.foldername(name))[1]))
      OR (storage.foldername(name))[2] = public.auth_org_employee_id(public.safe_uuid((storage.foldername(name))[1]))::text
    )
  );

-- Workspace-isolated updates/deletes (HR/Admin only)
DROP POLICY IF EXISTS "employee_documents_update_workspace" ON storage.objects;
CREATE POLICY "employee_documents_update_workspace"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'employee-documents'
    AND public.safe_uuid((storage.foldername(name))[1]) IN (SELECT public.auth_org_ids())
    AND public.is_hr_or_admin(public.safe_uuid((storage.foldername(name))[1]))
  );

DROP POLICY IF EXISTS "employee_documents_delete_workspace" ON storage.objects;
CREATE POLICY "employee_documents_delete_workspace"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'employee-documents'
    AND public.safe_uuid((storage.foldername(name))[1]) IN (SELECT public.auth_org_ids())
    AND public.is_hr_or_admin(public.safe_uuid((storage.foldername(name))[1]))
  );
