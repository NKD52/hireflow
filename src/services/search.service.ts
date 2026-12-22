import { createClient } from "@/lib/supabase/server";
import type {
  DocumentStatus,
  EmploymentStatus,
  SessionContext,
  TaskStatus,
} from "@/types/domain";

export interface SearchEmployeeHit {
  id: string;
  fullName: string;
  email: string;
  employeeCode: string;
  status: EmploymentStatus;
}

export interface SearchDepartmentHit {
  id: string;
  name: string;
  code: string;
}

export interface SearchDocumentHit {
  id: string;
  title: string;
  status: DocumentStatus;
  employeeId: string;
}

export interface SearchTaskHit {
  id: string;
  title: string;
  status: TaskStatus;
  employeeId: string | null;
}

export interface WorkspaceSearchResults {
  query: string;
  employees: SearchEmployeeHit[];
  departments: SearchDepartmentHit[];
  documents: SearchDocumentHit[];
  tasks: SearchTaskHit[];
}

function sanitizePostgrestPattern(input: string): string {
  return input.replace(/[%_,()]/g, " ").trim().slice(0, 80);
}

export async function searchWorkspace(
  session: SessionContext,
  rawQuery: string,
): Promise<WorkspaceSearchResults> {
  const cleaned = sanitizePostgrestPattern(rawQuery);
  if (!cleaned) {
    return {
      query: "",
      employees: [],
      departments: [],
      documents: [],
      tasks: [],
    };
  }

  const supabase = await createClient();
  const pattern = `%${cleaned}%`;
  const isEmployeeRole = session.role === "employee";
  const selfEmployeeId = session.employeeId;

  let employeesQuery = supabase
    .from("employees")
    .select("id, full_name, email, employee_code, employment_status")
    .eq("organization_id", session.orgId)
    .is("deleted_at", null)
    .or(
      `full_name.ilike.${pattern},email.ilike.${pattern},employee_code.ilike.${pattern}`,
    )
    .limit(6);

  const departmentsQuery = supabase
    .from("departments")
    .select("id, name, code")
    .eq("organization_id", session.orgId)
    .or(`name.ilike.${pattern},code.ilike.${pattern}`)
    .limit(5);

  let documentsQuery = supabase
    .from("employee_documents")
    .select("id, title, status, employee_id")
    .eq("organization_id", session.orgId)
    .is("archived_at", null)
    .ilike("title", pattern)
    .limit(6);

  let tasksQuery = supabase
    .from("tasks")
    .select("id, title, status, employee_id")
    .eq("organization_id", session.orgId)
    .or(`title.ilike.${pattern},description.ilike.${pattern}`)
    .limit(6);

  if (isEmployeeRole) {
    const scopeId = selfEmployeeId ?? "00000000-0000-0000-0000-000000000000";
    employeesQuery = employeesQuery.eq("id", scopeId);
    documentsQuery = documentsQuery.eq("employee_id", scopeId);
    tasksQuery = tasksQuery.eq("employee_id", scopeId);
  }

  const [empRes, deptRes, docRes, taskRes] = await Promise.all([
    employeesQuery,
    departmentsQuery,
    documentsQuery,
    tasksQuery,
  ]);

  return {
    query: cleaned,
    employees: (empRes.data ?? []).map((e) => ({
      id: e.id,
      fullName: e.full_name,
      email: e.email,
      employeeCode: e.employee_code,
      status: e.employment_status,
    })),
    departments: (deptRes.data ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
    })),
    documents: (docRes.data ?? []).map((d) => ({
      id: d.id,
      title: d.title,
      status: d.status,
      employeeId: d.employee_id,
    })),
    tasks: (taskRes.data ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      employeeId: t.employee_id,
    })),
  };
}
