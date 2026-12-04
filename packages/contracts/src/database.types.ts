export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      announcement_branches: {
        Row: {
          announcement_id: string;
          branch_id: string;
          created_at: string;
          organization_id: string;
        };
        Insert: {
          announcement_id: string;
          branch_id: string;
          created_at?: string;
          organization_id: string;
        };
        Update: {
          announcement_id?: string;
          branch_id?: string;
          created_at?: string;
          organization_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcement_branches_announcement_tenant_fkey";
            columns: ["announcement_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "announcements";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "announcement_branches_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      announcement_recipients: {
        Row: {
          announcement_id: string;
          created_at: string;
          id: string;
          membership_id: string;
          notification_id: string | null;
          organization_id: string;
          read_at: string | null;
          recipient_user_id: string;
        };
        Insert: {
          announcement_id: string;
          created_at?: string;
          id?: string;
          membership_id: string;
          notification_id?: string | null;
          organization_id: string;
          read_at?: string | null;
          recipient_user_id: string;
        };
        Update: {
          announcement_id?: string;
          created_at?: string;
          id?: string;
          membership_id?: string;
          notification_id?: string | null;
          organization_id?: string;
          read_at?: string | null;
          recipient_user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcement_recipients_announcement_tenant_fkey";
            columns: ["announcement_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "announcements";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "announcement_recipients_membership_tenant_fkey";
            columns: ["membership_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "organization_memberships";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "announcement_recipients_notification_tenant_fkey";
            columns: ["notification_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      announcements: {
        Row: {
          body: string;
          created_by: string;
          expires_at: string | null;
          id: string;
          organization_id: string;
          published_at: string;
          target_type: Database["public"]["Enums"]["announcement_target_type"];
          title: string;
          withdrawal_reason: string | null;
          withdrawn_at: string | null;
          withdrawn_by: string | null;
        };
        Insert: {
          body: string;
          created_by: string;
          expires_at?: string | null;
          id?: string;
          organization_id: string;
          published_at?: string;
          target_type: Database["public"]["Enums"]["announcement_target_type"];
          title: string;
          withdrawal_reason?: string | null;
          withdrawn_at?: string | null;
          withdrawn_by?: string | null;
        };
        Update: {
          body?: string;
          created_by?: string;
          expires_at?: string | null;
          id?: string;
          organization_id?: string;
          published_at?: string;
          target_type?: Database["public"]["Enums"]["announcement_target_type"];
          title?: string;
          withdrawal_reason?: string | null;
          withdrawn_at?: string | null;
          withdrawn_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance_adjustments: {
        Row: {
          actor_user_id: string;
          adjustment_version: number;
          after_state: Json;
          attendance_session_id: string;
          before_state: Json;
          calculation_rule_version: number;
          correction_request_id: string;
          created_at: string;
          id: string;
          organization_id: string;
          previous_adjustment_id: string | null;
          reason: string;
        };
        Insert: {
          actor_user_id: string;
          adjustment_version: number;
          after_state: Json;
          attendance_session_id: string;
          before_state: Json;
          calculation_rule_version: number;
          correction_request_id: string;
          created_at?: string;
          id?: string;
          organization_id: string;
          previous_adjustment_id?: string | null;
          reason: string;
        };
        Update: {
          actor_user_id?: string;
          adjustment_version?: number;
          after_state?: Json;
          attendance_session_id?: string;
          before_state?: Json;
          calculation_rule_version?: number;
          correction_request_id?: string;
          created_at?: string;
          id?: string;
          organization_id?: string;
          previous_adjustment_id?: string | null;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_adjustments_previous_adjustment_id_fkey";
            columns: ["previous_adjustment_id"];
            isOneToOne: false;
            referencedRelation: "attendance_adjustments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_adjustments_request_tenant_fkey";
            columns: ["correction_request_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "correction_requests";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "attendance_adjustments_session_tenant_fkey";
            columns: ["attendance_session_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "attendance_sessions";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      attendance_events: {
        Row: {
          branch_id: string | null;
          created_at: string;
          employee_id: string;
          entry_point_id: string | null;
          event_type: Database["public"]["Enums"]["attendance_event_type"];
          id: string;
          idempotency_key: string;
          metadata: Json;
          occurred_at: string;
          organization_id: string;
          session_id: string;
        };
        Insert: {
          branch_id?: string | null;
          created_at?: string;
          employee_id: string;
          entry_point_id?: string | null;
          event_type: Database["public"]["Enums"]["attendance_event_type"];
          id?: string;
          idempotency_key: string;
          metadata?: Json;
          occurred_at?: string;
          organization_id: string;
          session_id: string;
        };
        Update: {
          branch_id?: string | null;
          created_at?: string;
          employee_id?: string;
          entry_point_id?: string | null;
          event_type?: Database["public"]["Enums"]["attendance_event_type"];
          id?: string;
          idempotency_key?: string;
          metadata?: Json;
          occurred_at?: string;
          organization_id?: string;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_events_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "attendance_events_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "attendance_events_entry_tenant_fkey";
            columns: ["entry_point_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "qr_entry_points";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "attendance_events_session_tenant_fkey";
            columns: ["session_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "attendance_sessions";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      attendance_sessions: {
        Row: {
          adjustment_version: number;
          branch_id: string;
          break_duration_exceeded: boolean;
          calculation_rule_version: number;
          check_in_at: string;
          check_out_at: string | null;
          checkout_branch_mismatch: boolean;
          created_at: string;
          current_break_started_at: string | null;
          early_departure_beyond_tolerance_seconds: number | null;
          early_departure_deviation_seconds: number | null;
          employee_id: string;
          has_correction: boolean;
          id: string;
          is_unscheduled: boolean;
          late_beyond_tolerance_seconds: number | null;
          late_deviation_seconds: number | null;
          net_work_seconds: number | null;
          organization_id: string;
          plan_snapshot: Json | null;
          planned_end_at: string | null;
          planned_start_at: string | null;
          potential_missing_checkout: boolean;
          shift_assignment_id: string | null;
          shift_branch_mismatch: boolean;
          state: Database["public"]["Enums"]["attendance_state"];
          total_break_seconds: number;
          updated_at: string;
        };
        Insert: {
          adjustment_version?: number;
          branch_id: string;
          break_duration_exceeded?: boolean;
          calculation_rule_version?: number;
          check_in_at: string;
          check_out_at?: string | null;
          checkout_branch_mismatch?: boolean;
          created_at?: string;
          current_break_started_at?: string | null;
          early_departure_beyond_tolerance_seconds?: number | null;
          early_departure_deviation_seconds?: number | null;
          employee_id: string;
          has_correction?: boolean;
          id?: string;
          is_unscheduled: boolean;
          late_beyond_tolerance_seconds?: number | null;
          late_deviation_seconds?: number | null;
          net_work_seconds?: number | null;
          organization_id: string;
          plan_snapshot?: Json | null;
          planned_end_at?: string | null;
          planned_start_at?: string | null;
          potential_missing_checkout?: boolean;
          shift_assignment_id?: string | null;
          shift_branch_mismatch?: boolean;
          state: Database["public"]["Enums"]["attendance_state"];
          total_break_seconds?: number;
          updated_at?: string;
        };
        Update: {
          adjustment_version?: number;
          branch_id?: string;
          break_duration_exceeded?: boolean;
          calculation_rule_version?: number;
          check_in_at?: string;
          check_out_at?: string | null;
          checkout_branch_mismatch?: boolean;
          created_at?: string;
          current_break_started_at?: string | null;
          early_departure_beyond_tolerance_seconds?: number | null;
          early_departure_deviation_seconds?: number | null;
          employee_id?: string;
          has_correction?: boolean;
          id?: string;
          is_unscheduled?: boolean;
          late_beyond_tolerance_seconds?: number | null;
          late_deviation_seconds?: number | null;
          net_work_seconds?: number | null;
          organization_id?: string;
          plan_snapshot?: Json | null;
          planned_end_at?: string | null;
          planned_start_at?: string | null;
          potential_missing_checkout?: boolean;
          shift_assignment_id?: string | null;
          shift_branch_mismatch?: boolean;
          state?: Database["public"]["Enums"]["attendance_state"];
          total_break_seconds?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_sessions_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "attendance_sessions_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "attendance_sessions_shift_tenant_fkey";
            columns: ["shift_assignment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "shift_assignments";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_type: string;
          actor_user_id: string | null;
          after_state: Json | null;
          before_state: Json | null;
          created_at: string;
          id: string;
          organization_id: string;
          request_id: string;
          resource_id: string | null;
          resource_type: string;
        };
        Insert: {
          action: string;
          actor_type?: string;
          actor_user_id?: string | null;
          after_state?: Json | null;
          before_state?: Json | null;
          created_at?: string;
          id?: string;
          organization_id: string;
          request_id: string;
          resource_id?: string | null;
          resource_type: string;
        };
        Update: {
          action?: string;
          actor_type?: string;
          actor_user_id?: string | null;
          after_state?: Json | null;
          before_state?: Json | null;
          created_at?: string;
          id?: string;
          organization_id?: string;
          request_id?: string;
          resource_id?: string | null;
          resource_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          address: string | null;
          created_at: string;
          created_by: string;
          deactivated_at: string | null;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          organization_id: string;
          updated_at: string;
          working_hours: Json;
        };
        Insert: {
          address?: string | null;
          created_at?: string;
          created_by: string;
          deactivated_at?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          organization_id: string;
          updated_at?: string;
          working_hours?: Json;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          created_by?: string;
          deactivated_at?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          organization_id?: string;
          updated_at?: string;
          working_hours?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "branches_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      correction_requests: {
        Row: {
          attendance_session_id: string | null;
          created_at: string;
          employee_id: string;
          id: string;
          organization_id: string;
          reason: string;
          request_type: Database["public"]["Enums"]["correction_request_type"];
          requested_check_in_at: string | null;
          requested_check_out_at: string | null;
          review_comment: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          self_correction_reason: string | null;
          shift_assignment_id: string | null;
          status: Database["public"]["Enums"]["correction_request_status"];
          submitted_by: string;
          updated_at: string;
        };
        Insert: {
          attendance_session_id?: string | null;
          created_at?: string;
          employee_id: string;
          id?: string;
          organization_id: string;
          reason: string;
          request_type: Database["public"]["Enums"]["correction_request_type"];
          requested_check_in_at?: string | null;
          requested_check_out_at?: string | null;
          review_comment?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          self_correction_reason?: string | null;
          shift_assignment_id?: string | null;
          status?: Database["public"]["Enums"]["correction_request_status"];
          submitted_by: string;
          updated_at?: string;
        };
        Update: {
          attendance_session_id?: string | null;
          created_at?: string;
          employee_id?: string;
          id?: string;
          organization_id?: string;
          reason?: string;
          request_type?: Database["public"]["Enums"]["correction_request_type"];
          requested_check_in_at?: string | null;
          requested_check_out_at?: string | null;
          review_comment?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          self_correction_reason?: string | null;
          shift_assignment_id?: string | null;
          status?: Database["public"]["Enums"]["correction_request_status"];
          submitted_by?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "correction_requests_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "correction_requests_session_tenant_fkey";
            columns: ["attendance_session_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "attendance_sessions";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "correction_requests_shift_tenant_fkey";
            columns: ["shift_assignment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "shift_assignments";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      document_types: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          name: string;
          organization_id: string;
          reminder_days: number[];
          requires_expiry: boolean;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          name: string;
          organization_id: string;
          reminder_days?: number[];
          requires_expiry?: boolean;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          name?: string;
          organization_id?: string;
          reminder_days?: number[];
          requires_expiry?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "document_types_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      employee_documents: {
        Row: {
          created_at: string;
          display_name: string;
          document_type_id: string;
          employee_id: string;
          expires_on: string | null;
          id: string;
          issued_on: string | null;
          mime_type: string;
          organization_id: string;
          size_bytes: number;
          status: Database["public"]["Enums"]["employee_document_status"];
          storage_path: string;
          superseded_at: string | null;
          uploaded_by: string;
          version: number;
        };
        Insert: {
          created_at?: string;
          display_name: string;
          document_type_id: string;
          employee_id: string;
          expires_on?: string | null;
          id?: string;
          issued_on?: string | null;
          mime_type: string;
          organization_id: string;
          size_bytes: number;
          status?: Database["public"]["Enums"]["employee_document_status"];
          storage_path: string;
          superseded_at?: string | null;
          uploaded_by: string;
          version: number;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          document_type_id?: string;
          employee_id?: string;
          expires_on?: string | null;
          id?: string;
          issued_on?: string | null;
          mime_type?: string;
          organization_id?: string;
          size_bytes?: number;
          status?: Database["public"]["Enums"]["employee_document_status"];
          storage_path?: string;
          superseded_at?: string | null;
          uploaded_by?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "employee_documents_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "employee_documents_type_tenant_fkey";
            columns: ["document_type_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "document_types";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      employee_activation_tokens: {
        Row: {
          claim_hash: string | null;
          claimed_at: string | null;
          created_at: string;
          created_by: string;
          employee_id: string;
          expires_at: string;
          id: string;
          organization_id: string;
          revoked_at: string | null;
          token_hash: string;
          used_at: string | null;
          user_id: string;
        };
        Insert: {
          claim_hash?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          created_by: string;
          employee_id: string;
          expires_at: string;
          id?: string;
          organization_id: string;
          revoked_at?: string | null;
          token_hash: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          claim_hash?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          created_by?: string;
          employee_id?: string;
          expires_at?: string;
          id?: string;
          organization_id?: string;
          revoked_at?: string | null;
          token_hash?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employee_activation_tokens_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "employee_activation_tokens_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      employee_branch_assignments: {
        Row: {
          assignment_type: Database["public"]["Enums"]["branch_assignment_type"];
          branch_id: string;
          created_at: string;
          created_by: string;
          employee_id: string;
          end_date: string | null;
          ended_by: string | null;
          id: string;
          organization_id: string;
          start_date: string;
          updated_at: string;
        };
        Insert: {
          assignment_type: Database["public"]["Enums"]["branch_assignment_type"];
          branch_id: string;
          created_at?: string;
          created_by: string;
          employee_id: string;
          end_date?: string | null;
          ended_by?: string | null;
          id?: string;
          organization_id: string;
          start_date: string;
          updated_at?: string;
        };
        Update: {
          assignment_type?: Database["public"]["Enums"]["branch_assignment_type"];
          branch_id?: string;
          created_at?: string;
          created_by?: string;
          employee_id?: string;
          end_date?: string | null;
          ended_by?: string | null;
          id?: string;
          organization_id?: string;
          start_date?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employee_branch_assignments_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "employee_branch_assignments_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      employee_import_batches: {
        Row: {
          content_hash: string;
          created_at: string;
          created_by: string;
          id: string;
          imported_assignments: number;
          imported_employees: number;
          organization_id: string;
          total_rows: number;
        };
        Insert: {
          content_hash: string;
          created_at?: string;
          created_by: string;
          id?: string;
          imported_assignments: number;
          imported_employees: number;
          organization_id: string;
          total_rows: number;
        };
        Update: {
          content_hash?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          imported_assignments?: number;
          imported_employees?: number;
          organization_id?: string;
          total_rows?: number;
        };
        Relationships: [
          {
            foreignKeyName: "employee_import_batches_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      employee_import_rows: {
        Row: {
          assignment_id: string;
          assignment_start_date: string;
          assignment_type: Database["public"]["Enums"]["branch_assignment_type"];
          batch_id: string;
          branch_id: string;
          created_at: string;
          employee_id: string;
          employee_number: string;
          id: string;
          organization_id: string;
          row_number: number;
        };
        Insert: {
          assignment_id: string;
          assignment_start_date: string;
          assignment_type: Database["public"]["Enums"]["branch_assignment_type"];
          batch_id: string;
          branch_id: string;
          created_at?: string;
          employee_id: string;
          employee_number: string;
          id?: string;
          organization_id: string;
          row_number: number;
        };
        Update: {
          assignment_id?: string;
          assignment_start_date?: string;
          assignment_type?: Database["public"]["Enums"]["branch_assignment_type"];
          batch_id?: string;
          branch_id?: string;
          created_at?: string;
          employee_id?: string;
          employee_number?: string;
          id?: string;
          organization_id?: string;
          row_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "employee_import_rows_assignment_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "employee_branch_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "employee_import_rows_batch_fkey";
            columns: ["batch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employee_import_batches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "employee_import_rows_branch_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "employee_import_rows_employee_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      employee_private_details: {
        Row: {
          created_at: string;
          email: string;
          employee_id: string;
          organization_id: string;
          phone: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          employee_id: string;
          organization_id: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          employee_id?: string;
          organization_id?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employee_private_details_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      employees: {
        Row: {
          created_at: string;
          created_by: string;
          deactivated_at: string | null;
          employee_number: string;
          employment_start_date: string;
          full_name: string;
          id: string;
          job_title: string | null;
          membership_id: string | null;
          organization_id: string;
          status: Database["public"]["Enums"]["employee_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          deactivated_at?: string | null;
          employee_number: string;
          employment_start_date: string;
          full_name: string;
          id?: string;
          job_title?: string | null;
          membership_id?: string | null;
          organization_id: string;
          status?: Database["public"]["Enums"]["employee_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          deactivated_at?: string | null;
          employee_number?: string;
          employment_start_date?: string;
          full_name?: string;
          id?: string;
          job_title?: string | null;
          membership_id?: string | null;
          organization_id?: string;
          status?: Database["public"]["Enums"]["employee_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employees_membership_tenant_fkey";
            columns: ["membership_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "organization_memberships";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "employees_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      leave_balance_transactions: {
        Row: {
          amount_days: number;
          created_at: string;
          created_by: string;
          employee_id: string;
          id: string;
          leave_request_id: string | null;
          leave_type: Database["public"]["Enums"]["leave_type"];
          organization_id: string;
          reason: string;
          transaction_type: Database["public"]["Enums"]["leave_balance_transaction_type"];
        };
        Insert: {
          amount_days: number;
          created_at?: string;
          created_by: string;
          employee_id: string;
          id?: string;
          leave_request_id?: string | null;
          leave_type: Database["public"]["Enums"]["leave_type"];
          organization_id: string;
          reason: string;
          transaction_type: Database["public"]["Enums"]["leave_balance_transaction_type"];
        };
        Update: {
          amount_days?: number;
          created_at?: string;
          created_by?: string;
          employee_id?: string;
          id?: string;
          leave_request_id?: string | null;
          leave_type?: Database["public"]["Enums"]["leave_type"];
          organization_id?: string;
          reason?: string;
          transaction_type?: Database["public"]["Enums"]["leave_balance_transaction_type"];
        };
        Relationships: [
          {
            foreignKeyName: "leave_balance_transactions_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "leave_balance_transactions_request_tenant_fkey";
            columns: ["leave_request_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "leave_requests";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      leave_request_documents: {
        Row: {
          created_at: string;
          file_name: string;
          id: string;
          leave_request_id: string;
          mime_type: string;
          organization_id: string;
          size_bytes: number;
          storage_path: string;
          uploaded_by: string;
        };
        Insert: {
          created_at?: string;
          file_name: string;
          id?: string;
          leave_request_id: string;
          mime_type: string;
          organization_id: string;
          size_bytes: number;
          storage_path: string;
          uploaded_by: string;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          id?: string;
          leave_request_id?: string;
          mime_type?: string;
          organization_id?: string;
          size_bytes?: number;
          storage_path?: string;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leave_request_documents_request_tenant_fkey";
            columns: ["leave_request_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "leave_requests";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      leave_requests: {
        Row: {
          branch_id: string;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          created_at: string;
          duration_days: number | null;
          employee_id: string;
          end_date: string;
          id: string;
          leave_type: Database["public"]["Enums"]["leave_type"];
          organization_id: string;
          portion: Database["public"]["Enums"]["leave_portion"];
          reason: string;
          review_comment: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          self_review_reason: string | null;
          start_date: string;
          status: Database["public"]["Enums"]["leave_request_status"];
          submitted_by: string;
          updated_at: string;
        };
        Insert: {
          branch_id: string;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          created_at?: string;
          duration_days?: number | null;
          employee_id: string;
          end_date: string;
          id?: string;
          leave_type: Database["public"]["Enums"]["leave_type"];
          organization_id: string;
          portion?: Database["public"]["Enums"]["leave_portion"];
          reason: string;
          review_comment?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          self_review_reason?: string | null;
          start_date: string;
          status?: Database["public"]["Enums"]["leave_request_status"];
          submitted_by: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          created_at?: string;
          duration_days?: number | null;
          employee_id?: string;
          end_date?: string;
          id?: string;
          leave_type?: Database["public"]["Enums"]["leave_type"];
          organization_id?: string;
          portion?: Database["public"]["Enums"]["leave_portion"];
          reason?: string;
          review_comment?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          self_review_reason?: string | null;
          start_date?: string;
          status?: Database["public"]["Enums"]["leave_request_status"];
          submitted_by?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leave_requests_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "leave_requests_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      manager_branch_assignments: {
        Row: {
          branch_id: string;
          created_at: string;
          created_by: string;
          end_date: string | null;
          ended_by: string | null;
          id: string;
          manager_membership_id: string;
          organization_id: string;
          start_date: string;
          updated_at: string;
        };
        Insert: {
          branch_id: string;
          created_at?: string;
          created_by: string;
          end_date?: string | null;
          ended_by?: string | null;
          id?: string;
          manager_membership_id: string;
          organization_id: string;
          start_date: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          created_by?: string;
          end_date?: string | null;
          ended_by?: string | null;
          id?: string;
          manager_membership_id?: string;
          organization_id?: string;
          start_date?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "manager_branch_assignments_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "manager_branch_assignments_membership_tenant_fkey";
            columns: ["manager_membership_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "organization_memberships";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      notification_push_deliveries: {
        Row: {
          attempt_count: number;
          claim_expires_at: string | null;
          claim_token: string | null;
          created_at: string;
          id: string;
          last_error: string | null;
          next_attempt_at: string;
          notification_id: string;
          organization_id: string;
          provider_ticket: string | null;
          push_device_id: string;
          status: Database["public"]["Enums"]["push_delivery_status"];
          updated_at: string;
        };
        Insert: {
          attempt_count?: number;
          claim_expires_at?: string | null;
          claim_token?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          next_attempt_at?: string;
          notification_id: string;
          organization_id: string;
          provider_ticket?: string | null;
          push_device_id: string;
          status?: Database["public"]["Enums"]["push_delivery_status"];
          updated_at?: string;
        };
        Update: {
          attempt_count?: number;
          claim_expires_at?: string | null;
          claim_token?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          next_attempt_at?: string;
          notification_id?: string;
          organization_id?: string;
          provider_ticket?: string | null;
          push_device_id?: string;
          status?: Database["public"]["Enums"]["push_delivery_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_push_deliveries_device_fkey";
            columns: ["push_device_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "push_devices";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "notification_push_deliveries_notification_fkey";
            columns: ["notification_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "notification_push_deliveries_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          deduplication_key: string;
          id: string;
          notification_type: Database["public"]["Enums"]["notification_type"];
          organization_id: string;
          payload: Json;
          read_at: string | null;
          recipient_user_id: string;
          title: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          deduplication_key: string;
          id?: string;
          notification_type: Database["public"]["Enums"]["notification_type"];
          organization_id: string;
          payload?: Json;
          read_at?: string | null;
          recipient_user_id: string;
          title: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          deduplication_key?: string;
          id?: string;
          notification_type?: Database["public"]["Enums"]["notification_type"];
          organization_id?: string;
          payload?: Json;
          read_at?: string | null;
          recipient_user_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_memberships: {
        Row: {
          activated_at: string | null;
          created_at: string;
          deactivated_at: string | null;
          id: string;
          organization_id: string;
          role: Database["public"]["Enums"]["membership_role"];
          status: Database["public"]["Enums"]["membership_status"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          activated_at?: string | null;
          created_at?: string;
          deactivated_at?: string | null;
          id?: string;
          organization_id: string;
          role: Database["public"]["Enums"]["membership_role"];
          status?: Database["public"]["Enums"]["membership_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          activated_at?: string | null;
          created_at?: string;
          deactivated_at?: string | null;
          id?: string;
          organization_id?: string;
          role?: Database["public"]["Enums"]["membership_role"];
          status?: Database["public"]["Enums"]["membership_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_memberships_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          name: string;
          settings: Json;
          timezone: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          settings?: Json;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          settings?: Json;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_devices: {
        Row: {
          created_at: string;
          device_label: string | null;
          expo_push_token: string;
          id: string;
          last_seen_at: string;
          organization_id: string;
          platform: Database["public"]["Enums"]["push_device_platform"];
          revoked_at: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          device_label?: string | null;
          expo_push_token: string;
          id?: string;
          last_seen_at?: string;
          organization_id: string;
          platform: Database["public"]["Enums"]["push_device_platform"];
          revoked_at?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          device_label?: string | null;
          expo_push_token?: string;
          id?: string;
          last_seen_at?: string;
          organization_id?: string;
          platform?: Database["public"]["Enums"]["push_device_platform"];
          revoked_at?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_devices_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      qr_display_devices: {
        Row: {
          created_at: string;
          credential_hash: string;
          entry_point_id: string;
          id: string;
          last_seen_at: string | null;
          name: string;
          organization_id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          credential_hash: string;
          entry_point_id: string;
          id?: string;
          last_seen_at?: string | null;
          name: string;
          organization_id: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          credential_hash?: string;
          entry_point_id?: string;
          id?: string;
          last_seen_at?: string | null;
          name?: string;
          organization_id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "qr_display_devices_entry_tenant_fkey";
            columns: ["entry_point_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "qr_entry_points";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      qr_entry_points: {
        Row: {
          branch_id: string;
          created_at: string;
          created_by: string;
          deactivated_at: string | null;
          id: string;
          is_active: boolean;
          name: string;
          organization_id: string;
          security_version: number;
          updated_at: string;
        };
        Insert: {
          branch_id: string;
          created_at?: string;
          created_by: string;
          deactivated_at?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          organization_id: string;
          security_version?: number;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          created_by?: string;
          deactivated_at?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          organization_id?: string;
          security_version?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "qr_entry_points_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      qr_pairing_links: {
        Row: {
          created_at: string;
          created_by: string;
          entry_point_id: string;
          expires_at: string;
          id: string;
          organization_id: string;
          token_hash: string;
          used_at: string | null;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          entry_point_id: string;
          expires_at: string;
          id?: string;
          organization_id: string;
          token_hash: string;
          used_at?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          entry_point_id?: string;
          expires_at?: string;
          id?: string;
          organization_id?: string;
          token_hash?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "qr_pairing_links_entry_tenant_fkey";
            columns: ["entry_point_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "qr_entry_points";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      shift_assignments: {
        Row: {
          absence_excuse_reason: string | null;
          absence_excused_at: string | null;
          absence_excused_by: string | null;
          branch_id: string;
          cancelled_at: string | null;
          cancelled_by: string | null;
          created_at: string;
          created_by: string;
          employee_id: string;
          id: string;
          organization_id: string;
          plan_snapshot: Json;
          planned_end_at: string;
          planned_local_date: string;
          planned_start_at: string;
          shift_template_id: string | null;
          status: Database["public"]["Enums"]["shift_assignment_status"];
          updated_at: string;
        };
        Insert: {
          absence_excuse_reason?: string | null;
          absence_excused_at?: string | null;
          absence_excused_by?: string | null;
          branch_id: string;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          created_at?: string;
          created_by: string;
          employee_id: string;
          id?: string;
          organization_id: string;
          plan_snapshot: Json;
          planned_end_at: string;
          planned_local_date: string;
          planned_start_at: string;
          shift_template_id?: string | null;
          status?: Database["public"]["Enums"]["shift_assignment_status"];
          updated_at?: string;
        };
        Update: {
          absence_excuse_reason?: string | null;
          absence_excused_at?: string | null;
          absence_excused_by?: string | null;
          branch_id?: string;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          created_at?: string;
          created_by?: string;
          employee_id?: string;
          id?: string;
          organization_id?: string;
          plan_snapshot?: Json;
          planned_end_at?: string;
          planned_local_date?: string;
          planned_start_at?: string;
          shift_template_id?: string | null;
          status?: Database["public"]["Enums"]["shift_assignment_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shift_assignments_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "shift_assignments_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "shift_assignments_template_tenant_fkey";
            columns: ["shift_template_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "shift_templates";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      shift_attendance_alerts: {
        Row: {
          branch_id: string;
          created_at: string;
          detected_at: string;
          employee_id: string;
          id: string;
          organization_id: string;
          resolution_reason: string | null;
          resolved_at: string | null;
          shift_assignment_id: string;
          status: Database["public"]["Enums"]["shift_attendance_alert_status"];
          updated_at: string;
        };
        Insert: {
          branch_id: string;
          created_at?: string;
          detected_at: string;
          employee_id: string;
          id?: string;
          organization_id: string;
          resolution_reason?: string | null;
          resolved_at?: string | null;
          shift_assignment_id: string;
          status?: Database["public"]["Enums"]["shift_attendance_alert_status"];
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          detected_at?: string;
          employee_id?: string;
          id?: string;
          organization_id?: string;
          resolution_reason?: string | null;
          resolved_at?: string | null;
          shift_assignment_id?: string;
          status?: Database["public"]["Enums"]["shift_attendance_alert_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shift_attendance_alerts_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "shift_attendance_alerts_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "shift_attendance_alerts_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shift_attendance_alerts_shift_tenant_fkey";
            columns: ["shift_assignment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "shift_assignments";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      shift_templates: {
        Row: {
          branch_id: string | null;
          created_at: string;
          created_by: string;
          deactivated_at: string | null;
          early_departure_tolerance_minutes: number;
          end_time: string;
          expected_break_minutes: number;
          id: string;
          is_active: boolean;
          is_overnight: boolean | null;
          late_tolerance_minutes: number;
          name: string;
          organization_id: string;
          start_time: string;
          updated_at: string;
        };
        Insert: {
          branch_id?: string | null;
          created_at?: string;
          created_by: string;
          deactivated_at?: string | null;
          early_departure_tolerance_minutes?: number;
          end_time: string;
          expected_break_minutes?: number;
          id?: string;
          is_active?: boolean;
          is_overnight?: boolean | null;
          late_tolerance_minutes?: number;
          name: string;
          organization_id: string;
          start_time: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string | null;
          created_at?: string;
          created_by?: string;
          deactivated_at?: string | null;
          early_departure_tolerance_minutes?: number;
          end_time?: string;
          expected_break_minutes?: number;
          id?: string;
          is_active?: boolean;
          is_overnight?: boolean | null;
          late_tolerance_minutes?: number;
          name?: string;
          organization_id?: string;
          start_time?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shift_templates_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "shift_templates_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      timesheet_periods: {
        Row: {
          branch_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string;
          current_version: number;
          id: string;
          organization_id: string;
          period_month: string;
          reopen_reason: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          status: Database["public"]["Enums"]["timesheet_period_status"];
          updated_at: string;
        };
        Insert: {
          branch_id: string;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by: string;
          current_version?: number;
          id?: string;
          organization_id: string;
          period_month: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          status?: Database["public"]["Enums"]["timesheet_period_status"];
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string;
          current_version?: number;
          id?: string;
          organization_id?: string;
          period_month?: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          status?: Database["public"]["Enums"]["timesheet_period_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "timesheet_periods_branch_tenant_fkey";
            columns: ["branch_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "timesheet_periods_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      timesheet_snapshots: {
        Row: {
          content_hash: string;
          created_at: string;
          created_by: string;
          employee_id: string;
          id: string;
          organization_id: string;
          period_id: string;
          summary: Json;
          version: number;
        };
        Insert: {
          content_hash: string;
          created_at?: string;
          created_by: string;
          employee_id: string;
          id?: string;
          organization_id: string;
          period_id: string;
          summary: Json;
          version: number;
        };
        Update: {
          content_hash?: string;
          created_at?: string;
          created_by?: string;
          employee_id?: string;
          id?: string;
          organization_id?: string;
          period_id?: string;
          summary?: Json;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "timesheet_snapshots_employee_tenant_fkey";
            columns: ["employee_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "timesheet_snapshots_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "timesheet_snapshots_period_tenant_fkey";
            columns: ["period_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "timesheet_periods";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      complete_initial_owner: {
        Args: {
          p_digest: string;
          p_organization_name: string;
          p_user_id: string;
        };
        Returns: string;
      };
      adjust_leave_balance: {
        Args: {
          p_amount_days: number;
          p_employee_id: string;
          p_leave_type: Database["public"]["Enums"]["leave_type"];
          p_reason: string;
        };
        Returns: string;
      };
      assign_employee_branch: {
        Args: {
          p_assignment_type: Database["public"]["Enums"]["branch_assignment_type"];
          p_branch_id: string;
          p_employee_id: string;
          p_end_date?: string;
          p_start_date: string;
        };
        Returns: string;
      };
      attendance_break_end: {
        Args: { p_idempotency_key: string };
        Returns: string;
      };
      attendance_break_start: {
        Args: { p_idempotency_key: string };
        Returns: string;
      };
      attendance_check_in: {
        Args: {
          p_confirm_unscheduled: boolean;
          p_entry_point_id: string;
          p_idempotency_key: string;
          p_security_version: number;
        };
        Returns: string;
      };
      attendance_check_out: {
        Args: {
          p_entry_point_id: string;
          p_idempotency_key: string;
          p_security_version: number;
        };
        Returns: string;
      };
      authenticate_qr_display: {
        Args: { p_credential_hash: string; p_device_id: string };
        Returns: {
          branch_id: string;
          branch_name: string;
          entry_point_id: string;
          entry_point_name: string;
          security_version: number;
        }[];
      };
      cancel_leave_request: {
        Args: { p_reason: string; p_request_id: string };
        Returns: undefined;
      };
      cancel_shift_assignment: {
        Args: { p_shift_id: string };
        Returns: undefined;
      };
      check_api_rate_limit: {
        Args: { p_key_hash: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      claim_push_deliveries: {
        Args: { p_limit?: number };
        Returns: Json;
      };
      close_timesheet_period: {
        Args: { p_branch_id: string; p_period_month: string };
        Returns: string;
      };
      commit_employee_import: {
        Args: { p_content_hash: string; p_rows: Json };
        Returns: string;
      };
      create_document_type: {
        Args: {
          p_actor_user_id: string;
          p_name: string;
          p_reminder_days: number[];
          p_requires_expiry: boolean;
        };
        Returns: string;
      };
      create_employee_document: {
        Args: {
          p_actor_user_id: string;
          p_display_name: string;
          p_document_id: string;
          p_document_type_id: string;
          p_employee_id: string;
          p_expires_on: string | null;
          p_issued_on: string | null;
          p_mime_type: string;
          p_size_bytes: number;
          p_storage_path: string;
        };
        Returns: string;
      };
      detect_expiring_documents: {
        Args: { p_today: string };
        Returns: Json;
      };
      preview_employee_import: { Args: { p_rows: Json }; Returns: Json };
      publish_announcement: {
        Args: {
          p_body: string;
          p_branch_ids: string[];
          p_expires_at: string | null;
          p_target_type: Database["public"]["Enums"]["announcement_target_type"];
          p_title: string;
        };
        Returns: string;
      };
      configure_qr_entry_point: {
        Args: {
          p_entry_point_id: string;
          p_is_active: boolean;
          p_rotate_security?: boolean;
        };
        Returns: undefined;
      };
      consume_qr_pairing_link: {
        Args: {
          p_credential_hash: string;
          p_device_name: string;
          p_link_id: string;
          p_token_hash: string;
        };
        Returns: {
          device_id: string;
          entry_point_id: string;
          entry_point_name: string;
        }[];
      };
      create_employee: {
        Args: {
          p_branch_id: string;
          p_email: string;
          p_employee_number: string;
          p_employment_start_date: string;
          p_full_name: string;
          p_job_title: string;
          p_phone: string;
        };
        Returns: string;
      };
      create_owner_organization: { Args: { p_name: string }; Returns: string };
      issue_installation_token: {
        Args: { p_digest: string; p_expires_at: string; p_purpose: string };
        Returns: string;
      };
      create_qr_entry_point: {
        Args: { p_branch_id: string; p_name: string };
        Returns: string;
      };
      create_qr_pairing_link: {
        Args: {
          p_entry_point_id: string;
          p_expires_at: string;
          p_token_hash: string;
        };
        Returns: string;
      };
      create_shift_assignment: {
        Args: {
          p_branch_id: string;
          p_create_support_assignment?: boolean;
          p_early_departure_tolerance_minutes?: number;
          p_employee_id: string;
          p_end_time?: string;
          p_expected_break_minutes?: number;
          p_late_tolerance_minutes?: number;
          p_planned_local_date: string;
          p_shift_template_id?: string;
          p_start_time?: string;
        };
        Returns: string;
      };
      create_shift_template: {
        Args: {
          p_branch_id: string;
          p_early_departure_tolerance_minutes: number;
          p_end_time: string;
          p_expected_break_minutes: number;
          p_late_tolerance_minutes: number;
          p_name: string;
          p_start_time: string;
        };
        Returns: string;
      };
      detect_potential_missing_checkouts: { Args: never; Returns: number };
      end_employee_branch_assignment: {
        Args: { p_assignment_id: string; p_end_date: string };
        Returns: undefined;
      };
      issue_employee_activation: {
        Args: {
          p_employee_id: string;
          p_expires_at: string;
          p_token_hash: string;
        };
        Returns: string;
      };
      preview_timesheet_closure: {
        Args: { p_branch_id: string; p_period_month: string };
        Returns: Json;
      };
      link_employee_invitation: {
        Args: {
          p_employee_id: string;
          p_role?: Database["public"]["Enums"]["membership_role"];
          p_user_id: string;
        };
        Returns: string;
      };
      mark_notification_read: {
        Args: { p_notification_id: string };
        Returns: undefined;
      };
      mark_announcement_read: {
        Args: { p_announcement_id: string };
        Returns: string;
      };
      list_managed_announcements: {
        Args: { p_announcement_id?: string | null };
        Returns: {
          body: string;
          branch_ids: string[];
          expires_at: string | null;
          id: string;
          published_at: string;
          read_count: number;
          recipient_count: number;
          target_type: Database["public"]["Enums"]["announcement_target_type"];
          title: string;
          withdrawal_reason: string | null;
          withdrawn_at: string | null;
        }[];
      };
      record_push_delivery_result: {
        Args: {
          p_claim_token: string;
          p_delivery_id: string;
          p_error_code: string | null;
          p_invalid_token: boolean;
          p_provider_ticket: string | null;
          p_status: string;
        };
        Returns: undefined;
      };
      replace_employee_document: {
        Args: {
          p_actor_user_id: string;
          p_current_document_id: string;
          p_display_name: string;
          p_expires_on: string | null;
          p_issued_on: string | null;
          p_mime_type: string;
          p_new_document_id: string;
          p_size_bytes: number;
          p_storage_path: string;
        };
        Returns: string;
      };
      register_leave_document: {
        Args: {
          p_file_name: string;
          p_leave_request_id: string;
          p_mime_type: string;
          p_size_bytes: number;
          p_storage_path: string;
        };
        Returns: string;
      };
      register_push_device: {
        Args: {
          p_device_label: string | null;
          p_expo_push_token: string;
          p_platform: string;
        };
        Returns: string;
      };
      reopen_timesheet_period: {
        Args: { p_period_id: string; p_reason: string };
        Returns: undefined;
      };
      resolve_attendance_qr_context: {
        Args: { p_entry_point_id: string };
        Returns: {
          branch_id: string;
          employee_id: string;
          organization_id: string;
          security_version: number;
        }[];
      };
      review_correction_request: {
        Args: {
          p_decision: Database["public"]["Enums"]["correction_request_status"];
          p_request_id: string;
          p_review_comment: string;
          p_self_correction_reason: string;
        };
        Returns: undefined;
      };
      review_leave_request: {
        Args: {
          p_decision: Database["public"]["Enums"]["leave_request_status"];
          p_request_id: string;
          p_review_comment: string;
          p_self_review_reason: string;
        };
        Returns: undefined;
      };
      run_shift_monitor: {
        Args: { p_now?: string };
        Returns: Json;
      };
      revoke_push_device: {
        Args: { p_device_id: string };
        Returns: undefined;
      };
      revoke_qr_display: { Args: { p_device_id: string }; Returns: undefined };
      set_employee_active: {
        Args: { p_employee_id: string; p_is_active: boolean };
        Returns: undefined;
      };
      set_shift_template_active: {
        Args: { p_is_active: boolean; p_template_id: string };
        Returns: undefined;
      };
      submit_correction_request: {
        Args: {
          p_attendance_session_id: string;
          p_reason: string;
          p_request_type: Database["public"]["Enums"]["correction_request_type"];
          p_requested_check_in_at: string;
          p_requested_check_out_at: string;
          p_shift_assignment_id: string;
        };
        Returns: string;
      };
      submit_leave_request: {
        Args: {
          p_end_date: string;
          p_leave_type: Database["public"]["Enums"]["leave_type"];
          p_portion: Database["public"]["Enums"]["leave_portion"];
          p_reason: string;
          p_start_date: string;
        };
        Returns: string;
      };
      transfer_employee_primary_branch: {
        Args: {
          p_branch_id: string;
          p_employee_id: string;
          p_start_date: string;
        };
        Returns: string;
      };
      update_employee_profile: {
        Args: {
          p_email: string;
          p_employee_id: string;
          p_employee_number: string;
          p_full_name: string;
          p_job_title: string;
          p_phone: string;
        };
        Returns: undefined;
      };
      withdraw_announcement: {
        Args: { p_announcement_id: string; p_reason: string };
        Returns: undefined;
      };
      validate_installation_token: {
        Args: { p_digest: string };
        Returns: string;
      };
    };
    Enums: {
      announcement_target_type: "ORGANIZATION" | "BRANCHES";
      attendance_event_type:
        | "CHECK_IN"
        | "BREAK_START"
        | "BREAK_END"
        | "CHECK_OUT"
        | "MISSING_CHECKOUT";
      attendance_state:
        "WORKING" | "ON_BREAK" | "CHECKED_OUT" | "MISSING_CHECKOUT";
      branch_assignment_type: "PRIMARY" | "SUPPORT";
      correction_request_status: "PENDING" | "APPROVED" | "REJECTED";
      correction_request_type:
        "TIME_CORRECTION" | "MISSING_CHECKOUT" | "ABSENCE_EXCUSE";
      employee_status: "ACTIVE" | "INACTIVE";
      employee_document_status: "CURRENT" | "SUPERSEDED";
      leave_balance_transaction_type:
        "MANUAL_ADJUSTMENT" | "LEAVE_APPROVED" | "LEAVE_RESTORED";
      leave_portion: "FULL_DAY" | "FIRST_HALF" | "SECOND_HALF";
      leave_request_status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
      leave_type: "ANNUAL" | "SICK" | "UNPAID" | "EXCUSE" | "OTHER";
      membership_role: "OWNER" | "MANAGER" | "EMPLOYEE";
      membership_status: "INVITED" | "ACTIVE" | "INACTIVE";
      notification_type:
        | "CORRECTION_SUBMITTED"
        | "CORRECTION_APPROVED"
        | "CORRECTION_REJECTED"
        | "MISSING_CHECKOUT"
        | "SHIFT_ASSIGNED"
        | "ACCOUNT"
        | "LEAVE_SUBMITTED"
        | "LEAVE_APPROVED"
        | "LEAVE_REJECTED"
        | "LEAVE_CANCELLED"
        | "SHIFT_REMINDER"
        | "NO_SHOW"
        | "ANNOUNCEMENT"
        | "DOCUMENT_EXPIRING";
      push_delivery_status:
        "PENDING" | "PROCESSING" | "DELIVERED" | "RETRY" | "FAILED";
      push_device_platform: "IOS" | "ANDROID";
      shift_assignment_status: "SCHEDULED" | "CANCELLED";
      shift_attendance_alert_status:
        "NO_SHOW_PENDING" | "ARRIVED_LATE" | "RESOLVED";
      timesheet_period_status: "OPEN" | "CLOSED";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      announcement_target_type: ["ORGANIZATION", "BRANCHES"],
      attendance_event_type: [
        "CHECK_IN",
        "BREAK_START",
        "BREAK_END",
        "CHECK_OUT",
        "MISSING_CHECKOUT",
      ],
      attendance_state: [
        "WORKING",
        "ON_BREAK",
        "CHECKED_OUT",
        "MISSING_CHECKOUT",
      ],
      branch_assignment_type: ["PRIMARY", "SUPPORT"],
      correction_request_status: ["PENDING", "APPROVED", "REJECTED"],
      correction_request_type: [
        "TIME_CORRECTION",
        "MISSING_CHECKOUT",
        "ABSENCE_EXCUSE",
      ],
      employee_status: ["ACTIVE", "INACTIVE"],
      leave_balance_transaction_type: [
        "MANUAL_ADJUSTMENT",
        "LEAVE_APPROVED",
        "LEAVE_RESTORED",
      ],
      leave_portion: ["FULL_DAY", "FIRST_HALF", "SECOND_HALF"],
      leave_request_status: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      leave_type: ["ANNUAL", "SICK", "UNPAID", "EXCUSE", "OTHER"],
      membership_role: ["OWNER", "MANAGER", "EMPLOYEE"],
      membership_status: ["INVITED", "ACTIVE", "INACTIVE"],
      notification_type: [
        "CORRECTION_SUBMITTED",
        "CORRECTION_APPROVED",
        "CORRECTION_REJECTED",
        "MISSING_CHECKOUT",
        "SHIFT_ASSIGNED",
        "ACCOUNT",
        "LEAVE_SUBMITTED",
        "LEAVE_APPROVED",
        "LEAVE_REJECTED",
        "LEAVE_CANCELLED",
        "SHIFT_REMINDER",
        "NO_SHOW",
        "ANNOUNCEMENT",
        "DOCUMENT_EXPIRING",
      ],
      push_delivery_status: [
        "PENDING",
        "PROCESSING",
        "DELIVERED",
        "RETRY",
        "FAILED",
      ],
      push_device_platform: ["IOS", "ANDROID"],
      shift_assignment_status: ["SCHEDULED", "CANCELLED"],
      shift_attendance_alert_status: [
        "NO_SHOW_PENDING",
        "ARRIVED_LATE",
        "RESOLVED",
      ],
    },
  },
} as const;
