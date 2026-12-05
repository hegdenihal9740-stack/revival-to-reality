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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_profiles: {
        Row: {
          bio: string
          location: string
          photo_media_id: string | null
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          bio?: string
          location?: string
          photo_media_id?: string | null
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          bio?: string
          location?: string
          photo_media_id?: string | null
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details_json: NonNullable<Json>
          id: string
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details_json?: NonNullable<Json>
          id?: string
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details_json?: NonNullable<Json>
          id?: string
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      community_profiles: {
        Row: {
          photo_media_id: string | null
          profile_json: NonNullable<Json>
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          photo_media_id?: string | null
          profile_json: NonNullable<Json>
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          photo_media_id?: string | null
          profile_json?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      event_listings: {
        Row: {
          created_at: string
          id: string
          image_media_ids_json: NonNullable<Json>
          owner_user_id: string
          paid: boolean
          published_snapshot_json: Json | null
          review_note: string
          status: string
          updated_at: string
          values_json: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_media_ids_json?: NonNullable<Json>
          owner_user_id: string
          paid?: boolean
          published_snapshot_json?: Json | null
          review_note?: string
          status?: string
          updated_at?: string
          values_json?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          image_media_ids_json?: NonNullable<Json>
          owner_user_id?: string
          paid?: boolean
          published_snapshot_json?: Json | null
          review_note?: string
          status?: string
          updated_at?: string
          values_json?: NonNullable<Json>
        }
        Relationships: []
      }
      legacy_users: {
        Row: {
          auth_user_id: string | null
          claimed_at: string | null
          created_at: string
          email: string
          legacy_id: string
          name: string
          roles: Database["public"]["Enums"]["app_role"][]
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          claimed_at?: string | null
          created_at?: string
          email: string
          legacy_id: string
          name?: string
          roles?: Database["public"]["Enums"]["app_role"][]
        }
        Update: {
          auth_user_id?: string | null
          claimed_at?: string | null
          created_at?: string
          email?: string
          legacy_id?: string
          name?: string
          roles?: Database["public"]["Enums"]["app_role"][]
        }
        Relationships: []
      }
      media_files: {
        Row: {
          created_at: string
          id: string
          is_public: boolean
          mime_type: string
          original_name: string
          owner_user_id: string | null
          purpose: string
          size_bytes: number
          storage_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_public?: boolean
          mime_type: string
          original_name: string
          owner_user_id?: string | null
          purpose: string
          size_bytes: number
          storage_name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_public?: boolean
          mime_type?: string
          original_name?: string
          owner_user_id?: string | null
          purpose?: string
          size_bytes?: number
          storage_name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          id: string
          name?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      sac_bookings: {
        Row: {
          booking_code: string
          created_at: string
          event_slug: string
          id: string
          quantity: number
          status: string
          ticket_type: string
          total_price: number
          unit_price: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_code: string
          created_at?: string
          event_slug: string
          id?: string
          quantity: number
          status?: string
          ticket_type?: string
          total_price: number
          unit_price: number
          user_id: string
        }
        Update: {
          booking_code?: string
          created_at?: string
          event_slug?: string
          id?: string
          quantity?: number
          status?: string
          ticket_type?: string
          total_price?: number
          unit_price?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sac_bookings_event_slug_fkey"
            columns: ["event_slug"]
            isOneToOne: false
            referencedRelation: "sac_event_references"
            referencedColumns: ["event_slug"]
          },
        ]
      }
      sac_event_likes: {
        Row: {
          created_at: string
          event_slug: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_slug: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_slug?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sac_event_likes_event_slug_fkey"
            columns: ["event_slug"]
            isOneToOne: false
            referencedRelation: "sac_event_references"
            referencedColumns: ["event_slug"]
          },
        ]
      }
      sac_event_references: {
        Row: {
          created_at: string
          event_slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_slug: string
        }
        Update: {
          created_at?: string
          event_slug?: string
        }
        Relationships: []
      }
      sac_events: {
        Row: {
          category: string
          city: string
          created_at: string
          name: string
          owner_user_id: string | null
          payload_json: Json | null
          price: number
          slug: string
          state: string
          status: string
          venue: string
        }
        ComputedFields: never
        Insert: {
          category: string
          city: string
          created_at?: string
          name: string
          owner_user_id?: string | null
          payload_json?: Json | null
          price?: number
          slug: string
          state: string
          status?: string
          venue: string
        }
        Update: {
          category?: string
          city?: string
          created_at?: string
          name?: string
          owner_user_id?: string | null
          payload_json?: Json | null
          price?: number
          slug?: string
          state?: string
          status?: string
          venue?: string
        }
        Relationships: []
      }
      sac_follows: {
        Row: {
          created_at: string
          target_handle: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          target_handle: string
          user_id: string
        }
        Update: {
          created_at?: string
          target_handle?: string
          user_id?: string
        }
        Relationships: []
      }
      sac_saved_events: {
        Row: {
          created_at: string
          event_slug: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_slug: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_slug?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sac_saved_events_event_slug_fkey"
            columns: ["event_slug"]
            isOneToOne: false
            referencedRelation: "sac_event_references"
            referencedColumns: ["event_slug"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_legacy_account: {
        Args: { _auth_user_id: string; _email: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "member" | "organizer" | "admin" | "verified_organizer"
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
      app_role: ["member", "organizer", "admin", "verified_organizer"],
    },
  },
} as const
