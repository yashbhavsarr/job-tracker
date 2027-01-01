export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      application_status_history: {
        Row: {
          application_id: string
          changed_at: string
          event_no: number
          id: string
          new_status: Database["public"]["Enums"]["application_status"]
          previous_status:
            | Database["public"]["Enums"]["application_status"]
            | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          changed_at?: string
          event_no: number
          id?: string
          new_status: Database["public"]["Enums"]["application_status"]
          previous_status?:
            | Database["public"]["Enums"]["application_status"]
            | null
          user_id: string
        }
        Update: {
          application_id?: string
          changed_at?: string
          event_no?: number
          id?: string
          new_status?: Database["public"]["Enums"]["application_status"]
          previous_status?:
            | Database["public"]["Enums"]["application_status"]
            | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_status_history_user_id_application_id_fkey"
            columns: ["user_id", "application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      application_templates: {
        Row: {
          company: string
          created_at: string
          description: string
          id: string
          location: string
          name: string
          role: string
          salary_max_inr: number | null
          salary_min_inr: number | null
          source: string | null
          updated_at: string
          user_id: string
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          company: string
          created_at?: string
          description: string
          id?: string
          location: string
          name: string
          role: string
          salary_max_inr?: number | null
          salary_min_inr?: number | null
          source?: string | null
          updated_at?: string
          user_id?: string
          work_mode: string
        }
        Update: {
          company?: string
          created_at?: string
          description?: string
          id?: string
          location?: string
          name?: string
          role?: string
          salary_max_inr?: number | null
          salary_min_inr?: number | null
          source?: string | null
          updated_at?: string
          user_id?: string
          work_mode?: string
        }
        Relationships: []
      }
      applications: {
        Row: {
          applied_on: string | null
          company_id: string
          create_request_id: string | null
          created_at: string
          description: string | null
          id: string
          location: string | null
          notes: string | null
          posting_identity: string | null
          posting_url: string | null
          recruiter_id: string | null
          resume_id: string | null
          role: string
          salary_max_inr: number | null
          salary_max_usd: number | null
          salary_min_inr: number | null
          salary_min_usd: number | null
          saved_on: string | null
          source: string | null
          status: Database["public"]["Enums"]["application_status"]
          updated_at: string
          user_id: string
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          applied_on?: string | null
          company_id: string
          create_request_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          posting_identity?: string | null
          posting_url?: string | null
          recruiter_id?: string | null
          resume_id?: string | null
          role: string
          salary_max_inr?: number | null
          salary_max_usd?: number | null
          salary_min_inr?: number | null
          salary_min_usd?: number | null
          saved_on?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
          user_id?: string
          work_mode?: string
        }
        Update: {
          applied_on?: string | null
          company_id?: string
          create_request_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          posting_identity?: string | null
          posting_url?: string | null
          recruiter_id?: string | null
          resume_id?: string | null
          role?: string
          salary_max_inr?: number | null
          salary_max_usd?: number | null
          salary_min_inr?: number | null
          salary_min_usd?: number | null
          saved_on?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
          user_id?: string
          work_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_user_id_company_id_fkey"
            columns: ["user_id", "company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "applications_user_id_company_id_recruiter_id_fkey"
            columns: ["user_id", "company_id", "recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiters"
            referencedColumns: ["user_id", "company_id", "id"]
          },
          {
            foreignKeyName: "applications_user_id_resume_id_fkey"
            columns: ["user_id", "resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          id: string
          location: string | null
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location?: string | null
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          location?: string | null
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      interviews: {
        Row: {
          application_id: string
          completed_at: string | null
          created_at: string
          id: string
          location: string | null
          meeting_url: string | null
          notes: string | null
          outcome: string
          reminder_revision: number
          round_name: string
          scheduled_at: string | null
          scheduled_on: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          location?: string | null
          meeting_url?: string | null
          notes?: string | null
          outcome?: string
          reminder_revision?: number
          round_name: string
          scheduled_at?: string | null
          scheduled_on?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          application_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          location?: string | null
          meeting_url?: string | null
          notes?: string | null
          outcome?: string
          reminder_revision?: number
          round_name?: string
          scheduled_at?: string | null
          scheduled_on?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interviews_user_id_application_id_fkey"
            columns: ["user_id", "application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      recruiters: {
        Row: {
          company_id: string
          create_request_id: string | null
          created_at: string
          designation: string | null
          email: string | null
          id: string
          linkedin_url: string | null
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          create_request_id?: string | null
          created_at?: string
          designation?: string | null
          email?: string | null
          id?: string
          linkedin_url?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          company_id?: string
          create_request_id?: string | null
          created_at?: string
          designation?: string | null
          email?: string | null
          id?: string
          linkedin_url?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruiters_user_id_company_id_fkey"
            columns: ["user_id", "company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      reminder_state: {
        Row: {
          dismissed: boolean
          is_read: boolean
          occurrence_key: string
          snoozed_until: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed?: boolean
          is_read?: boolean
          occurrence_key: string
          snoozed_until?: string | null
          user_id?: string
        }
        Update: {
          dismissed?: boolean
          is_read?: boolean
          occurrence_key?: string
          snoozed_until?: string | null
          user_id?: string
        }
        Relationships: []
      }
      resumes: {
        Row: {
          created_at: string
          deleting: boolean
          id: string
          is_default: boolean
          name: string
          size_bytes: number | null
          storage_path: string
          updated_at: string
          uploaded_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleting?: boolean
          id?: string
          is_default?: boolean
          name: string
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
          uploaded_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          created_at?: string
          deleting?: boolean
          id?: string
          is_default?: boolean
          name?: string
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
          uploaded_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      tasks: {
        Row: {
          application_id: string | null
          category: string
          completed_at: string | null
          create_request_id: string | null
          created_at: string
          description: string | null
          due_at: string | null
          due_on: string
          id: string
          priority: string
          reminder_revision: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          category?: string
          completed_at?: string | null
          create_request_id?: string | null
          created_at?: string
          description?: string | null
          due_at?: string | null
          due_on: string
          id?: string
          priority?: string
          reminder_revision?: number
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          application_id?: string | null
          category?: string
          completed_at?: string | null
          create_request_id?: string | null
          created_at?: string
          description?: string | null
          due_at?: string | null
          due_on?: string
          id?: string
          priority?: string
          reminder_revision?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_user_id_application_id_fkey"
            columns: ["user_id", "application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      user_settings: {
        Row: {
          created_at: string
          follow_up_days: number
          id: string
          reminder_categories: string[]
          stale_days: number
          updated_at: string
          user_id: string
          weekly_goal: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follow_up_days?: number
          id?: string
          reminder_categories?: string[]
          stale_days?: number
          updated_at?: string
          user_id?: string
          weekly_goal?: number
        }
        Update: {
          created_at?: string
          follow_up_days?: number
          id?: string
          reminder_categories?: string[]
          stale_days?: number
          updated_at?: string
          user_id?: string
          weekly_goal?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_recruiter: {
        Args: {
          p_company: string
          p_designation?: string
          p_email?: string
          p_linkedin_url?: string
          p_name: string
          p_notes?: string
          p_phone?: string
          p_request_id: string
        }
        Returns: string
      }
      save_application: {
        Args: {
          p_company: string
          p_date: string
          p_description?: string
          p_follow_up?: string
          p_id?: string
          p_interview?: string
          p_location?: string
          p_notes?: string
          p_request_id?: string
          p_role: string
          p_salary_max?: number
          p_salary_min?: number
          p_status: Database["public"]["Enums"]["application_status"]
          p_url?: string
          p_version?: string
          p_work_mode: string
        }
        Returns: string
      }
      save_application_inr: {
        Args: {
          p_change_recruiter?: boolean
          p_change_resume?: boolean
          p_company: string
          p_date: string
          p_description?: string
          p_follow_up?: string
          p_id?: string
          p_interview?: string
          p_location?: string
          p_notes?: string
          p_recruiter_id?: string
          p_request_id?: string
          p_resume_id?: string
          p_role: string
          p_salary_max?: number
          p_salary_min?: number
          p_source?: string
          p_status: Database["public"]["Enums"]["application_status"]
          p_url?: string
          p_version?: string
          p_work_mode: string
        }
        Returns: string
      }
      save_application_with_recruiter: {
        Args: {
          p_company: string
          p_date: string
          p_description?: string
          p_follow_up?: string
          p_id?: string
          p_interview?: string
          p_location?: string
          p_notes?: string
          p_recruiter_id?: string
          p_request_id?: string
          p_role: string
          p_salary_max?: number
          p_salary_min?: number
          p_status: Database["public"]["Enums"]["application_status"]
          p_url?: string
          p_version?: string
          p_work_mode: string
        }
        Returns: string
      }
      save_application_with_resume: {
        Args: {
          p_change_recruiter?: boolean
          p_company: string
          p_date: string
          p_description?: string
          p_follow_up?: string
          p_id?: string
          p_interview?: string
          p_location?: string
          p_notes?: string
          p_recruiter_id?: string
          p_request_id?: string
          p_resume_id?: string
          p_role: string
          p_salary_max?: number
          p_salary_min?: number
          p_status: Database["public"]["Enums"]["application_status"]
          p_url?: string
          p_version?: string
          p_work_mode: string
        }
        Returns: string
      }
      save_application_with_source: {
        Args: {
          p_change_recruiter?: boolean
          p_change_resume?: boolean
          p_company: string
          p_date: string
          p_description?: string
          p_follow_up?: string
          p_id?: string
          p_interview?: string
          p_location?: string
          p_notes?: string
          p_recruiter_id?: string
          p_request_id?: string
          p_resume_id?: string
          p_role: string
          p_salary_max?: number
          p_salary_min?: number
          p_source?: string
          p_status: Database["public"]["Enums"]["application_status"]
          p_url?: string
          p_version?: string
          p_work_mode: string
        }
        Returns: string
      }
      set_default_resume: {
        Args: { p_enabled: boolean; p_id: string }
        Returns: undefined
      }
    }
    Enums: {
      application_status:
        | "saved"
        | "applied"
        | "screening"
        | "interview"
        | "offer"
        | "rejected"
        | "withdrawn"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      application_status: [
        "saved",
        "applied",
        "screening",
        "interview",
        "offer",
        "rejected",
        "withdrawn",
      ],
    },
  },
} as const
