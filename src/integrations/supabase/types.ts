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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      booking_reports: {
        Row: {
          admin_note: string
          booking_id: string
          created_at: string
          description: string
          id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          booking_id: string
          created_at?: string
          description?: string
          id?: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          admin_note?: string
          booking_id?: string
          created_at?: string
          description?: string
          id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_reports_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          auto_completed: boolean
          completed_at: string | null
          created_at: string
          guest_arrived_at: string | null
          guest_id: string
          guest_name: string
          host_arrived_at: string | null
          house_id: string
          house_image: string
          house_price_per_visit: number
          house_title: string
          id: string
          payment_status: string
          rating: number | null
          status: string
          total_price: number
          total_visitors: number
          updated_at: string
          visit_date: string
          visit_time_slot: string
        }
        ComputedFields: never
        Insert: {
          auto_completed?: boolean
          completed_at?: string | null
          created_at?: string
          guest_arrived_at?: string | null
          guest_id: string
          guest_name?: string
          host_arrived_at?: string | null
          house_id: string
          house_image?: string
          house_price_per_visit?: number
          house_title?: string
          id?: string
          payment_status?: string
          rating?: number | null
          status?: string
          total_price?: number
          total_visitors?: number
          updated_at?: string
          visit_date?: string
          visit_time_slot?: string
        }
        Update: {
          auto_completed?: boolean
          completed_at?: string | null
          created_at?: string
          guest_arrived_at?: string | null
          guest_id?: string
          guest_name?: string
          host_arrived_at?: string | null
          house_id?: string
          house_image?: string
          house_price_per_visit?: number
          house_title?: string
          id?: string
          payment_status?: string
          rating?: number | null
          status?: string
          total_price?: number
          total_visitors?: number
          updated_at?: string
          visit_date?: string
          visit_time_slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          house_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          house_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          house_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      house_conversations: {
        Row: {
          created_at: string
          guest_id: string
          guest_name: string
          host_id: string
          house_id: string
          id: string
          last_message_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest_id: string
          guest_name?: string
          host_id: string
          house_id: string
          id?: string
          last_message_at?: string | null
        }
        Update: {
          created_at?: string
          guest_id?: string
          guest_name?: string
          host_id?: string
          house_id?: string
          id?: string
          last_message_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "house_conversations_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "house_conversations_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "house_conversations_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      house_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "house_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "house_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "house_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      house_private_details: {
        Row: {
          house_id: string
          location_detail: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          house_id: string
          location_detail?: string
          updated_at?: string
        }
        Update: {
          house_id?: string
          location_detail?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "house_private_details_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: true
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      house_residency_docs: {
        Row: {
          doc_registration: string
          doc_utility: string
          house_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          doc_registration?: string
          doc_utility?: string
          house_id: string
          updated_at?: string
        }
        Update: {
          doc_registration?: string
          doc_utility?: string
          house_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "house_residency_docs_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: true
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      houses: {
        Row: {
          amenities: NonNullable<Json>
          approval_status: string
          area: number | null
          available_dates: NonNullable<Json>
          available_time_slots: NonNullable<Json>
          bathrooms: number | null
          created_at: string
          description: string
          host_avatar: string
          host_id: string
          host_name: string
          id: string
          image_url: string
          image_urls: NonNullable<Json>
          lat: number | null
          lng: number | null
          location: string
          location_detail: string
          max_guests: number
          price_per_visit: number
          rating: number | null
          reject_reason: string
          residency_doc_registration: string
          residency_doc_utility: string
          residency_verified: boolean | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviews_count: number
          rooms: number | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amenities?: NonNullable<Json>
          approval_status?: string
          area?: number | null
          available_dates?: NonNullable<Json>
          available_time_slots?: NonNullable<Json>
          bathrooms?: number | null
          created_at?: string
          description?: string
          host_avatar?: string
          host_id: string
          host_name?: string
          id?: string
          image_url?: string
          image_urls?: NonNullable<Json>
          lat?: number | null
          lng?: number | null
          location?: string
          location_detail?: string
          max_guests?: number
          price_per_visit?: number
          rating?: number | null
          reject_reason?: string
          residency_doc_registration?: string
          residency_doc_utility?: string
          residency_verified?: boolean | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviews_count?: number
          rooms?: number | null
          title: string
          updated_at?: string
        }
        Update: {
          amenities?: NonNullable<Json>
          approval_status?: string
          area?: number | null
          available_dates?: NonNullable<Json>
          available_time_slots?: NonNullable<Json>
          bathrooms?: number | null
          created_at?: string
          description?: string
          host_avatar?: string
          host_id?: string
          host_name?: string
          id?: string
          image_url?: string
          image_urls?: NonNullable<Json>
          lat?: number | null
          lng?: number | null
          location?: string
          location_detail?: string
          max_guests?: number
          price_per_visit?: number
          rating?: number | null
          reject_reason?: string
          residency_doc_registration?: string
          residency_doc_utility?: string
          residency_verified?: boolean | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviews_count?: number
          rooms?: number | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          approved_at: string | null
          booking_id: string
          cancel_reason: string | null
          created_at: string
          guest_id: string
          host_id: string
          host_payout_amount: number | null
          id: string
          method: string | null
          order_id: string
          payment_key: string | null
          payout_requested_at: string | null
          payout_status: string
          platform_fee_amount: number | null
          refunded_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          booking_id: string
          cancel_reason?: string | null
          created_at?: string
          guest_id: string
          host_id: string
          host_payout_amount?: number | null
          id?: string
          method?: string | null
          order_id: string
          payment_key?: string | null
          payout_requested_at?: string | null
          payout_status?: string
          platform_fee_amount?: number | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          booking_id?: string
          cancel_reason?: string | null
          created_at?: string
          guest_id?: string
          host_id?: string
          host_payout_amount?: number | null
          id?: string
          method?: string | null
          order_id?: string
          payment_key?: string | null
          payout_requested_at?: string | null
          payout_status?: string
          platform_fee_amount?: number | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar: string
          balance: number
          bank_account: string
          bank_name: string
          created_at: string
          id: string
          name: string
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar?: string
          balance?: number
          bank_account?: string
          bank_name?: string
          created_at?: string
          id: string
          name: string
          phone?: string
          updated_at?: string
        }
        Update: {
          avatar?: string
          balance?: number
          bank_account?: string
          bank_name?: string
          created_at?: string
          id?: string
          name?: string
          phone?: string
          updated_at?: string
        }
        Relationships: []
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
      wallet_topups: {
        Row: {
          amount: number
          approved_at: string | null
          created_at: string
          id: string
          order_id: string
          payment_key: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          created_at?: string
          id?: string
          order_id: string
          payment_key?: string | null
          status?: string
          user_id: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          created_at?: string
          id?: string
          order_id?: string
          payment_key?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          balance_after: number
          booking_id: string | null
          created_at: string
          id: string
          ref: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          booking_id?: string | null
          created_at?: string
          id?: string
          ref?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          booking_id?: string | null
          created_at?: string
          id?: string
          ref?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_withdrawals: {
        Row: {
          amount: number
          bank_account: string
          bank_name: string
          created_at: string
          error: string | null
          id: string
          processed_at: string | null
          provider_ref: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account: string
          bank_name: string
          created_at?: string
          error?: string | null
          id?: string
          processed_at?: string | null
          provider_ref?: string | null
          status?: string
          user_id: string
        }
        Update: {
          amount?: number
          bank_account?: string
          bank_name?: string
          created_at?: string
          error?: string | null
          id?: string
          processed_at?: string | null
          provider_ref?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_house_chat_people: {
        Args: { p_conversation_ids: string[] }
        Returns: {
          avatar: string
          id: string
          name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      house_slot_load: {
        Args: { _house_id: string }
        Returns: {
          booked_visitors: number
          visit_date: string
          visit_time_slot: string
        }[]
      }
      mark_house_messages_read: {
        Args: { p_conversation_id: string; p_message_ids: string[] }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "house_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      wallet_apply: {
        Args: {
          _booking_id: string
          _delta: number
          _ref: string
          _type: string
          _user_id: string
        }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
