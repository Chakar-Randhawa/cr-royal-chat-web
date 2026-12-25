export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface MediaMeta {
  url: string;
  type: string;
  size: number;
  width?: number;
  height?: number;
  blur_hash_stub?: string;
  /** Voice notes only: downsampled amplitude peaks (0-1 range) for a
   * static waveform render, and the clip length in seconds. Both
   * computed client-side at recording time — never re-derived from
   * the audio file itself, so playback UI never has to decode audio
   * just to draw a waveform. */
  waveform?: number[];
  duration_seconds?: number;
  [key: string]: Json | undefined;
  /** Stickers and GIFs only; the url's allowed origin depends on it (migration 0015). */
  kind?: "sticker" | "gif";
  /** Accessible description of a sticker / GIF. */
  alt?: string;
}

export interface Database {
  private: {
    Tables: {
      user_security: {
        Row: {
          user_id: string;
          phone_number: string;
          date_of_birth: string;
          signup_country_code: string | null;
          signup_ip: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          phone_number: string;
          date_of_birth?: string;
          signup_country_code?: string | null;
          signup_ip?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["private"]["Tables"]["user_security"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      check_rate_limit: {
        Args: {
          p_bucket: string;
          p_identifier: string;
          p_max_attempts: number;
          p_window: string;
        };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  public: {
    Tables: {
      profiles: {
        Row: { read_receipts_enabled: boolean; display_name: string | null; avatar_path: string | null;
          id: string;
          username: string;
          display_email: string;
          avatar_url: string | null;
          avatar_color: string;
          bio: string;
          theme: "amoled_dark" | "cyberpunk" | "clean_white";
          status: "online" | "offline" | "away";
          /** Null while the user hides their presence (migration 0016). */
          last_seen_at: string | null;
          onboarding_step: number;
          onboarding_completed_at: string | null;
          /** Not readable by other users: use get_my_profile() for your own. */
          ai_business_mode_enabled: boolean;
          /** Not readable by other users: use get_my_profile() for your own. */
          ai_business_context: string | null;
          /** Not readable by other users: use get_my_profile() for your own. */
          show_presence: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_email: string;
          avatar_url?: string | null;
          avatar_color?: string;
          bio?: string;
          theme?: "amoled_dark" | "cyberpunk" | "clean_white";
          status?: "online" | "offline" | "away";
          last_seen_at?: string | null;
          onboarding_step?: number;
          onboarding_completed_at?: string | null;
          ai_business_mode_enabled?: boolean;
          ai_business_context?: string | null;
          show_presence?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]> & { display_name?: string | null; avatar_path?: string | null; read_receipts_enabled?: boolean };
        Relationships: [];
      };
      rooms: {
        Row: {
          id: string;
          type: "direct";
          created_at: string;
        };
        Insert: {
          id?: string;
          type?: "direct";
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["rooms"]["Insert"]>;
        Relationships: [];
      };
      hidden_messages: {
        Row: { user_id: string; message_id: string; hidden_at: string };
        Insert: { user_id?: string; message_id: string; hidden_at?: string };
        Update: { read_receipts_enabled?: boolean; display_name?: string | null; avatar_path?: string | null; user_id?: string; message_id?: string; hidden_at?: string };
        Relationships: [];
      };
      story_views: {
        Row: { story_id: string; viewer_id: string; viewed_at: string };
        Insert: { story_id: string; viewer_id?: string; viewed_at?: string };
        Update: { story_id?: string; viewer_id?: string; viewed_at?: string };
        Relationships: [];
      };
      call_history: {
        Row: { id: string; room_id: string; caller_id: string; media_type: string; started_at: string; answered_at: string | null; ended_at: string | null };
        Insert: { id: string; room_id: string; media_type: string };
        Update: { answered_at?: string | null; ended_at?: string | null };
        Relationships: [];
      };
      moderators: { Row: { user_id: string }; Insert: { user_id: string }; Update: { user_id?: string }; Relationships: [] };
      reports: {
        Row: { id: string; reporter_id: string; reported_id: string; reason: string; status: string; created_at: string };
        Insert: { reported_id: string; reason: string };
        Update: { status?: string };
        Relationships: [];
      };
      groups: { Row: { id: string; name: string; created_at: string; avatar_path: string | null }; Insert: { name: string }; Update: { name?: string }; Relationships: [] };
      group_members: { Row: { group_id: string; user_id: string; role: string; joined_at: string; last_read_at: string; is_muted: boolean }; Insert: { group_id: string; user_id: string }; Update: { role?: string }; Relationships: [] };
      group_reactions: { Row: { message_id: string; user_id: string; emoji: string }; Insert: { message_id: string; emoji: string }; Update: { emoji?: string }; Relationships: [] };
      group_messages: { Row: { id: string; group_id: string; sender_id: string; content: string; created_at: string; notified_at: string | null; edited_at: string | null; media: unknown; reply_to: string | null }; Insert: { group_id: string; content: string; media?: unknown; reply_to?: string | null }; Update: { content?: string; notified_at?: string }; Relationships: [] };
      room_participants: {
        Row: {
          room_id: string;
          user_id: string;
          joined_at: string;
        };
        Insert: {
          room_id: string;
          user_id: string;
          joined_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["room_participants"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "room_participants_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "room_participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      messages: {
        Row: {
          id: string;
          room_id: string;
          sender_id: string;
          content: string;
          read_status: "sent" | "delivered" | "read";
          parent_id: string | null;
          media_meta: MediaMeta | null;
          is_encrypted: boolean;
          iv: string | null;
          self_destruct_seconds: number | null;
          expires_at: string | null;
          is_ai_generated: boolean;
          poll_id: string | null;
          is_forwarded: boolean;
          reply_to_id: string | null;
          edited_at: string | null;
          deleted_at: string | null;
          /** The reader has read receipts off (migration 0021). */
          receipt_hidden?: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          sender_id: string;
          content: string;
          read_status?: "sent" | "delivered" | "read";
          parent_id?: string | null;
          media_meta?: MediaMeta | null;
          is_encrypted?: boolean;
          iv?: string | null;
          self_destruct_seconds?: number | null;
          expires_at?: string | null;
          is_ai_generated?: boolean;
          poll_id?: string | null;
          is_forwarded?: boolean;
          /** Quoted message (inline reply). Validated server-side. */
          reply_to_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["messages"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "messages_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          }
        ];
      };
      labels: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          color_hex: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          color_hex?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["labels"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "labels_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      room_labels: {
        Row: {
          room_id: string;
          label_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          room_id: string;
          label_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["room_labels"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "room_labels_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "room_labels_label_id_fkey";
            columns: ["label_id"];
            isOneToOne: false;
            referencedRelation: "labels";
            referencedColumns: ["id"];
          }
        ];
      };
      quick_replies: {
        Row: {
          id: string;
          user_id: string;
          shortcut_trigger: string;
          response_text: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          shortcut_trigger: string;
          response_text: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["quick_replies"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "quick_replies_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      stories: {
        Row: {
          id: string;
          user_id: string;
          media_url: string;
          caption: string | null;
          mime_type: string;
          created_at: string;
          expires_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          media_url: string;
          caption?: string | null;
          mime_type: string;
          created_at?: string;
          expires_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["stories"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "stories_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      user_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth_key: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth_key: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_subscriptions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      ai_business_replies: {
        Row: {
          id: string;
          room_id: string;
          triggered_by_message_id: string;
          reply_message_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          triggered_by_message_id: string;
          reply_message_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["ai_business_replies"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "ai_business_replies_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_business_replies_triggered_by_message_id_fkey";
            columns: ["triggered_by_message_id"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          }
        ];
      };
      room_settings: {
        Row: {
          room_id: string;
          user_id: string;
          is_muted: boolean;
          is_pinned: boolean;
          is_archived: boolean;
          pinned_at: string | null;
          updated_at: string;
        };
        Insert: {
          room_id: string;
          user_id: string;
          is_muted?: boolean;
          is_pinned?: boolean;
          is_archived?: boolean;
          pinned_at?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["room_settings"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "room_settings_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          }
        ];
      };
      message_reactions: {
        Row: {
          id: string;
          message_id: string;
          room_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          room_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["message_reactions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          }
        ];
      };
      polls: {
        Row: {
          id: string;
          room_id: string;
          created_by: string;
          question: string;
          options: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          created_by: string;
          question: string;
          options: Json;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["polls"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "polls_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          }
        ];
      };
      poll_votes: {
        Row: {
          id: string;
          poll_id: string;
          room_id: string;
          user_id: string;
          option_index: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          poll_id: string;
          room_id: string;
          user_id: string;
          option_index: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["poll_votes"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          }
        ];
      };
      blocked_users: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["blocked_users"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "blocked_users_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      claim_username: {
        Args: { p_username: string };
        Returns: void;
      };
      update_profile_settings: {
        Args: {
          p_bio: string | null;
          p_avatar_color: string | null;
          p_theme: string | null;
        };
        Returns: void;
      };
      complete_registration_step1: {
        Args: {
          p_user_id: string;
          p_phone_number: string;
          p_display_email: string;
          p_country_code: string | null;
          p_ip: string | null;
        };
        Returns: void;
      };
      complete_registration_step2: {
        Args: { p_date_of_birth: string };
        Returns: void;
      };
      check_rate_limit: {
        Args: {
          p_bucket: string;
          p_identifier: string;
          p_max_attempts: number;
          p_window: string;
        };
        Returns: boolean;
      };
      is_room_participant: {
        Args: { p_room_id: string; p_user_id?: string };
        Returns: boolean;
      };
      is_blocked_pair: {
        Args: { p_user_a: string; p_user_b: string };
        Returns: boolean;
      };
      get_or_create_direct_room: {
        Args: { p_other_username: string };
        Returns: string;
      };
      update_message_status: {
        Args: { p_room_id: string; p_status: string };
        Returns: number;
      };
      purge_expired_messages: {
        Args: Record<string, never>;
        Returns: number;
      };
      update_ai_business_settings: {
        Args: { p_enabled: boolean; p_context: string | null };
        Returns: void;
      };
      update_presence_status: {
        Args: { p_status: string };
        Returns: void;
      };
      get_my_profile: {
        Args: Record<string, never>;
        /** The caller's own row, including the columns other users cannot read. */
        Returns: {
          id: string;
          username: string;
          display_email: string;
          bio: string;
          avatar_color: string;
          theme: "amoled_dark" | "cyberpunk" | "clean_white";
          show_presence: boolean;
          ai_business_mode_enabled: boolean;
          ai_business_context: string | null;
          onboarding_completed_at: string | null;
        }[];
      };
      set_presence_visibility: {
        Args: { p_visible: boolean };
        Returns: void;
      };
      mark_group_read: { Args: { p_group: string }; Returns: undefined };
      get_my_groups: { Args: Record<PropertyKey, never>; Returns: { id: string; name: string; unread: number }[] };
      can_use_group_call: { Args: { p_topic: string }; Returns: boolean };
      edit_group_message: { Args: { p_id: string; p_content: string }; Returns: undefined };
      delete_group_message: { Args: { p_id: string }; Returns: undefined };
      set_group_photo: { Args: { p_group: string; p_path: string }; Returns: undefined };
      set_group_muted: { Args: { p_group: string; p_muted: boolean }; Returns: undefined };
      rename_group: { Args: { p_group: string; p_name: string }; Returns: undefined };
      make_group_admin: { Args: { p_group: string; p_user: string }; Returns: undefined };
      create_group: { Args: { p_name: string }; Returns: string };
      add_group_member: { Args: { p_group: string; p_username: string }; Returns: undefined };
      remove_group_member: { Args: { p_group: string; p_user: string }; Returns: undefined };
      is_moderator: { Args: Record<PropertyKey, never>; Returns: boolean };
      mfa_satisfied: { Args: Record<PropertyKey, never>; Returns: boolean };
      set_phone_number: { Args: { p_user_id: string; p_phone: string }; Returns: undefined };
      get_my_room_list: {
        Args: Record<string, never>;
        Returns: {
          room_id: string;
          other_user_id: string;
          other_username: string;
          other_avatar_color: string;
          other_status: string;
          last_content: string | null;
          last_created_at: string | null;
          last_sender_id: string | null;
          last_read_status: string | null;
          last_has_media: boolean;
          last_is_encrypted: boolean;
          last_is_deleted: boolean;
          last_has_poll: boolean;
          last_media_kind: string | null;
        }[];
      };
      edit_message: {
        Args: { p_message_id: string; p_content: string; p_iv?: string | null };
        Returns: Database["public"]["Tables"]["messages"]["Row"];
      };
      delete_message: {
        Args: { p_message_id: string };
        /** Public URL of an attachment that is no longer referenced by any
         * message and should be removed from storage, else null. */
        Returns: string | null;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
