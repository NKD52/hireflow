-- =============================================================================
-- HireFlow Milestone 2 — Atomic Leave RPCs & Scheduled Workflow Automations RPC
-- =============================================================================

-- Ensure deterministic idempotency uniqueness index on automation_executions
CREATE UNIQUE INDEX IF NOT EXISTS idx_automation_executions_org_idempotency
  ON public.automation_executions (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- =============================================================================
-- 1. Atomic Leave Request Approval RPC
-- =============================================================================
CREATE OR REPLACE FUNCTION public.approve_leave_request(
  p_leave_request_id uuid,
  p_actor_id uuid
)
RETURNS public.leave_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_req public.leave_requests;
  v_leave_type public.leave_types;
  v_balance public.leave_balances;
  v_emp public.employees;
  v_actor_role text;
  v_actor_name text := 'System';
  v_year integer;
  v_rule_id uuid;
  v_rule_enabled boolean := false;
  v_notify_user_id uuid;
BEGIN
  -- Lock the leave request row to serialize concurrent approvals
  SELECT *
  INTO v_req
  FROM public.leave_requests
  WHERE id = p_leave_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave request % not found', p_leave_request_id;
  END IF;

  -- Enforce authenticated HR/Admin role & prevent actor spoofing
  IF auth.uid() IS NOT NULL THEN
    IF NOT public.is_hr_or_admin(v_req.organization_id) THEN
      RAISE EXCEPTION 'Forbidden: only Admin and HR Manager roles can approve leave requests'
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
    WHERE om.organization_id = v_req.organization_id
      AND om.user_id = p_actor_id
    LIMIT 1;

    IF v_actor_role IS NULL OR v_actor_role NOT IN ('admin', 'hr_manager') THEN
      RAISE EXCEPTION 'Forbidden: only Admin and HR Manager roles can approve leave requests'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  -- Idempotent return if already approved (prevents double balance deduction)
  IF v_req.status = 'approved' THEN
    RETURN v_req;
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Cannot approve leave request with status %', v_req.status
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT *
  INTO v_leave_type
  FROM public.leave_types
  WHERE id = v_req.leave_type_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave type % not found', v_req.leave_type_id;
  END IF;

  SELECT *
  INTO v_emp
  FROM public.employees
  WHERE id = v_req.employee_id
  FOR UPDATE;

  v_year := EXTRACT(YEAR FROM v_req.start_date)::integer;

  -- For paid leave, lock leave_balances row and atomically validate & deduct
  IF v_leave_type.is_paid THEN
    SELECT *
    INTO v_balance
    FROM public.leave_balances
    WHERE organization_id = v_req.organization_id
      AND employee_id = v_req.employee_id
      AND leave_type_id = v_req.leave_type_id
      AND year = v_year
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Insufficient leave balance: 0 remaining, % requested', v_req.working_days
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_balance.remaining_days < v_req.working_days THEN
      RAISE EXCEPTION 'Insufficient leave balance: % remaining, % requested',
        v_balance.remaining_days, v_req.working_days
        USING ERRCODE = 'check_violation';
    END IF;

    UPDATE public.leave_balances
    SET
      used_days = used_days + v_req.working_days,
      remaining_days = remaining_days - v_req.working_days
    WHERE id = v_balance.id;
  END IF;

  -- Mark leave request approved
  UPDATE public.leave_requests
  SET
    status = 'approved',
    reviewed_by = p_actor_id,
    rejection_reason = NULL
  WHERE id = p_leave_request_id
  RETURNING * INTO v_req;

  -- Update employee status to on_leave if approved leave covers CURRENT_DATE
  IF CURRENT_DATE BETWEEN v_req.start_date AND v_req.end_date AND v_emp.deleted_at IS NULL THEN
    UPDATE public.employees
    SET employment_status = 'on_leave'
    WHERE id = v_req.employee_id;
  END IF;

  -- Write audit activity log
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
    v_req.organization_id,
    p_actor_id,
    v_actor_name,
    'leave_approved',
    'leave_request',
    v_req.id,
    jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', 'approved', 'reviewed_by', p_actor_id),
    jsonb_build_object(
      'employee_id', v_req.employee_id,
      'employee_name', v_emp.full_name,
      'leave_type', v_leave_type.name,
      'is_paid', v_leave_type.is_paid,
      'working_days', v_req.working_days,
      'start_date', v_req.start_date,
      'end_date', v_req.end_date
    )
  );

  -- Log automation execution for leave_approved rule (idempotent by request ID)
  SELECT id, is_enabled
  INTO v_rule_id, v_rule_enabled
  FROM public.automation_rules
  WHERE organization_id = v_req.organization_id
    AND rule_key = 'leave_approved'
  LIMIT 1;

  IF v_rule_id IS NULL THEN
    INSERT INTO public.automation_rules (
      organization_id,
      rule_key,
      name,
      trigger_event,
      action_description,
      is_enabled,
      is_essential
    )
    VALUES (
      v_req.organization_id,
      'leave_approved',
      'Leave approval balance & status sync',
      'leave.approved',
      'Atomically deducts paid leave balance, updates employee status, and notifies the employee.',
      true,
      true
    )
    ON CONFLICT (organization_id, rule_key) DO NOTHING;

    SELECT id, is_enabled
    INTO v_rule_id, v_rule_enabled
    FROM public.automation_rules
    WHERE organization_id = v_req.organization_id
      AND rule_key = 'leave_approved'
    LIMIT 1;
  END IF;

  IF v_rule_id IS NOT NULL AND v_rule_enabled THEN
    INSERT INTO public.automation_executions (
      organization_id,
      rule_id,
      idempotency_key,
      status,
      payload
    )
    VALUES (
      v_req.organization_id,
      v_rule_id,
      'leave_approved:' || v_req.id::text,
      'success',
      jsonb_build_object(
        'leave_request_id', v_req.id,
        'employee_id', v_req.employee_id,
        'leave_type', v_leave_type.name,
        'working_days', v_req.working_days
      )
    )
    ON CONFLICT (organization_id, idempotency_key) DO NOTHING;
  END IF;

  -- Notify linked employee account (fallback to actor if employee has no user account)
  SELECT om.user_id
  INTO v_notify_user_id
  FROM public.organization_members om
  WHERE om.organization_id = v_req.organization_id
    AND om.employee_id = v_req.employee_id
  LIMIT 1;

  v_notify_user_id := COALESCE(v_notify_user_id, p_actor_id);

  IF v_notify_user_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      organization_id,
      user_id,
      type,
      title,
      body,
      entity_type,
      entity_id
    )
    VALUES (
      v_req.organization_id,
      v_notify_user_id,
      'leave_approved',
      'Leave approved: ' || v_emp.full_name,
      v_leave_type.name || ' (' || v_req.working_days::text || ' working days, ' ||
        v_req.start_date::text || ' to ' || v_req.end_date::text || ') has been approved.',
      'leave_request',
      v_req.id
    );
  END IF;

  RETURN v_req;
END;
$$;

-- =============================================================================
-- 2. Atomic Leave Request Rejection RPC
-- =============================================================================
CREATE OR REPLACE FUNCTION public.reject_leave_request(
  p_leave_request_id uuid,
  p_actor_id uuid,
  p_reason text
)
RETURNS public.leave_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_req public.leave_requests;
  v_emp public.employees;
  v_leave_type public.leave_types;
  v_actor_role text;
  v_actor_name text := 'System';
  v_reason text := trim(COALESCE(p_reason, ''));
  v_notify_user_id uuid;
BEGIN
  SELECT *
  INTO v_req
  FROM public.leave_requests
  WHERE id = p_leave_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave request % not found', p_leave_request_id;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    IF NOT public.is_hr_or_admin(v_req.organization_id) THEN
      RAISE EXCEPTION 'Forbidden: only Admin and HR Manager roles can reject leave requests'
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
    WHERE om.organization_id = v_req.organization_id
      AND om.user_id = p_actor_id
    LIMIT 1;

    IF v_actor_role IS NULL OR v_actor_role NOT IN ('admin', 'hr_manager') THEN
      RAISE EXCEPTION 'Forbidden: only Admin and HR Manager roles can reject leave requests'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Cannot reject leave request with status %', v_req.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF length(v_reason) = 0 THEN
    RAISE EXCEPTION 'Rejection reason is required'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = v_req.employee_id;
  SELECT * INTO v_leave_type FROM public.leave_types WHERE id = v_req.leave_type_id;

  UPDATE public.leave_requests
  SET
    status = 'rejected',
    rejection_reason = v_reason,
    reviewed_by = p_actor_id
  WHERE id = p_leave_request_id
  RETURNING * INTO v_req;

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
    v_req.organization_id,
    p_actor_id,
    v_actor_name,
    'leave_rejected',
    'leave_request',
    v_req.id,
    jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', 'rejected', 'rejection_reason', v_reason, 'reviewed_by', p_actor_id),
    jsonb_build_object(
      'employee_id', v_req.employee_id,
      'employee_name', v_emp.full_name,
      'leave_type', v_leave_type.name,
      'working_days', v_req.working_days
    )
  );

  SELECT om.user_id
  INTO v_notify_user_id
  FROM public.organization_members om
  WHERE om.organization_id = v_req.organization_id
    AND om.employee_id = v_req.employee_id
  LIMIT 1;

  v_notify_user_id := COALESCE(v_notify_user_id, p_actor_id);

  IF v_notify_user_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      organization_id,
      user_id,
      type,
      title,
      body,
      entity_type,
      entity_id
    )
    VALUES (
      v_req.organization_id,
      v_notify_user_id,
      'leave_rejected',
      'Leave rejected: ' || v_emp.full_name,
      v_leave_type.name || ' (' || v_req.start_date::text || ' to ' || v_req.end_date::text ||
        ') was rejected. Reason: ' || v_reason,
      'leave_request',
      v_req.id
    );
  END IF;

  RETURN v_req;
END;
$$;

-- =============================================================================
-- 3. Atomic Leave Request Cancellation RPC (with Paid Balance Refund)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.cancel_leave_request(
  p_leave_request_id uuid,
  p_actor_id uuid
)
RETURNS public.leave_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_req public.leave_requests;
  v_prev_status text;
  v_leave_type public.leave_types;
  v_balance public.leave_balances;
  v_emp public.employees;
  v_actor_role text;
  v_actor_emp_id uuid;
  v_actor_name text := 'System';
  v_year integer;
  v_other_active_leave boolean := false;
BEGIN
  SELECT *
  INTO v_req
  FROM public.leave_requests
  WHERE id = p_leave_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave request % not found', p_leave_request_id;
  END IF;

  -- Enforce HR/Admin OR owning employee authorization
  IF auth.uid() IS NOT NULL THEN
    IF p_actor_id IS NULL OR p_actor_id <> auth.uid() THEN
      RAISE EXCEPTION 'Forbidden: actor_id must match the authenticated user'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NOT (
      public.is_hr_or_admin(v_req.organization_id)
      OR v_req.employee_id = public.auth_org_employee_id(v_req.organization_id)
    ) THEN
      RAISE EXCEPTION 'Forbidden: insufficient privileges to cancel this leave request'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF p_actor_id IS NOT NULL THEN
    SELECT om.role, om.employee_id, COALESCE(p.full_name, p.email, 'User')
    INTO v_actor_role, v_actor_emp_id, v_actor_name
    FROM public.organization_members om
    LEFT JOIN public.profiles p ON p.id = om.user_id
    WHERE om.organization_id = v_req.organization_id
      AND om.user_id = p_actor_id
    LIMIT 1;

    IF v_actor_role IS NULL OR NOT (
      v_actor_role IN ('admin', 'hr_manager')
      OR v_actor_emp_id = v_req.employee_id
    ) THEN
      RAISE EXCEPTION 'Forbidden: insufficient privileges to cancel this leave request'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF v_req.status NOT IN ('pending', 'approved') THEN
    RAISE EXCEPTION 'Cannot cancel leave request with status %', v_req.status
      USING ERRCODE = 'check_violation';
  END IF;

  v_prev_status := v_req.status;

  SELECT * INTO v_leave_type FROM public.leave_types WHERE id = v_req.leave_type_id;
  SELECT * INTO v_emp FROM public.employees WHERE id = v_req.employee_id FOR UPDATE;

  -- Refund paid leave balance atomically if cancelling an already-approved request
  IF v_prev_status = 'approved' AND v_leave_type.is_paid THEN
    v_year := EXTRACT(YEAR FROM v_req.start_date)::integer;

    SELECT *
    INTO v_balance
    FROM public.leave_balances
    WHERE organization_id = v_req.organization_id
      AND employee_id = v_req.employee_id
      AND leave_type_id = v_req.leave_type_id
      AND year = v_year
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.leave_balances
      SET
        used_days = GREATEST(0, used_days - v_req.working_days),
        remaining_days = remaining_days + v_req.working_days
      WHERE id = v_balance.id;
    END IF;
  END IF;

  UPDATE public.leave_requests
  SET status = 'cancelled'
  WHERE id = p_leave_request_id
  RETURNING * INTO v_req;

  -- Restore employee status from on_leave to active if no other approved leave covers today
  IF v_prev_status = 'approved'
     AND CURRENT_DATE BETWEEN v_req.start_date AND v_req.end_date
     AND v_emp.employment_status = 'on_leave' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.leave_requests lr
      WHERE lr.organization_id = v_req.organization_id
        AND lr.employee_id = v_req.employee_id
        AND lr.id <> v_req.id
        AND lr.status = 'approved'
        AND CURRENT_DATE BETWEEN lr.start_date AND lr.end_date
    )
    INTO v_other_active_leave;

    IF NOT v_other_active_leave THEN
      UPDATE public.employees
      SET employment_status = 'active'
      WHERE id = v_req.employee_id;
    END IF;
  END IF;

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
    v_req.organization_id,
    p_actor_id,
    v_actor_name,
    'leave_cancelled',
    'leave_request',
    v_req.id,
    jsonb_build_object('status', v_prev_status),
    jsonb_build_object('status', 'cancelled'),
    jsonb_build_object(
      'employee_id', v_req.employee_id,
      'employee_name', v_emp.full_name,
      'leave_type', v_leave_type.name,
      'refunded_days', CASE WHEN v_prev_status = 'approved' AND v_leave_type.is_paid THEN v_req.working_days ELSE 0 END
    )
  );

  RETURN v_req;
END;
$$;

-- =============================================================================
-- 4. Real Scheduled Workflow Automations RPC (Idempotent Per Day)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.run_scheduled_automations(
  p_org_id uuid,
  p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_today_str text := to_char(CURRENT_DATE, 'YYYY-MM-DD');
  v_executed integer := 0;
  v_skipped integer := 0;
  v_details jsonb := '[]'::jsonb;
  v_hr_user_ids uuid[];
  v_hr_uid uuid;
  v_rule_id uuid;
  v_rule_key text;
  v_key text;
  v_inserted_id uuid;
  v_doc record;
  v_emp record;
  v_task record;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NOT public.is_hr_or_admin(p_org_id) THEN
      RAISE EXCEPTION 'Forbidden: only Admin and HR Manager roles can run scheduled automations'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF p_actor_id IS NOT NULL AND p_actor_id <> auth.uid() THEN
      RAISE EXCEPTION 'Forbidden: actor_id must match the authenticated user'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  SELECT array_agg(om.user_id)
  INTO v_hr_user_ids
  FROM public.organization_members om
  WHERE om.organization_id = p_org_id
    AND om.role IN ('admin', 'hr_manager');

  IF (v_hr_user_ids IS NULL OR array_length(v_hr_user_ids, 1) IS NULL) AND p_actor_id IS NOT NULL THEN
    v_hr_user_ids := ARRAY[p_actor_id];
  END IF;

  -- ---------------------------------------------------------------------------
  -- Rule 1: Documents expiring within 30 days
  -- Supports both seeded key ('doc_expiry_reminder') and canonical key ('document_expiring_30d')
  -- ---------------------------------------------------------------------------
  SELECT id, rule_key
  INTO v_rule_id, v_rule_key
  FROM public.automation_rules
  WHERE organization_id = p_org_id
    AND is_enabled = true
    AND rule_key IN ('doc_expiry_reminder', 'document_expiring_30d')
  ORDER BY (rule_key = 'doc_expiry_reminder') DESC
  LIMIT 1;

  IF v_rule_id IS NOT NULL THEN
    FOR v_doc IN
      SELECT
        ed.id,
        ed.title,
        ed.expires_at,
        ed.employee_id,
        e.full_name AS employee_name
      FROM public.employee_documents ed
      JOIN public.employees e ON e.id = ed.employee_id
      WHERE ed.organization_id = p_org_id
        AND ed.archived_at IS NULL
        AND e.deleted_at IS NULL
        AND ed.expires_at IS NOT NULL
        AND ed.expires_at BETWEEN CURRENT_DATE AND (CURRENT_DATE + 30)
        AND ed.status IN ('approved', 'expiring_soon')
      ORDER BY ed.expires_at ASC, ed.id ASC
    LOOP
      v_key := 'doc_expiring:' || v_doc.id::text || ':' || v_today_str;
      v_inserted_id := NULL;

      INSERT INTO public.automation_executions (
        organization_id,
        rule_id,
        idempotency_key,
        status,
        payload
      )
      VALUES (
        p_org_id,
        v_rule_id,
        v_key,
        'success',
        jsonb_build_object(
          'document_id', v_doc.id,
          'document_title', v_doc.title,
          'employee_id', v_doc.employee_id,
          'employee_name', v_doc.employee_name,
          'expires_at', v_doc.expires_at
        )
      )
      ON CONFLICT (organization_id, idempotency_key) DO NOTHING
      RETURNING id INTO v_inserted_id;

      IF v_inserted_id IS NULL THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_executed := v_executed + 1;

        IF v_hr_user_ids IS NOT NULL THEN
          FOREACH v_hr_uid IN ARRAY v_hr_user_ids LOOP
            INSERT INTO public.notifications (
              organization_id,
              user_id,
              type,
              title,
              body,
              entity_type,
              entity_id
            )
            VALUES (
              p_org_id,
              v_hr_uid,
              'document_expiring',
              'Document expiring soon: ' || v_doc.title || ' (' || v_doc.employee_name || ')',
              v_doc.title || ' for ' || v_doc.employee_name || ' expires on ' || v_doc.expires_at::text || '.',
              'employee_document',
              v_doc.id
            );
          END LOOP;
        END IF;

        v_details := v_details || jsonb_build_array(
          jsonb_build_object(
            'rule_key', v_rule_key,
            'idempotency_key', v_key,
            'entity_type', 'employee_document',
            'entity_id', v_doc.id,
            'summary', v_doc.title || ' (' || v_doc.employee_name || ') expires ' || v_doc.expires_at::text
          )
        );
      END IF;
    END LOOP;
  END IF;

  -- ---------------------------------------------------------------------------
  -- Rule 2: Joining dates approaching within 5 days
  -- Supports both seeded key ('welcome_orientation_digest') and canonical key ('joining_date_approaching')
  -- ---------------------------------------------------------------------------
  v_rule_id := NULL;
  v_rule_key := NULL;

  SELECT id, rule_key
  INTO v_rule_id, v_rule_key
  FROM public.automation_rules
  WHERE organization_id = p_org_id
    AND is_enabled = true
    AND rule_key IN ('welcome_orientation_digest', 'joining_date_approaching')
  ORDER BY (rule_key = 'welcome_orientation_digest') DESC
  LIMIT 1;

  IF v_rule_id IS NOT NULL THEN
    FOR v_emp IN
      SELECT
        e.id,
        e.full_name,
        e.joining_date
      FROM public.employees e
      WHERE e.organization_id = p_org_id
        AND e.deleted_at IS NULL
        AND e.employment_status = 'onboarding'
        AND e.joining_date IS NOT NULL
        AND e.joining_date BETWEEN CURRENT_DATE AND (CURRENT_DATE + 5)
      ORDER BY e.joining_date ASC, e.id ASC
    LOOP
      v_key := 'joining_soon:' || v_emp.id::text || ':' || v_today_str;
      v_inserted_id := NULL;

      INSERT INTO public.automation_executions (
        organization_id,
        rule_id,
        idempotency_key,
        status,
        payload
      )
      VALUES (
        p_org_id,
        v_rule_id,
        v_key,
        'success',
        jsonb_build_object(
          'employee_id', v_emp.id,
          'employee_name', v_emp.full_name,
          'joining_date', v_emp.joining_date
        )
      )
      ON CONFLICT (organization_id, idempotency_key) DO NOTHING
      RETURNING id INTO v_inserted_id;

      IF v_inserted_id IS NULL THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_executed := v_executed + 1;

        IF v_hr_user_ids IS NOT NULL THEN
          FOREACH v_hr_uid IN ARRAY v_hr_user_ids LOOP
            INSERT INTO public.notifications (
              organization_id,
              user_id,
              type,
              title,
              body,
              entity_type,
              entity_id
            )
            VALUES (
              p_org_id,
              v_hr_uid,
              'joining_reminder',
              'Upcoming joining date: ' || v_emp.full_name,
              v_emp.full_name || ' is scheduled to join on ' || v_emp.joining_date::text ||
                '. Confirm Day-1 readiness and orientation.',
              'employee',
              v_emp.id
            );
          END LOOP;
        END IF;

        v_details := v_details || jsonb_build_array(
          jsonb_build_object(
            'rule_key', v_rule_key,
            'idempotency_key', v_key,
            'entity_type', 'employee',
            'entity_id', v_emp.id,
            'summary', v_emp.full_name || ' joining on ' || v_emp.joining_date::text
          )
        );
      END IF;
    END LOOP;
  END IF;

  -- ---------------------------------------------------------------------------
  -- Rule 3: Overdue onboarding tasks
  -- Supports both seeded key ('overdue_task_escalation') and canonical key ('task_overdue')
  -- ---------------------------------------------------------------------------
  v_rule_id := NULL;
  v_rule_key := NULL;

  SELECT id, rule_key
  INTO v_rule_id, v_rule_key
  FROM public.automation_rules
  WHERE organization_id = p_org_id
    AND is_enabled = true
    AND rule_key IN ('overdue_task_escalation', 'task_overdue')
  ORDER BY (rule_key = 'overdue_task_escalation') DESC
  LIMIT 1;

  IF v_rule_id IS NOT NULL THEN
    FOR v_task IN
      SELECT
        t.id,
        t.title,
        t.due_date,
        t.employee_id,
        t.onboarding_id,
        e.full_name AS employee_name
      FROM public.tasks t
      LEFT JOIN public.employees e ON e.id = t.employee_id
      WHERE t.organization_id = p_org_id
        AND t.onboarding_id IS NOT NULL
        AND t.status <> 'completed'
        AND t.due_date IS NOT NULL
        AND t.due_date < CURRENT_DATE
      ORDER BY t.due_date ASC, t.id ASC
    LOOP
      v_key := 'task_overdue:' || v_task.id::text || ':' || v_today_str;
      v_inserted_id := NULL;

      INSERT INTO public.automation_executions (
        organization_id,
        rule_id,
        idempotency_key,
        status,
        payload
      )
      VALUES (
        p_org_id,
        v_rule_id,
        v_key,
        'success',
        jsonb_build_object(
          'task_id', v_task.id,
          'task_title', v_task.title,
          'due_date', v_task.due_date,
          'employee_id', v_task.employee_id,
          'onboarding_id', v_task.onboarding_id
        )
      )
      ON CONFLICT (organization_id, idempotency_key) DO NOTHING
      RETURNING id INTO v_inserted_id;

      IF v_inserted_id IS NULL THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_executed := v_executed + 1;

        IF v_hr_user_ids IS NOT NULL THEN
          FOREACH v_hr_uid IN ARRAY v_hr_user_ids LOOP
            INSERT INTO public.notifications (
              organization_id,
              user_id,
              type,
              title,
              body,
              entity_type,
              entity_id
            )
            VALUES (
              p_org_id,
              v_hr_uid,
              'task_overdue',
              'Overdue onboarding task: ' || v_task.title,
              COALESCE(v_task.employee_name || ' — ', '') || 'Due ' || v_task.due_date::text || '.',
              'task',
              v_task.id
            );
          END LOOP;
        END IF;

        v_details := v_details || jsonb_build_array(
          jsonb_build_object(
            'rule_key', v_rule_key,
            'idempotency_key', v_key,
            'entity_type', 'task',
            'entity_id', v_task.id,
            'summary', v_task.title || ' overdue since ' || v_task.due_date::text
          )
        );
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'executed', v_executed,
    'skipped', v_skipped,
    'details', v_details
  );
END;
$$;

-- Least-privilege execution grants (revoke PUBLIC & anon on all SECURITY DEFINER RPCs)
REVOKE ALL ON FUNCTION public.approve_leave_request(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_leave_request(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_leave_request(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.run_scheduled_automations(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.approve_leave_request(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_leave_request(uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_leave_request(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.run_scheduled_automations(uuid, uuid) TO authenticated, service_role;
