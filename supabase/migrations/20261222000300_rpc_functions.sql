-- =============================================================================
-- HireFlow Milestone 1 — Transactional SQL RPC Functions
-- =============================================================================

-- 1. Intelligent Duplicate Employee Detection (exact + archived + fuzzy pg_trgm + phone)
CREATE OR REPLACE FUNCTION public.check_employee_duplicates(
  p_org_id uuid,
  p_email text,
  p_phone text,
  p_employee_code text,
  p_full_name text,
  p_exclude_id uuid DEFAULT NULL
)
RETURNS TABLE (
  employee_id uuid,
  employee_code text,
  full_name text,
  email text,
  phone text,
  employment_status text,
  blocking boolean,
  is_archived boolean,
  matched_fields text[],
  similarity_score real
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email text := lower(trim(COALESCE(p_email, '')));
  v_phone text := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
  v_code text := upper(trim(COALESCE(p_employee_code, '')));
  v_name text := trim(regexp_replace(COALESCE(p_full_name, ''), '\s+', ' ', 'g'));
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_hr_or_admin(p_org_id) THEN
    RAISE EXCEPTION 'Forbidden: insufficient privileges to check duplicates for this organization'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  WITH scored AS (
    SELECT
      e.id AS employee_id,
      e.employee_code,
      e.full_name,
      e.email,
      e.phone,
      e.employment_status,
      (e.deleted_at IS NOT NULL) AS is_archived,
      (v_email <> '' AND e.normalized_email = v_email) AS match_email,
      (v_code <> '' AND upper(trim(e.employee_code)) = v_code) AS match_code,
      (length(v_phone) >= 7 AND e.normalized_phone IS NOT NULL AND e.normalized_phone = v_phone) AS match_phone,
      (
        length(v_name) >= 3
        AND similarity(lower(e.full_name), lower(v_name)) >= 0.45
      ) AS match_name,
      CASE
        WHEN length(v_name) >= 3 THEN similarity(lower(e.full_name), lower(v_name))::real
        ELSE 0::real
      END AS sim_score
    FROM public.employees e
    WHERE e.organization_id = p_org_id
      AND (p_exclude_id IS NULL OR e.id <> p_exclude_id)
  )
  SELECT
    s.employee_id,
    s.employee_code,
    s.full_name,
    s.email,
    s.phone,
    s.employment_status,
    ((NOT s.is_archived) AND (s.match_email OR s.match_code)) AS blocking,
    s.is_archived,
    array_remove(
      ARRAY[
        CASE WHEN s.match_email THEN 'email' END,
        CASE WHEN s.match_code THEN 'employee_code' END,
        CASE WHEN s.match_phone THEN 'phone' END,
        CASE WHEN s.match_name THEN 'full_name' END
      ],
      NULL
    ) AS matched_fields,
    s.sim_score AS similarity_score
  FROM scored s
  WHERE s.match_email OR s.match_code OR s.match_phone OR s.match_name
  ORDER BY
    ((NOT s.is_archived) AND (s.match_email OR s.match_code)) DESC,
    s.is_archived ASC,
    s.sim_score DESC,
    s.full_name ASC
  LIMIT 15;
END;
$$;

-- 2. Atomic Onboarding Summary Recalculation (counts, progress %, auto-advance, compliance regression)
CREATE OR REPLACE FUNCTION public.recalculate_onboarding_summary(
  p_onboarding_id uuid
)
RETURNS public.onboarding_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec public.onboarding_records;
  v_prev_stage text;
  v_next_stage text;
  v_required_docs integer := 0;
  v_approved_docs integer := 0;
  v_uploaded_docs integer := 0;
  v_total_steps integer := 0;
  v_completed_steps integer := 0;
  v_total_tasks integer := 0;
  v_completed_tasks integer := 0;
  v_progress integer := 0;
BEGIN
  SELECT *
  INTO v_rec
  FROM public.onboarding_records
  WHERE id = p_onboarding_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Onboarding record % not found', p_onboarding_id;
  END IF;

  -- Enforce tenant & role scoping for authenticated callers
  IF auth.uid() IS NOT NULL THEN
    IF NOT (
      v_rec.organization_id IN (SELECT public.auth_org_ids())
      AND (
        public.is_hr_or_admin(v_rec.organization_id)
        OR v_rec.employee_id = public.auth_org_employee_id(v_rec.organization_id)
      )
    ) THEN
      RAISE EXCEPTION 'Forbidden: insufficient privileges to recalculate this onboarding record'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  -- Refresh expiry statuses for the employee's active approved/expiring_soon/expired docs
  UPDATE public.employee_documents d
  SET status = CASE
    WHEN d.expires_at IS NULL THEN 'approved'
    WHEN d.expires_at < CURRENT_DATE THEN 'expired'
    WHEN d.expires_at <= CURRENT_DATE + dt.default_expiry_warning_days THEN 'expiring_soon'
    ELSE 'approved'
  END
  FROM public.document_types dt
  WHERE d.document_type_id = dt.id
    AND d.organization_id = v_rec.organization_id
    AND d.employee_id = v_rec.employee_id
    AND d.archived_at IS NULL
    AND d.status IN ('approved', 'expiring_soon', 'expired');

  -- Mandatory document counts
  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE ed.status IN ('approved', 'expiring_soon'))::integer,
    COUNT(*) FILTER (WHERE ed.status IN ('uploaded', 'pending_review', 'approved', 'expiring_soon'))::integer
  INTO v_required_docs, v_approved_docs, v_uploaded_docs
  FROM public.employee_document_requirements edr
  LEFT JOIN public.employee_documents ed
    ON ed.organization_id = edr.organization_id
    AND ed.employee_id = edr.employee_id
    AND ed.document_type_id = edr.document_type_id
    AND ed.archived_at IS NULL
  WHERE edr.organization_id = v_rec.organization_id
    AND edr.employee_id = v_rec.employee_id
    AND edr.is_active = true
    AND edr.is_mandatory = true;

  -- Required step counts
  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE is_completed = true)::integer
  INTO v_total_steps, v_completed_steps
  FROM public.onboarding_steps
  WHERE onboarding_id = p_onboarding_id
    AND is_required = true;

  -- Onboarding-linked task counts
  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE status = 'completed')::integer
  INTO v_total_tasks, v_completed_tasks
  FROM public.tasks
  WHERE onboarding_id = p_onboarding_id;

  v_progress := LEAST(
    100,
    GREATEST(
      0,
      ROUND(
        ((v_approved_docs + v_completed_steps + v_completed_tasks)::numeric
          / GREATEST(1, v_required_docs + v_total_steps + v_total_tasks)) * 100
      )::integer
    )
  );

  v_prev_stage := v_rec.current_stage;
  v_next_stage := v_rec.current_stage;

  -- Auto-advance during document collection/review
  IF v_prev_stage = 'documents_pending' AND v_required_docs > 0 AND v_approved_docs = v_required_docs THEN
    v_next_stage := 'verification_complete';
  ELSIF v_prev_stage = 'documents_pending' AND v_required_docs > 0 AND v_uploaded_docs = v_required_docs THEN
    v_next_stage := 'documents_under_review';
  ELSIF v_prev_stage = 'documents_under_review' AND v_required_docs > 0 AND v_approved_docs = v_required_docs THEN
    v_next_stage := 'verification_complete';
  END IF;

  -- Compliance regression: never demote 'completed' employees
  IF v_prev_stage IN ('verification_complete', 'account_setup', 'ready_to_join')
     AND v_required_docs > 0
     AND v_approved_docs < v_required_docs THEN
    v_next_stage := 'documents_pending';
  END IF;

  UPDATE public.onboarding_records
  SET
    current_stage = v_next_stage,
    required_document_count = v_required_docs,
    approved_document_count = v_approved_docs,
    total_step_count = v_total_steps,
    completed_step_count = v_completed_steps,
    total_task_count = v_total_tasks,
    completed_task_count = v_completed_tasks,
    progress_percentage = v_progress,
    last_status_update = CASE WHEN v_next_stage <> v_prev_stage THEN now() ELSE last_status_update END
  WHERE id = p_onboarding_id
  RETURNING * INTO v_rec;

  IF v_next_stage <> v_prev_stage THEN
    INSERT INTO public.activity_logs (
      organization_id,
      actor_id,
      actor_name,
      action,
      entity_type,
      entity_id,
      previous_values,
      updated_values,
      metadata
    )
    VALUES (
      v_rec.organization_id,
      auth.uid(),
      'System',
      CASE
        WHEN v_next_stage = 'documents_pending' AND v_prev_stage IN ('verification_complete', 'account_setup', 'ready_to_join')
          THEN 'onboarding_compliance_regressed'
        ELSE 'onboarding_stage_auto_advanced'
      END,
      'onboarding',
      p_onboarding_id,
      jsonb_build_object('current_stage', v_prev_stage),
      jsonb_build_object('current_stage', v_next_stage),
      jsonb_build_object(
        'required_document_count', v_required_docs,
        'approved_document_count', v_approved_docs
      )
    );
  END IF;

  RETURN v_rec;
END;
$$;

-- 3. Batch Reconciliation Helper
CREATE OR REPLACE FUNCTION public.reconcile_onboarding_summaries(
  p_org_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_count integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_hr_or_admin(p_org_id) THEN
    RAISE EXCEPTION 'Forbidden: insufficient privileges to reconcile onboarding summaries for this organization'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  FOR v_id IN
    SELECT id
    FROM public.onboarding_records
    WHERE organization_id = p_org_id
      AND archived_at IS NULL
  LOOP
    PERFORM public.recalculate_onboarding_summary(v_id);
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Helper: stage order lookup (1..8)
CREATE OR REPLACE FUNCTION public.onboarding_stage_index(p_stage text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_stage
    WHEN 'application_received' THEN 1
    WHEN 'employee_details' THEN 2
    WHEN 'documents_pending' THEN 3
    WHEN 'documents_under_review' THEN 4
    WHEN 'verification_complete' THEN 5
    WHEN 'account_setup' THEN 6
    WHEN 'ready_to_join' THEN 7
    WHEN 'completed' THEN 8
    ELSE 0
  END;
$$;

-- 4. Server-Enforced Transactional Stage Transition & Reopen RPC
CREATE OR REPLACE FUNCTION public.transition_onboarding_stage(
  p_onboarding_id uuid,
  p_target_stage text,
  p_actor_id uuid,
  p_reopen_reason text DEFAULT NULL
)
RETURNS public.onboarding_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec public.onboarding_records;
  v_emp public.employees;
  v_actor_role text;
  v_actor_name text;
  v_current_idx integer;
  v_target_idx integer;
  v_missing_docs text[];
  v_incomplete_account_steps text[];
  v_incomplete_steps text[];
  v_incomplete_tasks text[];
  v_mandatory_doc_count integer := 0;
  v_uploaded_doc_count integer := 0;
  v_errors text[] := ARRAY[]::text[];
  v_prev_stage text;
BEGIN
  v_target_idx := public.onboarding_stage_index(p_target_stage);
  IF v_target_idx = 0 THEN
    RAISE EXCEPTION 'Invalid target onboarding stage: %', p_target_stage;
  END IF;

  SELECT *
  INTO v_rec
  FROM public.onboarding_records
  WHERE id = p_onboarding_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Onboarding record % not found', p_onboarding_id;
  END IF;

  SELECT *
  INTO v_emp
  FROM public.employees
  WHERE id = v_rec.employee_id
  FOR UPDATE;

  -- Verify actor authorization & prevent actor spoofing
  IF auth.uid() IS NOT NULL THEN
    IF NOT public.is_hr_or_admin(v_rec.organization_id) THEN
      RAISE EXCEPTION 'Forbidden: only Admin and HR Manager roles can transition onboarding stages'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF p_actor_id IS NULL OR p_actor_id <> auth.uid() THEN
      RAISE EXCEPTION 'Forbidden: actor_id must match the authenticated user'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF p_actor_id IS NOT NULL THEN
    SELECT om.role, COALESCE(p.full_name, p.email, 'HR User')
    INTO v_actor_role, v_actor_name
    FROM public.organization_members om
    LEFT JOIN public.profiles p ON p.id = om.user_id
    WHERE om.organization_id = v_rec.organization_id
      AND om.user_id = p_actor_id
    LIMIT 1;

    IF v_actor_role IS NULL OR v_actor_role NOT IN ('admin', 'hr_manager') THEN
      RAISE EXCEPTION 'Forbidden: only Admin and HR Manager roles can transition onboarding stages'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSE
    v_actor_name := 'System';
  END IF;

  v_prev_stage := v_rec.current_stage;
  IF v_prev_stage = p_target_stage THEN
    RETURN v_rec;
  END IF;

  v_current_idx := public.onboarding_stage_index(v_prev_stage);

  -- Explicit Reopen flow from completed
  IF v_prev_stage = 'completed' THEN
    IF p_reopen_reason IS NULL OR length(trim(p_reopen_reason)) = 0 THEN
      RAISE EXCEPTION 'Completed onboarding records cannot be moved backward without an explicit reopen reason';
    END IF;

    UPDATE public.onboarding_records
    SET
      current_stage = p_target_stage,
      completed_at = NULL,
      reopened_count = reopened_count + 1,
      last_status_update = now()
    WHERE id = p_onboarding_id
    RETURNING * INTO v_rec;

    UPDATE public.employees
    SET employment_status = 'onboarding'
    WHERE id = v_rec.employee_id;

    INSERT INTO public.activity_logs (
      organization_id, actor_id, actor_name, action, entity_type, entity_id,
      previous_values, updated_values, metadata
    )
    VALUES (
      v_rec.organization_id, p_actor_id, v_actor_name, 'onboarding_reopened', 'onboarding', p_onboarding_id,
      jsonb_build_object('current_stage', v_prev_stage, 'employment_status', v_emp.employment_status),
      jsonb_build_object('current_stage', p_target_stage, 'employment_status', 'onboarding'),
      jsonb_build_object('reopen_reason', trim(p_reopen_reason), 'reopened_count', v_rec.reopened_count)
    );

    RETURN public.recalculate_onboarding_summary(p_onboarding_id);
  END IF;

  -- Forward transition validation gates
  IF v_target_idx > v_current_idx THEN
    -- Gate 1: documents_pending+ requires department, position, joining_date
    IF v_target_idx >= 3 THEN
      IF v_emp.department_id IS NULL OR v_emp.position_id IS NULL OR v_emp.joining_date IS NULL THEN
        v_errors := array_append(
          v_errors,
          'Department, position, and joining date must be populated before Documents Pending'
        );
      END IF;
    END IF;

    -- Refresh expiry statuses before evaluating document compliance
    UPDATE public.employee_documents d
    SET status = CASE
      WHEN d.expires_at IS NULL THEN 'approved'
      WHEN d.expires_at < CURRENT_DATE THEN 'expired'
      WHEN d.expires_at <= CURRENT_DATE + dt.default_expiry_warning_days THEN 'expiring_soon'
      ELSE 'approved'
    END
    FROM public.document_types dt
    WHERE d.document_type_id = dt.id
      AND d.organization_id = v_rec.organization_id
      AND d.employee_id = v_rec.employee_id
      AND d.archived_at IS NULL
      AND d.status IN ('approved', 'expiring_soon', 'expired');

    SELECT
      COUNT(*)::integer,
      COUNT(*) FILTER (WHERE ed.status IN ('uploaded', 'pending_review', 'approved', 'expiring_soon'))::integer
    INTO v_mandatory_doc_count, v_uploaded_doc_count
    FROM public.employee_document_requirements edr
    LEFT JOIN public.employee_documents ed
      ON ed.organization_id = edr.organization_id
      AND ed.employee_id = edr.employee_id
      AND ed.document_type_id = edr.document_type_id
      AND ed.archived_at IS NULL
    WHERE edr.organization_id = v_rec.organization_id
      AND edr.employee_id = v_rec.employee_id
      AND edr.is_active = true
      AND edr.is_mandatory = true;

    -- Gate 2: documents_under_review requires at least 1 mandatory doc uploaded
    IF v_target_idx = 4 AND v_mandatory_doc_count > 0 AND v_uploaded_doc_count = 0 THEN
      v_errors := array_append(
        v_errors,
        'At least one mandatory document must be uploaded before moving to Documents Under Review'
      );
    END IF;

    -- Gate 3: verification_complete+ requires 100% compliant mandatory documents
    IF v_target_idx >= 5 THEN
      SELECT array_agg(COALESCE(ed.title, dt.name) || ' (' || COALESCE(ed.status, 'missing') || ')' ORDER BY dt.name)
      INTO v_missing_docs
      FROM public.employee_document_requirements edr
      JOIN public.document_types dt ON dt.id = edr.document_type_id
      LEFT JOIN public.employee_documents ed
        ON ed.organization_id = edr.organization_id
        AND ed.employee_id = edr.employee_id
        AND ed.document_type_id = edr.document_type_id
        AND ed.archived_at IS NULL
      WHERE edr.organization_id = v_rec.organization_id
        AND edr.employee_id = v_rec.employee_id
        AND edr.is_active = true
        AND edr.is_mandatory = true
        AND COALESCE(ed.status, 'missing') NOT IN ('approved', 'expiring_soon');

      IF array_length(v_missing_docs, 1) > 0 THEN
        v_errors := array_append(
          v_errors,
          'Mandatory documents not yet compliant: ' || array_to_string(v_missing_docs, ', ')
        );
      END IF;
    END IF;

    -- Gate 4: ready_to_join+ requires all account_setup required steps completed
    IF v_target_idx >= 7 THEN
      SELECT array_agg(title ORDER BY sort_order)
      INTO v_incomplete_account_steps
      FROM public.onboarding_steps
      WHERE onboarding_id = p_onboarding_id
        AND stage = 'account_setup'
        AND is_required = true
        AND is_completed = false;

      IF array_length(v_incomplete_account_steps, 1) > 0 THEN
        v_errors := array_append(
          v_errors,
          'Incomplete Account Setup steps: ' || array_to_string(v_incomplete_account_steps, ', ')
        );
      END IF;
    END IF;

    -- Gate 5: completed requires all required steps AND all onboarding-linked tasks completed
    IF v_target_idx = 8 THEN
      SELECT array_agg(title ORDER BY sort_order)
      INTO v_incomplete_steps
      FROM public.onboarding_steps
      WHERE onboarding_id = p_onboarding_id
        AND stage <> 'account_setup'
        AND is_required = true
        AND is_completed = false;

      IF array_length(v_incomplete_steps, 1) > 0 THEN
        v_errors := array_append(
          v_errors,
          'Incomplete required onboarding steps: ' || array_to_string(v_incomplete_steps, ', ')
        );
      END IF;

      SELECT array_agg(title ORDER BY due_date NULLS LAST, created_at)
      INTO v_incomplete_tasks
      FROM public.tasks
      WHERE onboarding_id = p_onboarding_id
        AND status <> 'completed';

      IF array_length(v_incomplete_tasks, 1) > 0 THEN
        v_errors := array_append(
          v_errors,
          'Incomplete onboarding tasks: ' || array_to_string(v_incomplete_tasks, ', ')
        );
      END IF;
    END IF;

    IF array_length(v_errors, 1) > 0 THEN
      RAISE EXCEPTION 'Cannot transition onboarding to %: %', p_target_stage, array_to_string(v_errors, '; ');
    END IF;
  END IF;

  -- Apply transition atomically
  UPDATE public.onboarding_records
  SET
    current_stage = p_target_stage,
    completed_at = CASE WHEN p_target_stage = 'completed' THEN now() ELSE completed_at END,
    last_status_update = now()
  WHERE id = p_onboarding_id
  RETURNING * INTO v_rec;

  IF p_target_stage = 'completed' THEN
    UPDATE public.employees
    SET employment_status = 'active'
    WHERE id = v_rec.employee_id;
  END IF;

  INSERT INTO public.activity_logs (
    organization_id, actor_id, actor_name, action, entity_type, entity_id,
    previous_values, updated_values, metadata
  )
  VALUES (
    v_rec.organization_id,
    p_actor_id,
    v_actor_name,
    CASE WHEN p_target_stage = 'completed' THEN 'onboarding_completed' ELSE 'onboarding_stage_changed' END,
    'onboarding',
    p_onboarding_id,
    jsonb_build_object('current_stage', v_prev_stage),
    jsonb_build_object('current_stage', p_target_stage),
    jsonb_build_object('employee_id', v_rec.employee_id, 'employee_name', v_emp.full_name)
  );

  RETURN public.recalculate_onboarding_summary(p_onboarding_id);
END;
$$;

-- 5. Cleanup Expired Demo Workspaces (cascades organizations & all tenant rows)
CREATE OR REPLACE FUNCTION public.cleanup_expired_demo_workspaces()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  WITH expired_orgs AS (
    SELECT dw.organization_id
    FROM public.demo_workspaces dw
    JOIN public.organizations o ON o.id = dw.organization_id
    WHERE o.is_demo = true
      AND dw.expires_at < now()
  ),
  deleted AS (
    DELETE FROM public.organizations o
    USING expired_orgs eo
    WHERE o.id = eo.organization_id
    RETURNING o.id
  )
  SELECT COUNT(*)::integer INTO v_deleted FROM deleted;

  RETURN v_deleted;
END;
$$;

-- Least-privilege execution grants (revoke PUBLIC & anon on all SECURITY DEFINER RPCs)
REVOKE ALL ON FUNCTION public.check_employee_duplicates(uuid, text, text, text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.recalculate_onboarding_summary(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reconcile_onboarding_summaries(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_onboarding_stage(uuid, text, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cleanup_expired_demo_workspaces() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_employee_duplicates(uuid, text, text, text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.recalculate_onboarding_summary(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_onboarding_summaries(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.transition_onboarding_stage(uuid, text, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_demo_workspaces() TO service_role;
