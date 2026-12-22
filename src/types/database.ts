import type {
  AutomationExecutionStatus,
  DocumentReviewDecision,
  DocumentStatus,
  EmploymentStatus,
  EmploymentType,
  LeaveRequestStatus,
  OnboardingStage,
  OrgRole,
  TaskPriority,
  TaskStatus,
  WorkArrangement,
} from "@/types/domain";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      organizations: TableDef<
        {
          id: string;
          name: string;
          slug: string;
          is_demo: boolean;
          expires_at: string | null;
          settings: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          name: string;
          slug: string;
          is_demo?: boolean;
          expires_at?: string | null;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          name?: string;
          slug?: string;
          is_demo?: boolean;
          expires_at?: string | null;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      profiles: TableDef<
        {
          id: string;
          full_name: string | null;
          email: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          full_name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          full_name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      organization_members: TableDef<
        {
          id: string;
          organization_id: string;
          user_id: string;
          role: OrgRole;
          employee_id: string | null;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          user_id: string;
          role: OrgRole;
          employee_id?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          user_id?: string;
          role?: OrgRole;
          employee_id?: string | null;
          created_at?: string;
        }
      >;
      departments: TableDef<
        {
          id: string;
          organization_id: string;
          name: string;
          code: string;
          head_employee_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          code: string;
          head_employee_id?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          name?: string;
          code?: string;
          head_employee_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      positions: TableDef<
        {
          id: string;
          organization_id: string;
          department_id: string | null;
          title: string;
          level: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          department_id?: string | null;
          title: string;
          level?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          department_id?: string | null;
          title?: string;
          level?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      employees: TableDef<
        {
          id: string;
          organization_id: string;
          employee_code: string;
          first_name: string;
          last_name: string;
          full_name: string;
          email: string;
          normalized_email: string;
          phone: string | null;
          normalized_phone: string | null;
          city: string | null;
          country: string | null;
          office_location: string | null;
          avatar_url: string | null;
          department_id: string | null;
          position_id: string | null;
          manager_id: string | null;
          employment_type: EmploymentType;
          work_arrangement: WorkArrangement;
          joining_date: string | null;
          employment_status: EmploymentStatus;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          employee_code: string;
          first_name: string;
          last_name: string;
          email: string;
          phone?: string | null;
          normalized_phone?: string | null;
          city?: string | null;
          country?: string | null;
          office_location?: string | null;
          avatar_url?: string | null;
          department_id?: string | null;
          position_id?: string | null;
          manager_id?: string | null;
          employment_type?: EmploymentType;
          work_arrangement?: WorkArrangement;
          joining_date?: string | null;
          employment_status?: EmploymentStatus;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          employee_code?: string;
          first_name?: string;
          last_name?: string;
          email?: string;
          phone?: string | null;
          normalized_phone?: string | null;
          city?: string | null;
          country?: string | null;
          office_location?: string | null;
          avatar_url?: string | null;
          department_id?: string | null;
          position_id?: string | null;
          manager_id?: string | null;
          employment_type?: EmploymentType;
          work_arrangement?: WorkArrangement;
          joining_date?: string | null;
          employment_status?: EmploymentStatus;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      employee_drafts: TableDef<
        {
          id: string;
          organization_id: string;
          created_by: string;
          step: number;
          payload: Json;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          created_by: string;
          step?: number;
          payload?: Json;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          created_by?: string;
          step?: number;
          payload?: Json;
          updated_at?: string;
        }
      >;
      onboarding_records: TableDef<
        {
          id: string;
          organization_id: string;
          employee_id: string;
          assigned_hr_id: string | null;
          current_stage: OnboardingStage;
          start_date: string;
          due_date: string | null;
          completed_at: string | null;
          reopened_count: number;
          required_document_count: number;
          approved_document_count: number;
          total_step_count: number;
          completed_step_count: number;
          total_task_count: number;
          completed_task_count: number;
          progress_percentage: number;
          internal_notes: string | null;
          last_status_update: string;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          employee_id: string;
          assigned_hr_id?: string | null;
          current_stage?: OnboardingStage;
          start_date?: string;
          due_date?: string | null;
          completed_at?: string | null;
          reopened_count?: number;
          required_document_count?: number;
          approved_document_count?: number;
          total_step_count?: number;
          completed_step_count?: number;
          total_task_count?: number;
          completed_task_count?: number;
          progress_percentage?: number;
          internal_notes?: string | null;
          last_status_update?: string;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          employee_id?: string;
          assigned_hr_id?: string | null;
          current_stage?: OnboardingStage;
          start_date?: string;
          due_date?: string | null;
          completed_at?: string | null;
          reopened_count?: number;
          required_document_count?: number;
          approved_document_count?: number;
          total_step_count?: number;
          completed_step_count?: number;
          total_task_count?: number;
          completed_task_count?: number;
          progress_percentage?: number;
          internal_notes?: string | null;
          last_status_update?: string;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      onboarding_steps: TableDef<
        {
          id: string;
          organization_id: string;
          onboarding_id: string;
          step_key: string;
          title: string;
          stage: OnboardingStage;
          is_required: boolean;
          is_completed: boolean;
          completed_at: string | null;
          completed_by: string | null;
          sort_order: number;
        },
        {
          id?: string;
          organization_id: string;
          onboarding_id: string;
          step_key: string;
          title: string;
          stage: OnboardingStage;
          is_required?: boolean;
          is_completed?: boolean;
          completed_at?: string | null;
          completed_by?: string | null;
          sort_order?: number;
        },
        {
          id?: string;
          organization_id?: string;
          onboarding_id?: string;
          step_key?: string;
          title?: string;
          stage?: OnboardingStage;
          is_required?: boolean;
          is_completed?: boolean;
          completed_at?: string | null;
          completed_by?: string | null;
          sort_order?: number;
        }
      >;
      document_types: TableDef<
        {
          id: string;
          organization_id: string;
          name: string;
          category: string;
          description: string | null;
          is_mandatory_default: boolean;
          requires_expiration: boolean;
          default_expiry_warning_days: number;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          category: string;
          description?: string | null;
          is_mandatory_default?: boolean;
          requires_expiration?: boolean;
          default_expiry_warning_days?: number;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          name?: string;
          category?: string;
          description?: string | null;
          is_mandatory_default?: boolean;
          requires_expiration?: boolean;
          default_expiry_warning_days?: number;
          created_at?: string;
        }
      >;
      position_document_requirements: TableDef<
        {
          id: string;
          organization_id: string;
          position_id: string;
          document_type_id: string;
          is_mandatory: boolean;
          requires_expiration: boolean;
        },
        {
          id?: string;
          organization_id: string;
          position_id: string;
          document_type_id: string;
          is_mandatory?: boolean;
          requires_expiration?: boolean;
        },
        {
          id?: string;
          organization_id?: string;
          position_id?: string;
          document_type_id?: string;
          is_mandatory?: boolean;
          requires_expiration?: boolean;
        }
      >;
      employee_document_requirements: TableDef<
        {
          id: string;
          organization_id: string;
          employee_id: string;
          document_type_id: string;
          is_mandatory: boolean;
          requires_expiration: boolean;
          is_active: boolean;
          source: "position_template" | "custom";
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          employee_id: string;
          document_type_id: string;
          is_mandatory?: boolean;
          requires_expiration?: boolean;
          is_active?: boolean;
          source?: "position_template" | "custom";
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          employee_id?: string;
          document_type_id?: string;
          is_mandatory?: boolean;
          requires_expiration?: boolean;
          is_active?: boolean;
          source?: "position_template" | "custom";
          created_at?: string;
        }
      >;
      employee_documents: TableDef<
        {
          id: string;
          organization_id: string;
          employee_id: string;
          document_type_id: string;
          title: string;
          status: DocumentStatus;
          current_version_id: string | null;
          expires_at: string | null;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          employee_id: string;
          document_type_id: string;
          title: string;
          status?: DocumentStatus;
          current_version_id?: string | null;
          expires_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          employee_id?: string;
          document_type_id?: string;
          title?: string;
          status?: DocumentStatus;
          current_version_id?: string | null;
          expires_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      document_versions: TableDef<
        {
          id: string;
          organization_id: string;
          document_id: string;
          version_number: number;
          file_name: string;
          storage_path: string;
          mime_type: string;
          file_size_bytes: number;
          uploaded_by: string | null;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          document_id: string;
          version_number: number;
          file_name: string;
          storage_path: string;
          mime_type: string;
          file_size_bytes: number;
          uploaded_by?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          document_id?: string;
          version_number?: number;
          file_name?: string;
          storage_path?: string;
          mime_type?: string;
          file_size_bytes?: number;
          uploaded_by?: string | null;
          created_at?: string;
        }
      >;
      document_reviews: TableDef<
        {
          id: string;
          organization_id: string;
          document_id: string;
          version_id: string | null;
          reviewer_id: string | null;
          decision: DocumentReviewDecision;
          reason: string | null;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          document_id: string;
          version_id?: string | null;
          reviewer_id?: string | null;
          decision: DocumentReviewDecision;
          reason?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          document_id?: string;
          version_id?: string | null;
          reviewer_id?: string | null;
          decision?: DocumentReviewDecision;
          reason?: string | null;
          created_at?: string;
        }
      >;
      leave_types: TableDef<
        {
          id: string;
          organization_id: string;
          name: string;
          default_days: number;
          is_paid: boolean;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          default_days?: number;
          is_paid?: boolean;
        },
        {
          id?: string;
          organization_id?: string;
          name?: string;
          default_days?: number;
          is_paid?: boolean;
        }
      >;
      leave_balances: TableDef<
        {
          id: string;
          organization_id: string;
          employee_id: string;
          leave_type_id: string;
          year: number;
          allocated_days: number;
          used_days: number;
          remaining_days: number;
        },
        {
          id?: string;
          organization_id: string;
          employee_id: string;
          leave_type_id: string;
          year: number;
          allocated_days?: number;
          used_days?: number;
          remaining_days?: number;
        },
        {
          id?: string;
          organization_id?: string;
          employee_id?: string;
          leave_type_id?: string;
          year?: number;
          allocated_days?: number;
          used_days?: number;
          remaining_days?: number;
        }
      >;
      leave_requests: TableDef<
        {
          id: string;
          organization_id: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          working_days: number;
          status: LeaveRequestStatus;
          reason: string | null;
          reviewed_by: string | null;
          rejection_reason: string | null;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          working_days: number;
          status?: LeaveRequestStatus;
          reason?: string | null;
          reviewed_by?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          employee_id?: string;
          leave_type_id?: string;
          start_date?: string;
          end_date?: string;
          working_days?: number;
          status?: LeaveRequestStatus;
          reason?: string | null;
          reviewed_by?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
        }
      >;
      holidays: TableDef<
        {
          id: string;
          organization_id: string;
          name: string;
          holiday_date: string;
          is_recurring: boolean;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          holiday_date: string;
          is_recurring?: boolean;
        },
        {
          id?: string;
          organization_id?: string;
          name?: string;
          holiday_date?: string;
          is_recurring?: boolean;
        }
      >;
      tasks: TableDef<
        {
          id: string;
          organization_id: string;
          employee_id: string | null;
          onboarding_id: string | null;
          assignee_id: string | null;
          title: string;
          description: string | null;
          status: TaskStatus;
          priority: TaskPriority;
          due_date: string | null;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          employee_id?: string | null;
          onboarding_id?: string | null;
          assignee_id?: string | null;
          title: string;
          description?: string | null;
          status?: TaskStatus;
          priority?: TaskPriority;
          due_date?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          employee_id?: string | null;
          onboarding_id?: string | null;
          assignee_id?: string | null;
          title?: string;
          description?: string | null;
          status?: TaskStatus;
          priority?: TaskPriority;
          due_date?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      task_comments: TableDef<
        {
          id: string;
          organization_id: string;
          task_id: string;
          author_id: string | null;
          body: string;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          task_id: string;
          author_id?: string | null;
          body: string;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          task_id?: string;
          author_id?: string | null;
          body?: string;
          created_at?: string;
        }
      >;
      notifications: TableDef<
        {
          id: string;
          organization_id: string;
          user_id: string;
          type: string;
          title: string;
          body: string | null;
          entity_type: string | null;
          entity_id: string | null;
          read_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          user_id: string;
          type: string;
          title: string;
          body?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          user_id?: string;
          type?: string;
          title?: string;
          body?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        }
      >;
      activity_logs: TableDef<
        {
          id: string;
          organization_id: string;
          actor_id: string | null;
          actor_name: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          previous_values: Json | null;
          updated_values: Json | null;
          metadata: Json | null;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          actor_id?: string | null;
          actor_name?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          previous_values?: Json | null;
          updated_values?: Json | null;
          metadata?: Json | null;
          created_at?: string;
        },
        never
      >;
      automation_rules: TableDef<
        {
          id: string;
          organization_id: string;
          rule_key: string;
          name: string;
          trigger_event: string;
          action_description: string | null;
          is_enabled: boolean;
          is_essential: boolean;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          rule_key: string;
          name: string;
          trigger_event: string;
          action_description?: string | null;
          is_enabled?: boolean;
          is_essential?: boolean;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          rule_key?: string;
          name?: string;
          trigger_event?: string;
          action_description?: string | null;
          is_enabled?: boolean;
          is_essential?: boolean;
          created_at?: string;
        }
      >;
      automation_executions: TableDef<
        {
          id: string;
          organization_id: string;
          rule_id: string;
          idempotency_key: string;
          status: AutomationExecutionStatus;
          payload: Json | null;
          error_message: string | null;
          executed_at: string;
        },
        {
          id?: string;
          organization_id: string;
          rule_id: string;
          idempotency_key: string;
          status: AutomationExecutionStatus;
          payload?: Json | null;
          error_message?: string | null;
          executed_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          rule_id?: string;
          idempotency_key?: string;
          status?: AutomationExecutionStatus;
          payload?: Json | null;
          error_message?: string | null;
          executed_at?: string;
        }
      >;
      demo_workspaces: TableDef<
        {
          id: string;
          organization_id: string;
          owner_user_id: string;
          storage_bytes_used: number;
          storage_limit_bytes: number;
          last_active_at: string;
          expires_at: string;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          owner_user_id: string;
          storage_bytes_used?: number;
          storage_limit_bytes?: number;
          last_active_at?: string;
          expires_at?: string;
          created_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          owner_user_id?: string;
          storage_bytes_used?: number;
          storage_limit_bytes?: number;
          last_active_at?: string;
          expires_at?: string;
          created_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      check_employee_duplicates: {
        Args: {
          p_org_id: string;
          p_email: string | null;
          p_phone: string | null;
          p_employee_code: string | null;
          p_full_name: string | null;
          p_exclude_id?: string | null;
        };
        Returns: {
          employee_id: string;
          employee_code: string;
          full_name: string;
          email: string;
          phone: string | null;
          employment_status: EmploymentStatus;
          blocking: boolean;
          is_archived: boolean;
          matched_fields: string[];
          similarity_score: number;
        }[];
      };
      recalculate_onboarding_summary: {
        Args: {
          p_onboarding_id: string;
        };
        Returns: Database["public"]["Tables"]["onboarding_records"]["Row"];
      };
      reconcile_onboarding_summaries: {
        Args: {
          p_org_id: string;
        };
        Returns: number;
      };
      transition_onboarding_stage: {
        Args: {
          p_onboarding_id: string;
          p_target_stage: OnboardingStage;
          p_actor_id: string;
          p_reopen_reason?: string | null;
        };
        Returns: Database["public"]["Tables"]["onboarding_records"]["Row"];
      };
      seed_demo_workspace: {
        Args: {
          p_org_id: string;
          p_owner_user_id: string;
        };
        Returns: void;
      };
      cleanup_expired_demo_workspaces: {
        Args: Record<string, never>;
        Returns: number;
      };
      approve_leave_request: {
        Args: {
          p_leave_request_id: string;
          p_actor_id: string;
        };
        Returns: Database["public"]["Tables"]["leave_requests"]["Row"];
      };
      reject_leave_request: {
        Args: {
          p_leave_request_id: string;
          p_actor_id: string;
          p_reason: string;
        };
        Returns: Database["public"]["Tables"]["leave_requests"]["Row"];
      };
      cancel_leave_request: {
        Args: {
          p_leave_request_id: string;
          p_actor_id: string;
        };
        Returns: Database["public"]["Tables"]["leave_requests"]["Row"];
      };
      run_scheduled_automations: {
        Args: {
          p_org_id: string;
          p_actor_id: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
