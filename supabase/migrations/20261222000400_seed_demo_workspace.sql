-- =============================================================================
-- HireFlow Milestone 1 — Deterministic Northstar Industries Demo Seeder
-- Seeds 120 fictional Pakistani & international employees, 8 departments,
-- 15 positions, 10 document types, 25 active onboarding records, ~200 documents,
-- 60 tasks, 3 months leave history, 150 activity logs, 15 notifications,
-- 6 automation rules, 12 automation executions, and all 8 explicit demo scenarios.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.seed_demo_workspace(
  p_org_id uuid,
  p_owner_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Department IDs
  d_eng uuid;
  d_hr uuid;
  d_mkt uuid;
  d_fin uuid;
  d_sls uuid;
  d_ops uuid;
  d_sup uuid;
  d_dsn uuid;

  -- Position IDs
  p_swe uuid;
  p_sr_swe uuid;
  p_eng_mgr uuid;
  p_hr_mgr uuid;
  p_hr_coord uuid;
  p_mkt_lead uuid;
  p_growth uuid;
  p_fin_exec uuid;
  p_fin_anl uuid;
  p_sales_rep uuid;
  p_driver uuid;
  p_ops_coord uuid;
  p_support uuid;
  p_designer uuid;
  p_intern uuid;

  -- Document Type IDs
  dt_id uuid;
  dt_resume uuid;
  dt_offer uuid;
  dt_nda uuid;
  dt_dl uuid;
  dt_ins uuid;
  dt_reg uuid;
  dt_emp_agr uuid;
  dt_uni uuid;
  dt_int_agr uuid;

  -- Leave Type IDs
  lt_annual uuid;
  lt_sick uuid;
  lt_casual uuid;
  lt_unpaid uuid;

  -- Explicit Scenario Employee IDs
  e_bilal uuid;
  e_kamran uuid;
  e_amina uuid;
  e_hannah uuid;
  e_usman uuid;
  e_sofia uuid;
  e_tariq uuid;
  e_zainab uuid;
  e_head_eng uuid;
  e_head_hr uuid;

  -- Onboarding IDs for scenarios
  ob_bilal uuid;
  ob_amina uuid;
  ob_hannah uuid;
  ob_sofia uuid;

  -- Loop variables
  i integer;
  v_emp_id uuid;
  v_ob_id uuid;
  v_doc_id uuid;
  v_ver_id uuid;
  v_dept_id uuid;
  v_pos_id uuid;
  v_stage text;
  v_emp_status text;
  v_emp_type text;
  v_work_arr text;
  v_city text;
  v_country text;
  v_office text;
  v_join_date date;
  v_fname text;
  v_lname text;
  v_email text;
  v_phone text;
  v_norm_phone text;
  v_code text;
  v_req record;
  v_doc_status text;
  v_expires date;
  v_tpl_path text;
  v_rule_ids uuid[];
  v_emp_ids uuid[] := ARRAY[]::uuid[];
  v_active_emp_ids uuid[] := ARRAY[]::uuid[];
  v_onboard_ids uuid[] := ARRAY[]::uuid[];
  v_task_id uuid;

  v_first_names text[] := ARRAY[
    'Hassan', 'Ayesha', 'Omar', 'Fatima', 'Saad', 'Hira', 'Danish', 'Mahnoor',
    'Faisal', 'Sana', 'Imran', 'Nadia', 'Hamza', 'Zoya', 'Salman', 'Mariam',
    'Asad', 'Rabia', 'Waqas', 'Kinza', 'Farhan', 'Mehwish', 'Adeel', 'Anum',
    'Rizwan', 'Nimra', 'Shahzaib', 'Iqra', 'Junaid', 'Hafsa', 'Lucas', 'Clara',
    'Mateo', 'Elena', 'Kenji', 'Yuki', 'Liam', 'Chloe', 'Noah', 'Amara',
    'Priya', 'Arjun', 'Daniel', 'Maya', 'Victor', 'Nora', 'Ethan', 'Leila',
    'Soren', 'Freya', 'Tarek', 'Rami', 'Noor', 'Kareem', 'Zara', 'Yasir'
  ];

  v_last_names text[] := ARRAY[
    'Khan', 'Ahmed', 'Malik', 'Sheikh', 'Chaudhry', 'Hussain', 'Raza', 'Butt',
    'Mirza', 'Iqbal', 'Shah', 'Abbasi', 'Bhatti', 'Gondal', 'Naqvi', 'Hashmi',
    'Kiani', 'Jafri', 'Afridi', 'Yousaf', 'Ansari', 'Gillani', 'Saeed', 'Niazi',
    'Andersson', 'Moreau', 'Tanaka', 'Fernandez', 'Okafor', 'Patel', 'Weber', 'Rossi',
    'Novak', 'Kowalski', 'Chen', 'Kim', 'Silva', 'Haddad', 'Mansour', 'Bakr'
  ];

  v_cities text[] := ARRAY['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Dubai', 'London', 'Toronto', 'Berlin'];
  v_countries text[] := ARRAY['Pakistan', 'Pakistan', 'Pakistan', 'Pakistan', 'UAE', 'United Kingdom', 'Canada', 'Germany'];
  v_offices text[] := ARRAY['Lahore HQ', 'Karachi Hub', 'Islamabad Tech Park', 'Lahore HQ', 'Dubai Marina', 'London Office', 'Toronto Remote', 'Berlin Hub'];
  v_stages text[] := ARRAY[
    'application_received',
    'employee_details',
    'documents_pending',
    'documents_under_review',
    'verification_complete',
    'account_setup',
    'ready_to_join'
  ];
BEGIN
  -- 1. Organization settings & membership
  UPDATE public.organizations
  SET
    name = 'Northstar Industries',
    settings = jsonb_build_object(
      'timezone', 'Asia/Karachi',
      'working_days', jsonb_build_array('Mon', 'Tue', 'Wed', 'Thu', 'Fri'),
      'employee_code_prefix', 'NS',
      'default_expiry_warning_days', 30
    )
  WHERE id = p_org_id;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (p_org_id, p_owner_user_id, 'admin')
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = 'admin';

  -- 2. Departments (8)
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Engineering', 'ENG') RETURNING id INTO d_eng;
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Human Resources', 'HR') RETURNING id INTO d_hr;
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Marketing', 'MKT') RETURNING id INTO d_mkt;
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Finance', 'FIN') RETURNING id INTO d_fin;
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Sales', 'SLS') RETURNING id INTO d_sls;
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Operations', 'OPS') RETURNING id INTO d_ops;
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Customer Support', 'SUP') RETURNING id INTO d_sup;
  INSERT INTO public.departments (organization_id, name, code) VALUES (p_org_id, 'Design', 'DSN') RETURNING id INTO d_dsn;

  -- 3. Positions (15)
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_eng, 'Software Engineer', 'L3') RETURNING id INTO p_swe;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_eng, 'Senior Software Engineer', 'L4') RETURNING id INTO p_sr_swe;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_eng, 'Engineering Manager', 'M1') RETURNING id INTO p_eng_mgr;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_hr, 'HR Manager', 'M1') RETURNING id INTO p_hr_mgr;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_hr, 'HR Coordinator', 'L2') RETURNING id INTO p_hr_coord;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_mkt, 'Marketing Lead', 'L4') RETURNING id INTO p_mkt_lead;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_mkt, 'Growth Marketer', 'L3') RETURNING id INTO p_growth;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_fin, 'Finance Executive', 'L3') RETURNING id INTO p_fin_exec;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_fin, 'Financial Analyst', 'L2') RETURNING id INTO p_fin_anl;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_sls, 'Sales Representative', 'L3') RETURNING id INTO p_sales_rep;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_ops, 'Driver', 'L1') RETURNING id INTO p_driver;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_ops, 'Operations Coordinator', 'L2') RETURNING id INTO p_ops_coord;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_sup, 'Support Specialist', 'L2') RETURNING id INTO p_support;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_dsn, 'Product Designer', 'L3') RETURNING id INTO p_designer;
  INSERT INTO public.positions (organization_id, department_id, title, level) VALUES (p_org_id, d_eng, 'Intern', 'L0') RETURNING id INTO p_intern;

  -- 4. Document Types (10)
  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Identification', 'Identity', 'Government-issued ID or passport (use demo file only)', true, false, 30) RETURNING id INTO dt_id;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Resume', 'Hiring', 'Candidate CV or resume', true, false, 30) RETURNING id INTO dt_resume;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Offer Letter', 'Employment', 'Signed offer of employment', true, false, 30) RETURNING id INTO dt_offer;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'NDA', 'Legal', 'Mutual non-disclosure and confidentiality agreement', true, false, 30) RETURNING id INTO dt_nda;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Driving License', 'Compliance', 'Valid commercial or light-vehicle driving license', false, true, 30) RETURNING id INTO dt_dl;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Vehicle Insurance', 'Compliance', 'Active vehicle insurance certificate', false, true, 30) RETURNING id INTO dt_ins;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Vehicle Registration', 'Compliance', 'Vehicle registration book / smart card', false, true, 30) RETURNING id INTO dt_reg;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Employment Agreement', 'Employment', 'Full-time or fixed-term employment contract', false, false, 30) RETURNING id INTO dt_emp_agr;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'University Letter', 'Academic', 'Enrollment or bonafide university letter for interns', false, false, 30) RETURNING id INTO dt_uni;

  INSERT INTO public.document_types (organization_id, name, category, description, is_mandatory_default, requires_expiration, default_expiry_warning_days)
  VALUES (p_org_id, 'Internship Agreement', 'Employment', 'Signed internship program agreement', false, false, 30) RETURNING id INTO dt_int_agr;

  -- 5. Position Document Requirements Templates
  -- Software Engineer, Senior Software Engineer, Engineering Manager, Product Designer, Marketing, HR, Support, Operations Coordinator
  INSERT INTO public.position_document_requirements (organization_id, position_id, document_type_id, is_mandatory, requires_expiration)
  SELECT p_org_id, pos_id, doc_id, true, false
  FROM unnest(ARRAY[p_swe, p_sr_swe, p_eng_mgr, p_hr_mgr, p_hr_coord, p_mkt_lead, p_growth, p_ops_coord, p_support, p_designer]) AS pos_id
  CROSS JOIN unnest(ARRAY[dt_id, dt_resume, dt_offer, dt_nda]) AS doc_id;

  -- Driver (Identification + 3 expiring compliance docs)
  INSERT INTO public.position_document_requirements (organization_id, position_id, document_type_id, is_mandatory, requires_expiration) VALUES
    (p_org_id, p_driver, dt_id, true, false),
    (p_org_id, p_driver, dt_dl, true, true),
    (p_org_id, p_driver, dt_ins, true, true),
    (p_org_id, p_driver, dt_reg, true, true);

  -- Finance Executive, Financial Analyst, Sales Representative (+ Employment Agreement)
  INSERT INTO public.position_document_requirements (organization_id, position_id, document_type_id, is_mandatory, requires_expiration)
  SELECT p_org_id, pos_id, doc_id, true, false
  FROM unnest(ARRAY[p_fin_exec, p_fin_anl, p_sales_rep]) AS pos_id
  CROSS JOIN unnest(ARRAY[dt_id, dt_resume, dt_offer, dt_nda, dt_emp_agr]) AS doc_id;

  -- Intern (Identification, Resume, University Letter, Internship Agreement)
  INSERT INTO public.position_document_requirements (organization_id, position_id, document_type_id, is_mandatory, requires_expiration) VALUES
    (p_org_id, p_intern, dt_id, true, false),
    (p_org_id, p_intern, dt_resume, true, false),
    (p_org_id, p_intern, dt_uni, true, false),
    (p_org_id, p_intern, dt_int_agr, true, false);

  -- 6. Leadership & 8 Explicit Demo Scenario Employees (10 employees: NS-1001..NS-1010)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1009', 'Sana', 'Mirza', 'sana.mirza@northstar-demo.io', '+92-300-5550101', '923005550101',
    'Lahore', 'Pakistan', 'Lahore HQ', d_hr, p_hr_mgr, 'full_time', 'hybrid',
    CURRENT_DATE - 520, 'active'
  ) RETURNING id INTO e_head_hr;

  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1010', 'Salman', 'Qadir', 'salman.qadir@northstar-demo.io', '+92-300-5550102', '923005550102',
    'Lahore', 'Pakistan', 'Lahore HQ', d_eng, p_eng_mgr, 'full_time', 'hybrid',
    CURRENT_DATE - 610, 'active'
  ) RETURNING id INTO e_head_eng;

  UPDATE public.departments SET head_employee_id = e_head_hr WHERE id = d_hr;
  UPDATE public.departments SET head_employee_id = e_head_eng WHERE id = d_eng;

  -- Scenario 1: Bilal Mahmood (Documents Pending, missing NDA & Offer Letter)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1001', 'Bilal', 'Mahmood', 'bilal.mahmood@northstar-demo.io', '+92-321-5550111', '923215550111',
    'Lahore', 'Pakistan', 'Lahore HQ', d_eng, p_swe, e_head_eng, 'full_time', 'hybrid',
    CURRENT_DATE + 10, 'onboarding'
  ) RETURNING id INTO e_bilal;

  -- Scenario 2: Kamran Siddiqui (Active Driver with expired Driving License, expires_at = CURRENT_DATE - 12)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1002', 'Kamran', 'Siddiqui', 'kamran.siddiqui@northstar-demo.io', '+92-333-5550122', '923335550122',
    'Karachi', 'Pakistan', 'Karachi Hub', d_ops, p_driver, e_head_hr, 'full_time', 'onsite',
    CURRENT_DATE - 310, 'active'
  ) RETURNING id INTO e_kamran;

  -- Scenario 3: Amina Tariq (Documents Under Review, bound to organization_members.employee_id)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1003', 'Amina', 'Tariq', 'amina.tariq@northstar-demo.io', '+92-301-5550133', '923015550133',
    'Islamabad', 'Pakistan', 'Islamabad Tech Park', d_eng, p_swe, e_head_eng, 'full_time', 'hybrid',
    CURRENT_DATE + 7, 'onboarding'
  ) RETURNING id INTO e_amina;

  -- Bind Demo Role Switcher Employee persona to Amina Tariq
  UPDATE public.organization_members
  SET employee_id = e_amina
  WHERE organization_id = p_org_id
    AND user_id = p_owner_user_id;

  -- Scenario 4: Hannah Lindholm (Ready to Join, 100% approved docs & completed setup steps, joining in 3 days)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1004', 'Hannah', 'Lindholm', 'hannah.lindholm@northstar-demo.io', '+46-70-5550144', '46705550144',
    'London', 'United Kingdom', 'London Office', d_dsn, p_designer, e_head_eng, 'full_time', 'remote',
    CURRENT_DATE + 3, 'onboarding'
  ) RETURNING id INTO e_hannah;

  -- Scenario 5: Usman Qureshi (Active Finance Executive with pending Annual Leave request)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1005', 'Usman', 'Qureshi', 'usman.qureshi@northstar-demo.io', '+92-302-5550155', '923025550155',
    'Lahore', 'Pakistan', 'Lahore HQ', d_fin, p_fin_exec, e_head_hr, 'full_time', 'onsite',
    CURRENT_DATE - 240, 'active'
  ) RETURNING id INTO e_usman;

  -- Scenario 6: Sofia Alvarez (Account Setup with 2 overdue IT/HR onboarding tasks)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1006', 'Sofia', 'Alvarez', 'sofia.alvarez@northstar-demo.io', '+1-416-5550166', '14165550166',
    'Toronto', 'Canada', 'Toronto Remote', d_sls, p_sales_rep, e_head_hr, 'full_time', 'remote',
    CURRENT_DATE + 5, 'onboarding'
  ) RETURNING id INTO e_sofia;

  -- Scenario 7: Tariq Javed (Archived employee eligible for restoration & archived duplicate warning)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status, deleted_at
  ) VALUES (
    p_org_id, 'NS-1007', 'Tariq', 'Javed', 'tariq.javed@northstar-demo.io', '+92-345-5550177', '92345550177',
    'Karachi', 'Pakistan', 'Karachi Hub', d_ops, p_ops_coord, e_head_hr, 'full_time', 'onsite',
    CURRENT_DATE - 400, 'archived', now() - interval '14 days'
  ) RETURNING id INTO e_tariq;

  -- Scenario 8: Zainab Farooq (Active employee, phone +92-300-5550192 duplicate trigger)
  INSERT INTO public.employees (
    organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
    city, country, office_location, department_id, position_id, manager_id, employment_type, work_arrangement,
    joining_date, employment_status
  ) VALUES (
    p_org_id, 'NS-1008', 'Zainab', 'Farooq', 'zainab.farooq@northstar-demo.io', '+92-300-5550192', '923005550192',
    'Lahore', 'Pakistan', 'Lahore HQ', d_eng, p_sr_swe, e_head_eng, 'full_time', 'hybrid',
    CURRENT_DATE - 180, 'active'
  ) RETURNING id INTO e_zainab;

  v_emp_ids := ARRAY[e_bilal, e_kamran, e_amina, e_hannah, e_usman, e_sofia, e_tariq, e_zainab, e_head_hr, e_head_eng];
  v_active_emp_ids := ARRAY[e_kamran, e_usman, e_zainab, e_head_hr, e_head_eng];

  -- 7. Remaining 110 deterministic employees (NS-1011 .. NS-1120) -> Total 120 employees
  -- Employees 11..31 (21 employees) are in active onboarding (plus Bilal, Amina, Hannah, Sofia = 25 active onboarding!)
  -- Employees 32..38 (7 employees) are on_leave
  -- Employees 39..120 (82 employees) are active
  FOR i IN 11..120 LOOP
    v_fname := v_first_names[((i * 7) % array_length(v_first_names, 1)) + 1];
    v_lname := v_last_names[((i * 11) % array_length(v_last_names, 1)) + 1];
    v_code := 'NS-' || (1000 + i)::text;
    v_email := lower(v_fname || '.' || v_lname || '.' || i::text || '@northstar-demo.io');
    v_phone := '+92-30' || (i % 9)::text || '-555' || lpad((1000 + i)::text, 4, '0');
    v_norm_phone := regexp_replace(v_phone, '\D', '', 'g');

    v_city := v_cities[(i % array_length(v_cities, 1)) + 1];
    v_country := v_countries[(i % array_length(v_countries, 1)) + 1];
    v_office := v_offices[(i % array_length(v_offices, 1)) + 1];

    CASE (i % 15)
      WHEN 0 THEN v_dept_id := d_eng; v_pos_id := p_swe;
      WHEN 1 THEN v_dept_id := d_eng; v_pos_id := p_sr_swe;
      WHEN 2 THEN v_dept_id := d_eng; v_pos_id := p_intern;
      WHEN 3 THEN v_dept_id := d_hr;  v_pos_id := p_hr_coord;
      WHEN 4 THEN v_dept_id := d_mkt; v_pos_id := p_mkt_lead;
      WHEN 5 THEN v_dept_id := d_mkt; v_pos_id := p_growth;
      WHEN 6 THEN v_dept_id := d_fin; v_pos_id := p_fin_exec;
      WHEN 7 THEN v_dept_id := d_fin; v_pos_id := p_fin_anl;
      WHEN 8 THEN v_dept_id := d_sls; v_pos_id := p_sales_rep;
      WHEN 9 THEN v_dept_id := d_ops; v_pos_id := p_driver;
      WHEN 10 THEN v_dept_id := d_ops; v_pos_id := p_ops_coord;
      WHEN 11 THEN v_dept_id := d_sup; v_pos_id := p_support;
      WHEN 12 THEN v_dept_id := d_dsn; v_pos_id := p_designer;
      WHEN 13 THEN v_dept_id := d_eng; v_pos_id := p_swe;
      ELSE v_dept_id := d_sls; v_pos_id := p_sales_rep;
    END CASE;

    v_emp_type := CASE
      WHEN v_pos_id = p_intern THEN 'intern'
      WHEN i % 17 = 0 THEN 'contract'
      WHEN i % 23 = 0 THEN 'part_time'
      ELSE 'full_time'
    END;

    v_work_arr := CASE (i % 3)
      WHEN 0 THEN 'hybrid'
      WHEN 1 THEN 'onsite'
      ELSE 'remote'
    END;

    IF i <= 31 THEN
      v_emp_status := 'onboarding';
      v_join_date := CURRENT_DATE + ((i - 10) % 21 + 1);
    ELSIF i <= 38 THEN
      v_emp_status := 'on_leave';
      v_join_date := CURRENT_DATE - (60 + (i * 5));
    ELSE
      v_emp_status := 'active';
      v_join_date := CURRENT_DATE - (((i - 38) * 4) % 340 + 15);
    END IF;

    INSERT INTO public.employees (
      organization_id, employee_code, first_name, last_name, email, phone, normalized_phone,
      city, country, office_location, department_id, position_id, manager_id,
      employment_type, work_arrangement, joining_date, employment_status, created_at
    ) VALUES (
      p_org_id, v_code, v_fname, v_lname, v_email, v_phone, v_norm_phone,
      v_city, v_country, v_office, v_dept_id, v_pos_id,
      CASE WHEN v_dept_id = d_eng THEN e_head_eng ELSE e_head_hr END,
      v_emp_type, v_work_arr, v_join_date, v_emp_status,
      now() - ((125 - i) || ' days')::interval
    ) RETURNING id INTO v_emp_id;

    v_emp_ids := array_append(v_emp_ids, v_emp_id);
    IF v_emp_status IN ('active', 'on_leave') THEN
      v_active_emp_ids := array_append(v_active_emp_ids, v_emp_id);
    END IF;
  END LOOP;

  -- 8. Onboarding Records & Default Steps for the 4 Scenario Onboarding Employees + 21 Additional Onboarding Employees (= 25 active)
  -- Scenario 1: Bilal Mahmood (documents_pending)
  INSERT INTO public.onboarding_records (organization_id, employee_id, assigned_hr_id, current_stage, start_date, due_date, internal_notes)
  VALUES (p_org_id, e_bilal, p_owner_user_id, 'documents_pending', CURRENT_DATE - 5, CURRENT_DATE + 10, 'Awaiting signed NDA and Offer Letter from candidate.')
  RETURNING id INTO ob_bilal;

  -- Scenario 3: Amina Tariq (documents_under_review)
  INSERT INTO public.onboarding_records (organization_id, employee_id, assigned_hr_id, current_stage, start_date, due_date, internal_notes)
  VALUES (p_org_id, e_amina, p_owner_user_id, 'documents_under_review', CURRENT_DATE - 7, CURRENT_DATE + 7, 'All mandatory documents uploaded; awaiting final HR verification.')
  RETURNING id INTO ob_amina;

  -- Scenario 4: Hannah Lindholm (ready_to_join)
  INSERT INTO public.onboarding_records (organization_id, employee_id, assigned_hr_id, current_stage, start_date, due_date, internal_notes)
  VALUES (p_org_id, e_hannah, p_owner_user_id, 'ready_to_join', CURRENT_DATE - 14, CURRENT_DATE + 3, 'All documents verified and IT accounts provisioned. Ready for Day-1 orientation.')
  RETURNING id INTO ob_hannah;

  -- Scenario 6: Sofia Alvarez (account_setup)
  INSERT INTO public.onboarding_records (organization_id, employee_id, assigned_hr_id, current_stage, start_date, due_date, internal_notes)
  VALUES (p_org_id, e_sofia, p_owner_user_id, 'account_setup', CURRENT_DATE - 12, CURRENT_DATE + 5, 'Documents verified; IT laptop shipment and CRM seat provisioning are overdue.')
  RETURNING id INTO ob_sofia;

  v_onboard_ids := ARRAY[ob_bilal, ob_amina, ob_hannah, ob_sofia];

  -- Insert standard 5 onboarding steps for scenario onboarding records
  FOR i IN 1..4 LOOP
    v_ob_id := v_onboard_ids[i];
    INSERT INTO public.onboarding_steps (organization_id, onboarding_id, step_key, title, stage, is_required, is_completed, completed_at, sort_order) VALUES
      (p_org_id, v_ob_id, 'confirm_details', 'Confirm personal & employment details', 'employee_details', true, true, now() - interval '6 days', 1),
      (p_org_id, v_ob_id, 'collect_docs', 'Collect required position documents', 'documents_pending', true, (i IN (2, 3, 4)), CASE WHEN i IN (2, 3, 4) THEN now() - interval '4 days' END, 2),
      (p_org_id, v_ob_id, 'verify_docs', 'HR document verification sign-off', 'verification_complete', true, (i IN (3, 4)), CASE WHEN i IN (3, 4) THEN now() - interval '3 days' END, 3),
      (p_org_id, v_ob_id, 'account_provisioning', 'Provision company email, laptop & software access', 'account_setup', true, (i = 3), CASE WHEN i = 3 THEN now() - interval '1 day' END, 4),
      (p_org_id, v_ob_id, 'day1_orientation', 'Schedule Day-1 orientation & notify manager', 'ready_to_join', true, (i = 3), CASE WHEN i = 3 THEN now() - interval '12 hours' END, 5);
  END LOOP;

  -- Also create 21 onboarding records for employees 11..31 (total = 25 active onboarding)
  FOR i IN 11..31 LOOP
    v_emp_id := v_emp_ids[i];
    v_stage := v_stages[((i - 11) % array_length(v_stages, 1)) + 1];

    INSERT INTO public.onboarding_records (
      organization_id, employee_id, assigned_hr_id, current_stage, start_date, due_date, internal_notes
    ) VALUES (
      p_org_id, v_emp_id, p_owner_user_id, v_stage, CURRENT_DATE - ((i % 10) + 2), CURRENT_DATE + ((i % 14) + 3),
      'Standard Northstar Industries onboarding track.'
    ) RETURNING id INTO v_ob_id;

    v_onboard_ids := array_append(v_onboard_ids, v_ob_id);

    INSERT INTO public.onboarding_steps (organization_id, onboarding_id, step_key, title, stage, is_required, is_completed, completed_at, sort_order) VALUES
      (p_org_id, v_ob_id, 'confirm_details', 'Confirm personal & employment details', 'employee_details', true, public.onboarding_stage_index(v_stage) >= 3, CASE WHEN public.onboarding_stage_index(v_stage) >= 3 THEN now() - interval '4 days' END, 1),
      (p_org_id, v_ob_id, 'collect_docs', 'Collect required position documents', 'documents_pending', true, public.onboarding_stage_index(v_stage) >= 4, CASE WHEN public.onboarding_stage_index(v_stage) >= 4 THEN now() - interval '3 days' END, 2),
      (p_org_id, v_ob_id, 'verify_docs', 'HR document verification sign-off', 'verification_complete', true, public.onboarding_stage_index(v_stage) >= 5, CASE WHEN public.onboarding_stage_index(v_stage) >= 5 THEN now() - interval '2 days' END, 3),
      (p_org_id, v_ob_id, 'account_provisioning', 'Provision company email, laptop & software access', 'account_setup', true, public.onboarding_stage_index(v_stage) >= 7, CASE WHEN public.onboarding_stage_index(v_stage) >= 7 THEN now() - interval '1 day' END, 4),
      (p_org_id, v_ob_id, 'day1_orientation', 'Schedule Day-1 orientation & notify manager', 'ready_to_join', true, false, NULL, 5);
  END LOOP;

  -- Also create 5 completed onboarding records for recent active hires (for funnel & reopen demo)
  FOR i IN 39..43 LOOP
    v_emp_id := v_emp_ids[i];
    INSERT INTO public.onboarding_records (
      organization_id, employee_id, assigned_hr_id, current_stage, start_date, due_date, completed_at, internal_notes
    ) VALUES (
      p_org_id, v_emp_id, p_owner_user_id, 'completed', CURRENT_DATE - 35, CURRENT_DATE - 15, now() - interval '12 days',
      'Onboarding completed smoothly.'
    ) RETURNING id INTO v_ob_id;

    INSERT INTO public.onboarding_steps (organization_id, onboarding_id, step_key, title, stage, is_required, is_completed, completed_at, sort_order) VALUES
      (p_org_id, v_ob_id, 'confirm_details', 'Confirm personal & employment details', 'employee_details', true, true, now() - interval '30 days', 1),
      (p_org_id, v_ob_id, 'collect_docs', 'Collect required position documents', 'documents_pending', true, true, now() - interval '25 days', 2),
      (p_org_id, v_ob_id, 'verify_docs', 'HR document verification sign-off', 'verification_complete', true, true, now() - interval '20 days', 3),
      (p_org_id, v_ob_id, 'account_provisioning', 'Provision company email, laptop & software access', 'account_setup', true, true, now() - interval '16 days', 4),
      (p_org_id, v_ob_id, 'day1_orientation', 'Schedule Day-1 orientation & notify manager', 'ready_to_join', true, true, now() - interval '12 days', 5);
  END LOOP;

  -- 9. Materialize Document Requirements & ~200 Employee Documents + Versions + Reviews
  -- Cover all 25 active onboarding employees + Kamran + Usman + Zainab + completed onboarding + 20 more active employees (~53 employees x ~4 docs = ~212 docs)
  FOR i IN 1..55 LOOP
    v_emp_id := v_emp_ids[i];
    IF v_emp_id = e_tariq THEN
      CONTINUE;
    END IF;

    -- Materialize employee_document_requirements from position_document_requirements
    INSERT INTO public.employee_document_requirements (
      organization_id, employee_id, document_type_id, is_mandatory, requires_expiration, is_active, source
    )
    SELECT p_org_id, e.id, pdr.document_type_id, pdr.is_mandatory, pdr.requires_expiration, true, 'position_template'
    FROM public.employees e
    JOIN public.position_document_requirements pdr ON pdr.position_id = e.position_id
    WHERE e.id = v_emp_id
    ON CONFLICT (employee_id, document_type_id) DO NOTHING;

    -- Determine employee onboarding stage if any
    SELECT current_stage INTO v_stage
    FROM public.onboarding_records
    WHERE employee_id = v_emp_id
    LIMIT 1;

    FOR v_req IN
      SELECT edr.document_type_id, dt.name, edr.requires_expiration
      FROM public.employee_document_requirements edr
      JOIN public.document_types dt ON dt.id = edr.document_type_id
      WHERE edr.employee_id = v_emp_id
      ORDER BY dt.name
    LOOP
      v_expires := NULL;
      v_tpl_path := 'demo-templates/' || lower(replace(v_req.name, ' ', '-')) || '.pdf';

      -- Scenario-specific document states
      IF v_emp_id = e_bilal THEN
        IF v_req.name IN ('NDA', 'Offer Letter') THEN
          v_doc_status := 'missing';
        ELSE
          v_doc_status := 'approved';
        END IF;
      ELSIF v_emp_id = e_kamran THEN
        IF v_req.name = 'Driving License' THEN
          v_doc_status := 'expired';
          v_expires := CURRENT_DATE - 12;
        ELSIF v_req.name = 'Vehicle Insurance' THEN
          v_doc_status := 'expiring_soon';
          v_expires := CURRENT_DATE + 18;
        ELSIF v_req.name = 'Vehicle Registration' THEN
          v_doc_status := 'approved';
          v_expires := CURRENT_DATE + 210;
        ELSE
          v_doc_status := 'approved';
        END IF;
      ELSIF v_emp_id = e_amina THEN
        IF v_req.name IN ('Identification', 'Offer Letter') THEN
          v_doc_status := 'approved';
        ELSE
          v_doc_status := 'pending_review';
        END IF;
      ELSIF v_emp_id = e_hannah OR v_emp_id = e_sofia THEN
        v_doc_status := 'approved';
      ELSIF v_stage IS NOT NULL AND v_stage <> 'completed' THEN
        IF v_stage IN ('application_received', 'employee_details') THEN
          v_doc_status := 'missing';
        ELSIF v_stage = 'documents_pending' THEN
          v_doc_status := CASE WHEN v_req.name IN ('NDA', 'Offer Letter') THEN 'missing' ELSE 'pending_review' END;
        ELSIF v_stage = 'documents_under_review' THEN
          v_doc_status := CASE WHEN v_req.name = 'Identification' THEN 'approved' ELSE 'pending_review' END;
        ELSE
          v_doc_status := 'approved';
        END IF;
      ELSE
        -- Active / completed employee
        IF v_req.requires_expiration THEN
          IF (i % 7 = 0) THEN
            v_doc_status := 'expiring_soon';
            v_expires := CURRENT_DATE + ((i % 20) + 5);
          ELSE
            v_doc_status := 'approved';
            v_expires := CURRENT_DATE + 180 + (i * 2);
          END IF;
        ELSE
          v_doc_status := 'approved';
        END IF;
      END IF;

      INSERT INTO public.employee_documents (
        organization_id, employee_id, document_type_id, title, status, expires_at
      ) VALUES (
        p_org_id, v_emp_id, v_req.document_type_id, v_req.name, v_doc_status, v_expires
      ) RETURNING id INTO v_doc_id;

      -- Create document version if not missing
      IF v_doc_status <> 'missing' THEN
        INSERT INTO public.document_versions (
          organization_id, document_id, version_number, file_name, storage_path, mime_type, file_size_bytes, uploaded_by
        ) VALUES (
          p_org_id, v_doc_id, 1,
          lower(replace(v_req.name, ' ', '-')) || '-demo.pdf',
          v_tpl_path,
          'application/pdf',
          14336,
          p_owner_user_id
        ) RETURNING id INTO v_ver_id;

        UPDATE public.employee_documents
        SET current_version_id = v_ver_id
        WHERE id = v_doc_id;

        IF v_doc_status IN ('approved', 'expiring_soon', 'expired') THEN
          INSERT INTO public.document_reviews (
            organization_id, document_id, version_id, reviewer_id, decision, reason
          ) VALUES (
            p_org_id, v_doc_id, v_ver_id, p_owner_user_id, 'approved', 'Verified against Northstar Industries onboarding checklist.'
          );
        END IF;
      END IF;
    END LOOP;
  END LOOP;

  -- 10. Tasks (60 tasks, including Sofia Alvarez's 2 overdue IT/HR onboarding tasks)
  -- Scenario 6: Sofia Alvarez 2 overdue tasks (single-row inserts to avoid P0003 on RETURNING INTO)
  INSERT INTO public.tasks (organization_id, employee_id, onboarding_id, assignee_id, title, description, status, priority, due_date)
  VALUES (
    p_org_id, e_sofia, ob_sofia, p_owner_user_id,
    'Provision laptop & corporate VPN for Sofia Alvarez',
    'Ship MacBook Pro and configure Northstar SSO + VPN credentials.',
    'in_progress', 'urgent', CURRENT_DATE - 3
  )
  RETURNING id INTO v_task_id;

  INSERT INTO public.tasks (organization_id, employee_id, onboarding_id, assignee_id, title, description, status, priority, due_date)
  VALUES (
    p_org_id, e_sofia, ob_sofia, p_owner_user_id,
    'Grant CRM & Sales Hub permissions for Sofia Alvarez',
    'Assign Sales Representative seat and territory pipeline access.',
    'todo', 'high', CURRENT_DATE - 1
  );

  INSERT INTO public.task_comments (organization_id, task_id, author_id, body)
  VALUES (p_org_id, v_task_id, p_owner_user_id, 'Followed up with IT operations — awaiting courier tracking number.');

  -- Hannah Lindholm completed onboarding tasks (so Ready to Join -> Completed is unblocked!)
  INSERT INTO public.tasks (organization_id, employee_id, onboarding_id, assignee_id, title, description, status, priority, due_date, completed_at)
  VALUES
    (p_org_id, e_hannah, ob_hannah, p_owner_user_id, 'Provision Figma & Google Workspace for Hannah Lindholm', 'Design team toolset provisioned.', 'completed', 'medium', CURRENT_DATE - 2, now() - interval '2 days'),
    (p_org_id, e_hannah, ob_hannah, p_owner_user_id, 'Assign onboarding buddy for Hannah Lindholm', 'Paired with Design Lead for Week 1.', 'completed', 'low', CURRENT_DATE - 1, now() - interval '1 day');

  -- Remaining 56 tasks across onboarding & general HR operations
  FOR i IN 1..56 LOOP
    IF i <= 36 THEN
      v_ob_id := v_onboard_ids[((i - 1) % array_length(v_onboard_ids, 1)) + 1];
      SELECT employee_id INTO v_emp_id FROM public.onboarding_records WHERE id = v_ob_id;
      IF v_emp_id = e_hannah THEN
        v_emp_id := e_bilal;
        v_ob_id := ob_bilal;
      END IF;
    ELSE
      v_ob_id := NULL;
      v_emp_id := v_active_emp_ids[((i - 1) % array_length(v_active_emp_ids, 1)) + 1];
    END IF;

    INSERT INTO public.tasks (
      organization_id, employee_id, onboarding_id, assignee_id, title, description, status, priority, due_date, completed_at
    ) VALUES (
      p_org_id,
      v_emp_id,
      v_ob_id,
      p_owner_user_id,
      CASE (i % 6)
        WHEN 0 THEN 'Configure corporate email & SSO'
        WHEN 1 THEN 'Verify bank & payroll enrollment form'
        WHEN 2 THEN 'Assign hardware workstation'
        WHEN 3 THEN 'Schedule security awareness briefing'
        WHEN 4 THEN 'Complete manager welcome check-in'
        ELSE 'Confirm benefits enrollment selection'
      END || ' #' || i::text,
      'Operational HR task tracked in HireFlow.',
      CASE
        WHEN i % 3 = 0 THEN 'completed'
        WHEN i % 4 = 0 THEN 'in_progress'
        ELSE 'todo'
      END,
      CASE (i % 4)
        WHEN 0 THEN 'high'
        WHEN 1 THEN 'medium'
        WHEN 2 THEN 'low'
        ELSE 'urgent'
      END,
      CURRENT_DATE + ((i % 15) - 4),
      CASE WHEN i % 3 = 0 THEN now() - interval '2 days' ELSE NULL END
    );
  END LOOP;

  -- 11. Leave Types, Holidays, Leave Balances & 3 Months Leave History
  INSERT INTO public.leave_types (organization_id, name, default_days, is_paid) VALUES (p_org_id, 'Annual Leave', 20, true) RETURNING id INTO lt_annual;
  INSERT INTO public.leave_types (organization_id, name, default_days, is_paid) VALUES (p_org_id, 'Sick Leave', 10, true) RETURNING id INTO lt_sick;
  INSERT INTO public.leave_types (organization_id, name, default_days, is_paid) VALUES (p_org_id, 'Casual Leave', 8, true) RETURNING id INTO lt_casual;
  INSERT INTO public.leave_types (organization_id, name, default_days, is_paid) VALUES (p_org_id, 'Unpaid Leave', 15, false) RETURNING id INTO lt_unpaid;

  INSERT INTO public.holidays (organization_id, name, holiday_date, is_recurring) VALUES
    (p_org_id, 'New Year Day', make_date(EXTRACT(YEAR FROM CURRENT_DATE)::integer, 1, 1), true),
    (p_org_id, 'Pakistan Day', make_date(EXTRACT(YEAR FROM CURRENT_DATE)::integer, 3, 23), true),
    (p_org_id, 'Labour Day', make_date(EXTRACT(YEAR FROM CURRENT_DATE)::integer, 5, 1), true),
    (p_org_id, 'Independence Day', make_date(EXTRACT(YEAR FROM CURRENT_DATE)::integer, 8, 14), true),
    (p_org_id, 'Quaid-e-Azam Day', make_date(EXTRACT(YEAR FROM CURRENT_DATE)::integer, 12, 25), true);

  -- Leave balances for active employees (current year)
  INSERT INTO public.leave_balances (organization_id, employee_id, leave_type_id, year, allocated_days, used_days, remaining_days)
  SELECT
    p_org_id,
    e.id,
    lt.id,
    EXTRACT(YEAR FROM CURRENT_DATE)::integer,
    lt.default_days,
    CASE WHEN lt.id = lt_annual THEN 4 ELSE 1 END,
    lt.default_days - CASE WHEN lt.id = lt_annual THEN 4 ELSE 1 END
  FROM public.employees e
  CROSS JOIN public.leave_types lt
  WHERE e.organization_id = p_org_id
    AND e.deleted_at IS NULL
    AND lt.organization_id = p_org_id;

  -- Scenario 5: Usman Qureshi pending Annual Leave request
  INSERT INTO public.leave_requests (
    organization_id, employee_id, leave_type_id, start_date, end_date, working_days, status, reason
  ) VALUES (
    p_org_id, e_usman, lt_annual, CURRENT_DATE + 8, CURRENT_DATE + 12, 5, 'pending',
    'Family travel to northern areas — coverage arranged with Financial Analyst.'
  );

  -- 3 months of leave history (36 requests across active & on_leave employees)
  FOR i IN 1..36 LOOP
    v_emp_id := v_active_emp_ids[((i - 1) % array_length(v_active_emp_ids, 1)) + 1];
    INSERT INTO public.leave_requests (
      organization_id, employee_id, leave_type_id, start_date, end_date, working_days, status, reason, reviewed_by, created_at
    ) VALUES (
      p_org_id,
      v_emp_id,
      CASE (i % 3) WHEN 0 THEN lt_annual WHEN 1 THEN lt_sick ELSE lt_casual END,
      CURRENT_DATE - ((i * 2) % 85 + 2),
      CURRENT_DATE - ((i * 2) % 85) + (i % 3),
      (i % 3) + 1,
      CASE WHEN i <= 6 THEN 'pending' WHEN i % 9 = 0 THEN 'rejected' ELSE 'approved' END,
      CASE (i % 3) WHEN 0 THEN 'Scheduled annual time off' WHEN 1 THEN 'Medical recovery' ELSE 'Personal errands' END,
      CASE WHEN i > 6 THEN p_owner_user_id ELSE NULL END,
      now() - ((i * 2) || ' days')::interval
    );
  END LOOP;

  -- 12. Automation Rules (6) & Automation Executions (12)
  WITH inserted_rules AS (
    INSERT INTO public.automation_rules (organization_id, rule_key, name, trigger_event, action_description, is_enabled, is_essential)
    VALUES
      (p_org_id, 'auto_create_onboarding', 'Auto-start onboarding on hire', 'employee.created', 'Creates onboarding record, default steps, and position document requirements.', true, true),
      (p_org_id, 'auto_advance_verification', 'Advance stage on full doc approval', 'document.approved', 'Automatically moves onboarding to Verification Complete when all mandatory docs pass.', true, true),
      (p_org_id, 'doc_expiry_reminder', '30-day document expiry alert', 'document.expiring_soon', 'Notifies HR and employee 30 days before compliance document expiration.', true, false),
      (p_org_id, 'overdue_task_escalation', 'Overdue onboarding task escalation', 'task.overdue', 'Flags HR manager when onboarding IT/HR tasks exceed due date.', true, false),
      (p_org_id, 'duplicate_override_audit', 'Audit justified duplicate overrides', 'employee.duplicate_overridden', 'Writes high-priority audit entry when soft duplicate warning is overridden.', true, true),
      (p_org_id, 'welcome_orientation_digest', 'Pre-joining Day-1 reminder', 'onboarding.ready_to_join', 'Sends manager and HR orientation checklist 3 days before joining date.', true, false)
    RETURNING id
  )
  SELECT array_agg(id) INTO v_rule_ids FROM inserted_rules;

  FOR i IN 1..12 LOOP
    INSERT INTO public.automation_executions (
      organization_id, rule_id, idempotency_key, status, payload, executed_at
    ) VALUES (
      p_org_id,
      v_rule_ids[((i - 1) % array_length(v_rule_ids, 1)) + 1],
      'demo-exec-' || p_org_id::text || '-' || i::text,
      CASE WHEN i = 10 THEN 'skipped' ELSE 'success' END,
      jsonb_build_object('trigger_index', i, 'workspace', 'Northstar Industries'),
      now() - ((i * 6) || ' hours')::interval
    );
  END LOOP;

  -- 13. Notifications (15 for p_owner_user_id)
  INSERT INTO public.notifications (organization_id, user_id, type, title, body, entity_type, entity_id, read_at, created_at) VALUES
    (p_org_id, p_owner_user_id, 'document_review', 'Documents awaiting review for Amina Tariq', 'Resume and NDA uploaded and ready for HR verification.', 'employee', e_amina, NULL, now() - interval '25 minutes'),
    (p_org_id, p_owner_user_id, 'document_expired', 'Expired Driving License: Kamran Siddiqui', 'Driving License expired 12 days ago. Replacement upload required.', 'employee', e_kamran, NULL, now() - interval '2 hours'),
    (p_org_id, p_owner_user_id, 'task_overdue', '2 overdue onboarding tasks for Sofia Alvarez', 'Laptop provisioning and CRM access are past their due dates.', 'onboarding', ob_sofia, NULL, now() - interval '4 hours'),
    (p_org_id, p_owner_user_id, 'leave_request', 'Pending leave request from Usman Qureshi', 'Requested 5 working days of Annual Leave.', 'employee', e_usman, NULL, now() - interval '6 hours'),
    (p_org_id, p_owner_user_id, 'onboarding_ready', 'Hannah Lindholm is Ready to Join', 'All documents verified and setup steps completed. Joining in 3 days.', 'onboarding', ob_hannah, NULL, now() - interval '9 hours'),
    (p_org_id, p_owner_user_id, 'document_missing', 'Missing mandatory docs: Bilal Mahmood', 'NDA and Offer Letter have not been uploaded yet.', 'employee', e_bilal, NULL, now() - interval '12 hours');

  FOR i IN 7..15 LOOP
    INSERT INTO public.notifications (
      organization_id, user_id, type, title, body, entity_type, entity_id, read_at, created_at
    ) VALUES (
      p_org_id,
      p_owner_user_id,
      CASE (i % 3) WHEN 0 THEN 'onboarding_update' WHEN 1 THEN 'document_approved' ELSE 'employee_added' END,
      'Northstar HR update #' || i::text,
      'Routine workspace operational notification.',
      'employee',
      v_emp_ids[(i % 20) + 1],
      CASE WHEN i > 9 THEN now() - interval '1 day' ELSE NULL END,
      now() - ((i * 5) || ' hours')::interval
    );
  END LOOP;

  -- 14. Activity Logs (150 entries across employees, onboarding, documents, leave, tasks, organization)
  FOR i IN 1..150 LOOP
    INSERT INTO public.activity_logs (
      organization_id, actor_id, actor_name, action, entity_type, entity_id, previous_values, updated_values, metadata, created_at
    ) VALUES (
      p_org_id,
      p_owner_user_id,
      CASE WHEN i % 4 = 0 THEN 'Sana Mirza' WHEN i % 4 = 1 THEN 'Salman Qadir' ELSE 'HR Operations' END,
      CASE (i % 8)
        WHEN 0 THEN 'employee_created'
        WHEN 1 THEN 'document_uploaded'
        WHEN 2 THEN 'document_approved'
        WHEN 3 THEN 'onboarding_stage_changed'
        WHEN 4 THEN 'task_completed'
        WHEN 5 THEN 'leave_approved'
        WHEN 6 THEN 'employee_updated'
        ELSE 'organization_settings_updated'
      END,
      CASE (i % 8)
        WHEN 0 THEN 'employee'
        WHEN 1 THEN 'document'
        WHEN 2 THEN 'document'
        WHEN 3 THEN 'onboarding'
        WHEN 4 THEN 'task'
        WHEN 5 THEN 'leave'
        WHEN 6 THEN 'employee'
        ELSE 'organization'
      END,
      v_emp_ids[((i - 1) % array_length(v_emp_ids, 1)) + 1],
      jsonb_build_object('status', 'previous'),
      jsonb_build_object('status', 'updated'),
      jsonb_build_object('seed_sequence', i),
      now() - ((i * 4) || ' hours')::interval
    );
  END LOOP;

  -- 15. Reconcile all onboarding summary counters & progress percentages atomically
  PERFORM public.reconcile_onboarding_summaries(p_org_id);
END;
$$;

REVOKE ALL ON FUNCTION public.seed_demo_workspace(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_demo_workspace(uuid, uuid) TO service_role;
