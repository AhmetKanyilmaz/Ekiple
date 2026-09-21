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
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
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
      end_employee_branch_assignment: {
        Args: { p_assignment_id: string; p_end_date: string };
        Returns: undefined;
      };
      link_employee_invitation: {
        Args: {
          p_employee_id: string;
          p_role?: Database["public"]["Enums"]["membership_role"];
          p_user_id: string;
        };
        Returns: string;
      };
      set_employee_active: {
        Args: { p_employee_id: string; p_is_active: boolean };
        Returns: undefined;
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
    };
    Enums: {
      branch_assignment_type: "PRIMARY" | "SUPPORT";
      employee_status: "ACTIVE" | "INACTIVE";
      membership_role: "OWNER" | "MANAGER" | "EMPLOYEE";
      membership_status: "INVITED" | "ACTIVE" | "INACTIVE";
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
      branch_assignment_type: ["PRIMARY", "SUPPORT"],
      employee_status: ["ACTIVE", "INACTIVE"],
      membership_role: ["OWNER", "MANAGER", "EMPLOYEE"],
      membership_status: ["INVITED", "ACTIVE", "INACTIVE"],
    },
  },
} as const;
