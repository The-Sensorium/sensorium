export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      account_restrictions: {
        Row: {
          changed_at: string
          changed_by: string | null
          expires_at: string | null
          lifted_at: string | null
          lifted_by: string | null
          reason: string
          status: Database["public"]["Enums"]["account_status"]
          user_id: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          expires_at?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          reason: string
          status?: Database["public"]["Enums"]["account_status"]
          user_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          expires_at?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          reason?: string
          status?: Database["public"]["Enums"]["account_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_restrictions_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_restrictions_lifted_by_fkey"
            columns: ["lifted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_restrictions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      appeals: {
        Row: {
          appealed_expires_at: string | null
          appealed_reason: string
          appealed_status: Database["public"]["Enums"]["account_status"]
          assigned_to: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason_code: string | null
          details: string
          id: string
          internal_note: string | null
          original_action_id: string | null
          original_report_id: string | null
          response: string | null
          review_due_at: string | null
          second_review_requested_at: string | null
          second_review_requested_by: string | null
          status: Database["public"]["Enums"]["appeal_status"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          appealed_expires_at?: string | null
          appealed_reason: string
          appealed_status: Database["public"]["Enums"]["account_status"]
          assigned_to?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason_code?: string | null
          details: string
          id?: string
          internal_note?: string | null
          original_action_id?: string | null
          original_report_id?: string | null
          response?: string | null
          review_due_at?: string | null
          second_review_requested_at?: string | null
          second_review_requested_by?: string | null
          status?: Database["public"]["Enums"]["appeal_status"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          appealed_expires_at?: string | null
          appealed_reason?: string
          appealed_status?: Database["public"]["Enums"]["account_status"]
          assigned_to?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason_code?: string | null
          details?: string
          id?: string
          internal_note?: string | null
          original_action_id?: string | null
          original_report_id?: string | null
          response?: string | null
          review_due_at?: string | null
          second_review_requested_at?: string | null
          second_review_requested_by?: string | null
          status?: Database["public"]["Enums"]["appeal_status"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appeals_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeals_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeals_original_action_id_fkey"
            columns: ["original_action_id"]
            isOneToOne: false
            referencedRelation: "moderation_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeals_original_report_id_fkey"
            columns: ["original_report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeals_second_review_requested_by_fkey"
            columns: ["second_review_requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      call_participants: {
        Row: {
          call_id: string
          cluster_id: string
          joined_at: string
          left_at: string | null
          livekit_sid: string | null
          user_id: string
        }
        Insert: {
          call_id: string
          cluster_id: string
          joined_at?: string
          left_at?: string | null
          livekit_sid?: string | null
          user_id: string
        }
        Update: {
          call_id?: string
          cluster_id?: string
          joined_at?: string
          left_at?: string | null
          livekit_sid?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_participants_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_participants_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      call_room_jobs: {
        Row: {
          action: string
          attempts: number
          call_id: string
          created_at: string
          id: string
          last_error: string | null
          room: string
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          action: string
          attempts?: number
          call_id: string
          created_at?: string
          id?: string
          last_error?: string | null
          room: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          attempts?: number
          call_id?: string
          created_at?: string
          id?: string
          last_error?: string | null
          room?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      call_sync_settings: {
        Row: {
          edge_url: string | null
          enabled: boolean
          id: boolean
          secret: string | null
          updated_at: string
        }
        Insert: {
          edge_url?: string | null
          enabled?: boolean
          id?: boolean
          secret?: string | null
          updated_at?: string
        }
        Update: {
          edge_url?: string | null
          enabled?: boolean
          id?: boolean
          secret?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      calls: {
        Row: {
          cluster_id: string
          created_at: string
          ended_at: string | null
          expires_at: string
          id: string
          initiated_by: string
          status: string
        }
        Insert: {
          cluster_id: string
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          initiated_by: string
          status?: string
        }
        Update: {
          cluster_id?: string
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          initiated_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cluster_daily_stats: {
        Row: {
          active_members: number
          calls_day: number
          cluster_id: string
          day: string
          matching_mode: Database["public"]["Enums"]["matching_mode"]
          messages_day: number
          posts_day: number
        }
        Insert: {
          active_members?: number
          calls_day?: number
          cluster_id: string
          day: string
          matching_mode: Database["public"]["Enums"]["matching_mode"]
          messages_day?: number
          posts_day?: number
        }
        Update: {
          active_members?: number
          calls_day?: number
          cluster_id?: string
          day?: string
          matching_mode?: Database["public"]["Enums"]["matching_mode"]
          messages_day?: number
          posts_day?: number
        }
        Relationships: [
          {
            foreignKeyName: "cluster_daily_stats_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
        ]
      }
      cluster_members: {
        Row: {
          cluster_id: string
          intro_completed_at: string | null
          joined_at: string
          last_read_message_at: string
          left_at: string | null
          user_id: string
        }
        Insert: {
          cluster_id: string
          intro_completed_at?: string | null
          joined_at?: string
          last_read_message_at?: string
          left_at?: string | null
          user_id: string
        }
        Update: {
          cluster_id?: string
          intro_completed_at?: string | null
          joined_at?: string
          last_read_message_at?: string
          left_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cluster_members_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cluster_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clusters: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          introductions_completed_at: string | null
          introductions_deadline: string | null
          matching_mode: Database["public"]["Enums"]["matching_mode"]
          mode_label: string
          name: string
          origin: string
          queue_key: string
          status: Database["public"]["Enums"]["cluster_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          introductions_completed_at?: string | null
          introductions_deadline?: string | null
          matching_mode: Database["public"]["Enums"]["matching_mode"]
          mode_label: string
          name: string
          origin?: string
          queue_key: string
          status?: Database["public"]["Enums"]["cluster_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          introductions_completed_at?: string | null
          introductions_deadline?: string | null
          matching_mode?: Database["public"]["Enums"]["matching_mode"]
          mode_label?: string
          name?: string
          origin?: string
          queue_key?: string
          status?: Database["public"]["Enums"]["cluster_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clusters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_likes: {
        Row: {
          cluster_id: string
          comment_id: string
          liked_at: string
          user_id: string
        }
        Insert: {
          cluster_id: string
          comment_id: string
          liked_at?: string
          user_id: string
        }
        Update: {
          cluster_id?: string
          comment_id?: string
          liked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_likes_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_settings: {
        Row: {
          app_url: string
          edge_url: string | null
          enabled: boolean
          id: boolean
          secret: string | null
          updated_at: string
        }
        Insert: {
          app_url?: string
          edge_url?: string | null
          enabled?: boolean
          id?: boolean
          secret?: string | null
          updated_at?: string
        }
        Update: {
          app_url?: string
          edge_url?: string | null
          enabled?: boolean
          id?: boolean
          secret?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      intro_answers: {
        Row: {
          answer: string
          cluster_id: string
          created_at: string
          question_id: number
          user_id: string
        }
        Insert: {
          answer: string
          cluster_id: string
          created_at?: string
          question_id: number
          user_id: string
        }
        Update: {
          answer?: string
          cluster_id?: string
          created_at?: string
          question_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "intro_answers_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intro_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "intro_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intro_answers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      intro_questions: {
        Row: {
          id: number
          position: number
          prompt: string
        }
        Insert: {
          id: number
          position: number
          prompt: string
        }
        Update: {
          id?: number
          position?: number
          prompt?: string
        }
        Relationships: []
      }
      invitations: {
        Row: {
          cluster_id: string
          created_at: string
          expires_at: string
          id: string
          inviter_id: string | null
          responded_at: string | null
          status: Database["public"]["Enums"]["invitation_status"]
          user_id: string
        }
        Insert: {
          cluster_id: string
          created_at?: string
          expires_at?: string
          id?: string
          inviter_id?: string | null
          responded_at?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          user_id: string
        }
        Update: {
          cluster_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          inviter_id?: string | null
          responded_at?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_inviter_id_fkey"
            columns: ["inviter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meetup_feedback: {
        Row: {
          created_at: string
          meet_again: string | null
          meetup_id: string
          rating: string
          user_id: string
        }
        Insert: {
          created_at?: string
          meet_again?: string | null
          meetup_id: string
          rating: string
          user_id: string
        }
        Update: {
          created_at?: string
          meet_again?: string | null
          meetup_id?: string
          rating?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetup_feedback_meetup_id_fkey"
            columns: ["meetup_id"]
            isOneToOne: false
            referencedRelation: "meetups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetup_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meetup_rsvps: {
        Row: {
          checked_in_at: string | null
          created_at: string
          meetup_id: string
          status: string
          user_id: string
        }
        Insert: {
          checked_in_at?: string | null
          created_at?: string
          meetup_id: string
          status?: string
          user_id: string
        }
        Update: {
          checked_in_at?: string | null
          created_at?: string
          meetup_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetup_rsvps_meetup_id_fkey"
            columns: ["meetup_id"]
            isOneToOne: false
            referencedRelation: "meetups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetup_rsvps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meetup_slots: {
        Row: {
          created_at: string
          created_by: string
          ends_at: string
          id: string
          meetup_id: string
          starts_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          ends_at: string
          id?: string
          meetup_id: string
          starts_at: string
        }
        Update: {
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          meetup_id?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetup_slots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetup_slots_meetup_id_fkey"
            columns: ["meetup_id"]
            isOneToOne: false
            referencedRelation: "meetups"
            referencedColumns: ["id"]
          },
        ]
      }
      meetup_votes: {
        Row: {
          created_at: string
          meetup_id: string
          slot_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          meetup_id: string
          slot_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          meetup_id?: string
          slot_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetup_votes_meetup_id_fkey"
            columns: ["meetup_id"]
            isOneToOne: false
            referencedRelation: "meetups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetup_votes_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "meetup_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetup_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meetups: {
        Row: {
          call_id: string | null
          cancelled_at: string | null
          cancelled_reason: string | null
          cluster_id: string
          completed_at: string | null
          confirmed_slot_id: string | null
          created_at: string
          created_by: string
          ends_at: string | null
          id: string
          reminder_15m_sent_at: string | null
          reminder_24h_sent_at: string | null
          started_at: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["meetup_status"]
          updated_at: string
          voting_closes_at: string
          week_label: string | null
        }
        Insert: {
          call_id?: string | null
          cancelled_at?: string | null
          cancelled_reason?: string | null
          cluster_id: string
          completed_at?: string | null
          confirmed_slot_id?: string | null
          created_at?: string
          created_by: string
          ends_at?: string | null
          id?: string
          reminder_15m_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          started_at?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["meetup_status"]
          updated_at?: string
          voting_closes_at: string
          week_label?: string | null
        }
        Update: {
          call_id?: string | null
          cancelled_at?: string | null
          cancelled_reason?: string | null
          cluster_id?: string
          completed_at?: string | null
          confirmed_slot_id?: string | null
          created_at?: string
          created_by?: string
          ends_at?: string | null
          id?: string
          reminder_15m_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          started_at?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["meetup_status"]
          updated_at?: string
          voting_closes_at?: string
          week_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meetups_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetups_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          cluster_id: string
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        Insert: {
          cluster_id: string
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          cluster_id?: string
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reads: {
        Row: {
          message_id: string
          read_at: string
          user_id: string
        }
        Insert: {
          message_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          message_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reads_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          audio_duration_sec: number | null
          audio_mime: string | null
          audio_url: string | null
          audio_waveform: Json | null
          author_id: string
          cluster_id: string
          content: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          image_url: string | null
          moderation_status: Database["public"]["Enums"]["image_moderation_status"]
          reply_to_id: string | null
        }
        Insert: {
          audio_duration_sec?: number | null
          audio_mime?: string | null
          audio_url?: string | null
          audio_waveform?: Json | null
          author_id: string
          cluster_id: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          image_url?: string | null
          moderation_status?: Database["public"]["Enums"]["image_moderation_status"]
          reply_to_id?: string | null
        }
        Update: {
          audio_duration_sec?: number | null
          audio_mime?: string | null
          audio_url?: string | null
          audio_waveform?: Json | null
          author_id?: string
          cluster_id?: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          image_url?: string | null
          moderation_status?: Database["public"]["Enums"]["image_moderation_status"]
          reply_to_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      mode_cooldowns: {
        Row: {
          available_at: string
          mode: Database["public"]["Enums"]["matching_mode"]
          user_id: string
        }
        Insert: {
          available_at: string
          mode: Database["public"]["Enums"]["matching_mode"]
          user_id: string
        }
        Update: {
          available_at?: string
          mode?: Database["public"]["Enums"]["matching_mode"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mode_cooldowns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mode_daily_stats: {
        Row: {
          clusters_formed: number
          day: string
          mode: Database["public"]["Enums"]["matching_mode"]
          oldest_wait_hours: number
          queue_depth: number
          queue_joins: number
        }
        Insert: {
          clusters_formed?: number
          day: string
          mode: Database["public"]["Enums"]["matching_mode"]
          oldest_wait_hours?: number
          queue_depth?: number
          queue_joins?: number
        }
        Update: {
          clusters_formed?: number
          day?: string
          mode?: Database["public"]["Enums"]["matching_mode"]
          oldest_wait_hours?: number
          queue_depth?: number
          queue_joins?: number
        }
        Relationships: []
      }
      moderation_action_templates: {
        Row: {
          active: boolean
          category_code: string
          code: string
          internal_guidance: string
          sort_order: number
          title: string
          user_notice: string
        }
        Insert: {
          active?: boolean
          category_code: string
          code: string
          internal_guidance: string
          sort_order?: number
          title: string
          user_notice: string
        }
        Update: {
          active?: boolean
          category_code?: string
          code?: string
          internal_guidance?: string
          sort_order?: number
          title?: string
          user_notice?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_action_templates_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "moderation_policy_categories"
            referencedColumns: ["code"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action: Database["public"]["Enums"]["moderation_action_type"]
          actor_id: string | null
          appeal_id: string | null
          comment_id: string | null
          created_at: string
          id: string
          message_id: string | null
          metadata: Json
          policy_code: string | null
          post_id: string | null
          reason: string
          report_id: string | null
          target_user_id: string | null
        }
        Insert: {
          action: Database["public"]["Enums"]["moderation_action_type"]
          actor_id?: string | null
          appeal_id?: string | null
          comment_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          metadata?: Json
          policy_code?: string | null
          post_id?: string | null
          reason: string
          report_id?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["moderation_action_type"]
          actor_id?: string | null
          appeal_id?: string | null
          comment_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          metadata?: Json
          policy_code?: string | null
          post_id?: string | null
          reason?: string
          report_id?: string | null
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_appeal_id_fkey"
            columns: ["appeal_id"]
            isOneToOne: false
            referencedRelation: "appeals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_case_notes: {
        Row: {
          author_id: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          note: string
          report_id: string
        }
        Insert: {
          author_id?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          note: string
          report_id: string
        }
        Update: {
          author_id?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          note?: string
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_case_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_case_notes_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_policy_categories: {
        Row: {
          active: boolean
          code: string
          default_severity: Database["public"]["Enums"]["moderation_severity"]
          description: string
          recommended_action: string
          sort_order: number
          title: string
        }
        Insert: {
          active?: boolean
          code: string
          default_severity?: Database["public"]["Enums"]["moderation_severity"]
          description: string
          recommended_action: string
          sort_order?: number
          title: string
        }
        Update: {
          active?: boolean
          code?: string
          default_severity?: Database["public"]["Enums"]["moderation_severity"]
          description?: string
          recommended_action?: string
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      notification_prefs: {
        Row: {
          cluster_id: string
          invitations: boolean
          meetups: boolean
          mentions: boolean
          messages: boolean
          post_comment: boolean
          post_like: boolean
          push_muted_until: string | null
          reactions: boolean
          signals: boolean
          user_id: string
          votes: boolean
        }
        Insert: {
          cluster_id: string
          invitations?: boolean
          meetups?: boolean
          mentions?: boolean
          messages?: boolean
          post_comment?: boolean
          post_like?: boolean
          push_muted_until?: string | null
          reactions?: boolean
          signals?: boolean
          user_id: string
          votes?: boolean
        }
        Update: {
          cluster_id?: string
          invitations?: boolean
          meetups?: boolean
          mentions?: boolean
          messages?: boolean
          post_comment?: boolean
          post_like?: boolean
          push_muted_until?: string | null
          reactions?: boolean
          signals?: boolean
          user_id?: string
          votes?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "notification_prefs_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          cluster_id: string | null
          created_at: string
          id: string
          payload: Json | null
          read_at: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          body?: string | null
          cluster_id?: string | null
          created_at?: string
          id?: string
          payload?: Json | null
          read_at?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          body?: string | null
          cluster_id?: string | null
          created_at?: string
          id?: string
          payload?: Json | null
          read_at?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outbound_emails: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          params: Json
          recipient_email: string
          sent_at: string | null
          status: string
          template: Database["public"]["Enums"]["outbound_email_template"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          params?: Json
          recipient_email: string
          sent_at?: string | null
          status?: string
          template: Database["public"]["Enums"]["outbound_email_template"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          params?: Json
          recipient_email?: string
          sent_at?: string | null
          status?: string
          template?: Database["public"]["Enums"]["outbound_email_template"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outbound_emails_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          author_id: string
          cluster_id: string
          content: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          gif_url: string | null
          id: string
          image_url: string | null
          moderation_status: Database["public"]["Enums"]["image_moderation_status"]
          parent_comment_id: string | null
          post_id: string
        }
        Insert: {
          author_id: string
          cluster_id: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          gif_url?: string | null
          id?: string
          image_url?: string | null
          moderation_status?: Database["public"]["Enums"]["image_moderation_status"]
          parent_comment_id?: string | null
          post_id: string
        }
        Update: {
          author_id?: string
          cluster_id?: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          gif_url?: string | null
          id?: string
          image_url?: string | null
          moderation_status?: Database["public"]["Enums"]["image_moderation_status"]
          parent_comment_id?: string | null
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          cluster_id: string
          liked_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          cluster_id: string
          liked_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          cluster_id?: string
          liked_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          cluster_id: string
          content: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          gif_url: string | null
          id: string
          image_url: string | null
          moderation_status: Database["public"]["Enums"]["image_moderation_status"]
          title: string | null
        }
        Insert: {
          author_id: string
          cluster_id: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          gif_url?: string | null
          id?: string
          image_url?: string | null
          moderation_status?: Database["public"]["Enums"]["image_moderation_status"]
          title?: string | null
        }
        Update: {
          author_id?: string
          cluster_id?: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          gif_url?: string | null
          id?: string
          image_url?: string | null
          moderation_status?: Database["public"]["Enums"]["image_moderation_status"]
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_thumb_url: string | null
          avatar_url: string | null
          bio: string | null
          birth_day: number | null
          birth_month: number | null
          birth_year: number | null
          country_code: string | null
          created_at: string
          current_status: string | null
          display_name: string
          dob: string | null
          email: string
          id: string
          latitude: number | null
          local_area: string | null
          local_country_code: string | null
          local_pref_age_max: number | null
          local_pref_age_min: number | null
          local_radius_km: number | null
          longitude: number | null
          manual_status: Database["public"]["Enums"]["profile_status"]
          onboarding_completed_at: string | null
          open_mix_pref_age_max: number | null
          open_mix_pref_age_min: number | null
          pronouns: string | null
          timezone: string | null
          updated_at: string
        }
        Insert: {
          avatar_thumb_url?: string | null
          avatar_url?: string | null
          bio?: string | null
          birth_day?: number | null
          birth_month?: number | null
          birth_year?: number | null
          country_code?: string | null
          created_at?: string
          current_status?: string | null
          display_name?: string
          dob?: string | null
          email: string
          id: string
          latitude?: number | null
          local_area?: string | null
          local_country_code?: string | null
          local_pref_age_max?: number | null
          local_pref_age_min?: number | null
          local_radius_km?: number | null
          longitude?: number | null
          manual_status?: Database["public"]["Enums"]["profile_status"]
          onboarding_completed_at?: string | null
          open_mix_pref_age_max?: number | null
          open_mix_pref_age_min?: number | null
          pronouns?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_thumb_url?: string | null
          avatar_url?: string | null
          bio?: string | null
          birth_day?: number | null
          birth_month?: number | null
          birth_year?: number | null
          country_code?: string | null
          created_at?: string
          current_status?: string | null
          display_name?: string
          dob?: string | null
          email?: string
          id?: string
          latitude?: number | null
          local_area?: string | null
          local_country_code?: string | null
          local_pref_age_max?: number | null
          local_pref_age_min?: number | null
          local_radius_km?: number | null
          longitude?: number | null
          manual_status?: Database["public"]["Enums"]["profile_status"]
          onboarding_completed_at?: string | null
          open_mix_pref_age_max?: number | null
          open_mix_pref_age_min?: number | null
          pronouns?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      push_outbox: {
        Row: {
          attempts: number
          body: string | null
          channel: string
          created_at: string
          data: Json
          expo_push_token: string | null
          id: string
          last_error: string | null
          sent_at: string | null
          status: string
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          attempts?: number
          body?: string | null
          channel?: string
          created_at?: string
          data?: Json
          expo_push_token?: string | null
          id?: string
          last_error?: string | null
          sent_at?: string | null
          status?: string
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          body?: string | null
          channel?: string
          created_at?: string
          data?: Json
          expo_push_token?: string | null
          id?: string
          last_error?: string | null
          sent_at?: string | null
          status?: string
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_settings: {
        Row: {
          bundling_enabled: boolean
          edge_url: string | null
          enabled: boolean
          id: boolean
          secret: string | null
          updated_at: string
        }
        Insert: {
          bundling_enabled?: boolean
          edge_url?: string | null
          enabled?: boolean
          id?: boolean
          secret?: string | null
          updated_at?: string
        }
        Update: {
          bundling_enabled?: boolean
          edge_url?: string | null
          enabled?: boolean
          id?: boolean
          secret?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          created_at: string
          expo_push_token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expo_push_token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expo_push_token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_entries: {
        Row: {
          id: number
          joined_at: string
          mode: Database["public"]["Enums"]["matching_mode"]
          queue_key: string
          user_id: string
        }
        Insert: {
          id?: never
          joined_at?: string
          mode: Database["public"]["Enums"]["matching_mode"]
          queue_key: string
          user_id: string
        }
        Update: {
          id?: never
          joined_at?: string
          mode?: Database["public"]["Enums"]["matching_mode"]
          queue_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_events: {
        Row: {
          action: string
          created_at: string
          id: number
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          id?: never
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: never
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rate_limit_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      replacement_rounds: {
        Row: {
          attempts: number
          candidate_pool: string[] | null
          closed_reason: string | null
          cluster_id: string
          created_at: string
          declined_user_ids: string[]
          id: string
          invited_user_id: string | null
          mode: Database["public"]["Enums"]["matching_mode"]
          select_candidate_vote_id: string | null
          status: Database["public"]["Enums"]["replacement_status"]
          updated_at: string
        }
        Insert: {
          attempts?: number
          candidate_pool?: string[] | null
          closed_reason?: string | null
          cluster_id: string
          created_at?: string
          declined_user_ids?: string[]
          id?: string
          invited_user_id?: string | null
          mode: Database["public"]["Enums"]["matching_mode"]
          select_candidate_vote_id?: string | null
          status?: Database["public"]["Enums"]["replacement_status"]
          updated_at?: string
        }
        Update: {
          attempts?: number
          candidate_pool?: string[] | null
          closed_reason?: string | null
          cluster_id?: string
          created_at?: string
          declined_user_ids?: string[]
          id?: string
          invited_user_id?: string | null
          mode?: Database["public"]["Enums"]["matching_mode"]
          select_candidate_vote_id?: string | null
          status?: Database["public"]["Enums"]["replacement_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "replacement_rounds_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "replacement_rounds_select_candidate_vote_id_fkey"
            columns: ["select_candidate_vote_id"]
            isOneToOne: false
            referencedRelation: "votes"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          assigned_to: string | null
          cluster_id: string | null
          comment_id: string | null
          created_at: string
          details: string | null
          due_at: string | null
          escalated_at: string | null
          escalated_by: string | null
          escalation_reason: string | null
          evidence: Json | null
          id: string
          last_activity_at: string
          message_id: string | null
          post_id: string | null
          priority_score: number
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string | null
          resolution_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          severity: Database["public"]["Enums"]["moderation_severity"]
          sla_breach_notified_at: string | null
          status: Database["public"]["Enums"]["report_status"]
          target_user_id: string | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          cluster_id?: string | null
          comment_id?: string | null
          created_at?: string
          details?: string | null
          due_at?: string | null
          escalated_at?: string | null
          escalated_by?: string | null
          escalation_reason?: string | null
          evidence?: Json | null
          id?: string
          last_activity_at?: string
          message_id?: string | null
          post_id?: string | null
          priority_score?: number
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string | null
          resolution_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          severity?: Database["public"]["Enums"]["moderation_severity"]
          sla_breach_notified_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_user_id?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          cluster_id?: string | null
          comment_id?: string | null
          created_at?: string
          details?: string | null
          due_at?: string | null
          escalated_at?: string | null
          escalated_by?: string | null
          escalation_reason?: string | null
          evidence?: Json | null
          id?: string
          last_activity_at?: string
          message_id?: string | null
          post_id?: string | null
          priority_score?: number
          reason?: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string | null
          resolution_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          severity?: Database["public"]["Enums"]["moderation_severity"]
          sla_breach_notified_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_escalated_by_fkey"
            columns: ["escalated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_fk"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_fk"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_replies: {
        Row: {
          author_id: string
          cluster_id: string
          content: string
          created_at: string
          id: string
          signal_id: string
        }
        Insert: {
          author_id: string
          cluster_id: string
          content: string
          created_at?: string
          id?: string
          signal_id: string
        }
        Update: {
          author_id?: string
          cluster_id?: string
          content?: string
          created_at?: string
          id?: string
          signal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_replies_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_replies_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
        ]
      }
      signals: {
        Row: {
          author_id: string
          cluster_id: string
          created_at: string
          id: string
          prompt: string
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["signal_status"]
        }
        Insert: {
          author_id: string
          cluster_id: string
          created_at?: string
          id?: string
          prompt: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["signal_status"]
        }
        Update: {
          author_id?: string
          cluster_id?: string
          created_at?: string
          id?: string
          prompt?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["signal_status"]
        }
        Relationships: [
          {
            foreignKeyName: "signals_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signals_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signals_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_mutes: {
        Row: {
          created_at: string
          muted_user_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          muted_user_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          muted_user_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_mutes_muted_user_id_fkey"
            columns: ["muted_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_mutes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          grant_reason: string
          granted_at: string
          granted_by: string | null
          id: string
          revoked_at: string | null
          revoked_by: string | null
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        Insert: {
          grant_reason: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        Update: {
          grant_reason?: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role?: Database["public"]["Enums"]["platform_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vote_responses: {
        Row: {
          choice: string
          created_at: string
          user_id: string
          vote_id: string
        }
        Insert: {
          choice: string
          created_at?: string
          user_id: string
          vote_id: string
        }
        Update: {
          choice?: string
          created_at?: string
          user_id?: string
          vote_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vote_responses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vote_responses_vote_id_fkey"
            columns: ["vote_id"]
            isOneToOne: false
            referencedRelation: "votes"
            referencedColumns: ["id"]
          },
        ]
      }
      votes: {
        Row: {
          closes_at: string
          cluster_id: string
          created_at: string
          id: string
          initiated_by: string
          name_suggestion: string | null
          result: Json | null
          status: Database["public"]["Enums"]["vote_status"]
          target_member_id: string | null
          type: Database["public"]["Enums"]["vote_type"]
        }
        Insert: {
          closes_at?: string
          cluster_id: string
          created_at?: string
          id?: string
          initiated_by: string
          name_suggestion?: string | null
          result?: Json | null
          status?: Database["public"]["Enums"]["vote_status"]
          target_member_id?: string | null
          type: Database["public"]["Enums"]["vote_type"]
        }
        Update: {
          closes_at?: string
          cluster_id?: string
          created_at?: string
          id?: string
          initiated_by?: string
          name_suggestion?: string | null
          result?: Json | null
          status?: Database["public"]["Enums"]["vote_status"]
          target_member_id?: string | null
          type?: Database["public"]["Enums"]["vote_type"]
        }
        Relationships: [
          {
            foreignKeyName: "votes_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_target_member_id_fkey"
            columns: ["target_member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      add_appeal_note: {
        Args: { p_appeal_id: string; p_note: string }
        Returns: undefined
      }
      add_moderation_case_note: {
        Args: { p_note: string; p_report_id: string }
        Returns: string
      }
      advance_round_on_invitation_void: {
        Args: { p_cluster_id: string; p_user_id: string }
        Returns: undefined
      }
      age_of: { Args: { p_dob: string }; Returns: number }
      app_url: { Args: never; Returns: string }
      apply_account_restriction: {
        Args: {
          p_expires_at?: string
          p_policy_code?: string
          p_reason: string
          p_report_id?: string
          p_status: Database["public"]["Enums"]["account_status"]
          p_user_id: string
        }
        Returns: undefined
      }
      assert_account_can_write: { Args: never; Returns: undefined }
      assert_can_manage_roles: { Args: never; Returns: undefined }
      assert_can_moderate: { Args: never; Returns: undefined }
      assert_post_report_actionable: {
        Args: { p_comment_id?: string; p_post_id?: string; p_report_id: string }
        Returns: undefined
      }
      assert_report_actionable: {
        Args: {
          p_message_id?: string
          p_report_id: string
          p_target_user_id?: string
        }
        Returns: undefined
      }
      assert_valid_policy_code: {
        Args: { p_policy_code: string }
        Returns: undefined
      }
      assign_appeal: {
        Args: { p_appeal_id: string; p_assignee: string; p_reason: string }
        Returns: undefined
      }
      assign_moderation_case: {
        Args: { p_assignee: string; p_reason: string; p_report_id: string }
        Returns: undefined
      }
      call_room_name: {
        Args: { p_call_id: string; p_cluster_id: string }
        Returns: string
      }
      caller_can_moderate: { Args: never; Returns: boolean }
      caller_is_blocked_with: { Args: { p_other: string }; Returns: boolean }
      can_manage_roles: { Args: { p_user_id?: string }; Returns: boolean }
      can_moderate: { Args: { p_user_id?: string }; Returns: boolean }
      cancel_created_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      cancel_meetup: { Args: { p_meetup_id: string }; Returns: undefined }
      check_in_meetup: { Args: { p_meetup_id: string }; Returns: undefined }
      check_intro_deadlines: { Args: never; Returns: undefined }
      check_rate_limit: {
        Args: { p_action: string; p_limit: number; p_window: string }
        Returns: undefined
      }
      check_rate_limit_for: {
        Args: {
          p_action: string
          p_limit: number
          p_user_id: string
          p_window: string
        }
        Returns: undefined
      }
      claim_appeal: { Args: { p_appeal_id: string }; Returns: undefined }
      claim_call_room_jobs: {
        Args: { p_limit?: number }
        Returns: {
          action: string
          created_at: string
          id: string
          room: string
          user_id: string
        }[]
      }
      claim_moderation_report: {
        Args: { p_report_id: string }
        Returns: undefined
      }
      claim_outbound_emails: {
        Args: { p_limit?: number }
        Returns: {
          id: string
          params: Json
          recipient_email: string
          template: Database["public"]["Enums"]["outbound_email_template"]
        }[]
      }
      claim_push_notifications: {
        Args: { p_limit?: number }
        Returns: {
          body: string
          channel: string
          data: Json
          expo_push_token: string
          id: string
          title: string
        }[]
      }
      clear_all_notifications: { Args: never; Returns: undefined }
      close_expired_votes: { Args: never; Returns: undefined }
      close_post_report_as_actioned: {
        Args: {
          p_comment_id?: string
          p_note: string
          p_post_id?: string
          p_report_id: string
        }
        Returns: undefined
      }
      close_report_as_actioned: {
        Args: {
          p_message_id?: string
          p_note: string
          p_report_id: string
          p_target_user_id?: string
        }
        Returns: undefined
      }
      close_single_vote: {
        Args: { p_early?: boolean; p_vote_id: string }
        Returns: boolean
      }
      cluster_unlocked: { Args: { p_cluster_id: string }; Returns: boolean }
      create_created_cluster: {
        Args: { p_invitee_ids: string[]; p_name: string }
        Returns: string
      }
      create_invitation: { Args: { p_round_id: string }; Returns: undefined }
      create_meetup: {
        Args: {
          p_cluster_id: string
          p_slots: Json
          p_voting_closes_at: string
          p_week_label?: string
        }
        Returns: string
      }
      create_post: {
        Args: {
          p_cluster_id: string
          p_content?: string
          p_gif_url?: string
          p_image_url?: string
          p_title?: string
        }
        Returns: string
      }
      create_post_comment: {
        Args: {
          p_content?: string
          p_gif_url?: string
          p_image_url?: string
          p_parent_comment_id?: string
          p_post_id: string
        }
        Returns: string
      }
      decide_appeal: {
        Args: {
          p_accept: boolean
          p_appeal_id: string
          p_decision_reason_code?: string
          p_internal_note?: string
          p_response: string
          p_second_review_confirmed?: boolean
        }
        Returns: undefined
      }
      decline_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      delete_message: { Args: { p_message_id: string }; Returns: string }
      delete_moderation_case_note: {
        Args: { p_note_id: string }
        Returns: undefined
      }
      delete_my_account: { Args: never; Returns: undefined }
      delete_post: { Args: { p_post_id: string }; Returns: undefined }
      delete_post_comment: {
        Args: { p_comment_id: string }
        Returns: undefined
      }
      detect_moderation_sla_breaches: { Args: never; Returns: number }
      edit_moderation_case_note: {
        Args: { p_note: string; p_note_id: string }
        Returns: undefined
      }
      edit_post: {
        Args: { p_content: string; p_post_id: string; p_title?: string }
        Returns: undefined
      }
      edit_post_comment: {
        Args: { p_comment_id: string; p_content: string }
        Returns: undefined
      }
      end_call: { Args: { p_call_id: string }; Returns: undefined }
      end_expired_calls: { Args: never; Returns: undefined }
      enqueue_email: {
        Args: {
          p_params?: Json
          p_template: Database["public"]["Enums"]["outbound_email_template"]
          p_user_id: string
        }
        Returns: undefined
      }
      escalate_moderation_case: {
        Args: { p_reason: string; p_report_id: string }
        Returns: undefined
      }
      escape_like_pattern: { Args: { p_input: string }; Returns: string }
      expire_invitations: { Args: never; Returns: undefined }
      expire_meetups: { Args: never; Returns: undefined }
      fn_candidate_eligible: {
        Args: {
          p_cluster_id: string
          p_exclude: string[]
          p_mode: Database["public"]["Enums"]["matching_mode"]
          p_user_id: string
        }
        Returns: boolean
      }
      fn_cooldown_interval: {
        Args: { p_mode: Database["public"]["Enums"]["matching_mode"] }
        Returns: string
      }
      fn_mode_label: {
        Args: {
          p_key: string
          p_mode: Database["public"]["Enums"]["matching_mode"]
        }
        Returns: string
      }
      fn_queue_key: {
        Args: {
          p_area: string
          p_country: string
          p_dob: string
          p_mode: Database["public"]["Enums"]["matching_mode"]
          p_radius: number
        }
        Returns: string
      }
      fn_quorum: { Args: { p_active: number }; Returns: number }
      get_account_moderation_history: {
        Args: { p_cursor?: Json; p_limit?: number; p_user_id: string }
        Returns: {
          appeal_id: string
          created_at: string
          entry_id: string
          kind: string
          report_id: string
          status: string
          summary: string
        }[]
      }
      get_admin_appeal: {
        Args: { p_appeal_id: string }
        Returns: {
          appealed_expires_at: string
          appealed_reason: string
          appealed_status: Database["public"]["Enums"]["account_status"]
          created_at: string
          current_account_status: Database["public"]["Enums"]["account_status"]
          current_restriction_expires_at: string
          current_restriction_reason: string
          decided_at: string
          details: string
          display_name: string
          id: string
          response: string
          status: Database["public"]["Enums"]["appeal_status"]
          user_id: string
        }[]
      }
      get_admin_appeal_v2: {
        Args: { p_appeal_id: string }
        Returns: {
          appealed_expires_at: string
          appealed_reason: string
          appealed_status: Database["public"]["Enums"]["account_status"]
          appellant: Json
          assigned_to: string
          assigned_to_display_name: string
          created_at: string
          decided_at: string
          decided_by: string
          decision_reason_code: string
          details: string
          display_name: string
          id: string
          internal_note: string
          original_action: Json
          original_report_id: string
          recent_reports: Json
          response: string
          review_due_at: string
          second_review_requested_at: string
          second_review_requested_by: string
          status: Database["public"]["Enums"]["appeal_status"]
          user_id: string
        }[]
      }
      get_admin_ops_health: {
        Args: never
        Returns: {
          appeals_overdue_open: number
          email_abandoned: number
          email_failed_24h: number
          email_queued: number
          email_stuck_sending: number
          last_email_pump_at: string
          last_push_pump_at: string
          last_sla_watch_at: string
          push_abandoned: number
          push_failed_24h: number
          push_queued: number
          push_stuck_sending: number
          reports_breached_open: number
        }[]
      }
      get_call_token_context: {
        Args: { p_call_id: string; p_user_id: string }
        Returns: {
          call_expires_at: string
          call_found: boolean
          call_status: string
          cluster_id: string
          cluster_status: string
          display_name: string
          is_active: boolean
          is_member: boolean
          is_participant: boolean
        }[]
      }
      get_candidate_profiles: {
        Args: { p_round_id: string }
        Returns: {
          avatar_thumb_url: string
          avatar_url: string
          display_name: string
          user_id: string
        }[]
      }
      get_cluster_activity: {
        Args: { p_limit?: number }
        Returns: {
          active_members: number
          cluster_id: string
          last_message_day: string
          messages_30d: number
          mode: Database["public"]["Enums"]["matching_mode"]
          name: string
        }[]
      }
      get_cluster_meetups: {
        Args: { p_cluster_id: string }
        Returns: {
          call_id: string | null
          cancelled_at: string | null
          cancelled_reason: string | null
          cluster_id: string
          completed_at: string | null
          confirmed_slot_id: string | null
          created_at: string
          created_by: string
          ends_at: string | null
          id: string
          reminder_15m_sent_at: string | null
          reminder_24h_sent_at: string | null
          started_at: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["meetup_status"]
          updated_at: string
          voting_closes_at: string
          week_label: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "meetups"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_clusters_by_mode: {
        Args: { p_mode: Database["public"]["Enums"]["matching_mode"] }
        Returns: {
          created_at: string
          id: string
          matching_mode: Database["public"]["Enums"]["matching_mode"]
          member_count: number
          mode_label: string
          name: string
          status: Database["public"]["Enums"]["cluster_status"]
        }[]
      }
      get_created_invite_detail: {
        Args: { p_invitation_id: string }
        Returns: {
          cluster_id: string
          cluster_name: string
          creator_id: string
          creator_name: string
          member_count: number
          members: Json
          pending_count: number
        }[]
      }
      get_created_pending_invites: {
        Args: { p_cluster_id: string }
        Returns: {
          avatar_thumb_url: string
          avatar_url: string
          created_at: string
          display_name: string
          expires_at: string
          invitation_id: string
          user_id: string
        }[]
      }
      get_eligible_comembers: {
        Args: never
        Returns: {
          avatar_thumb_url: string
          avatar_url: string
          display_name: string
          user_id: string
        }[]
      }
      get_intro_progress: {
        Args: { p_cluster_id: string }
        Returns: {
          display_name: string
          intro_completed_at: string
          user_id: string
        }[]
      }
      get_intro_questions: {
        Args: never
        Returns: {
          id: number
          position: number
          prompt: string
        }[]
      }
      get_local_compatible_count: {
        Args: { p_max?: number; p_min?: number; p_queue_key: string }
        Returns: number
      }
      get_meetup_state: { Args: { p_meetup_id: string }; Returns: Json }
      get_member_profiles: {
        Args: { p_cluster_id: string }
        Returns: {
          avatar_thumb_url: string
          avatar_url: string
          bio: string
          birth_year: number
          country_code: string
          current_status: string
          display_name: string
          id: string
          last_read_message_at: string
          manual_status: Database["public"]["Enums"]["profile_status"]
          onboarding_completed_at: string
          pronouns: string
          timezone: string
        }[]
      }
      get_message_reads: {
        Args: { p_message_id: string }
        Returns: {
          avatar_thumb_url: string
          avatar_url: string
          display_name: string
          id: string
          read_at: string
        }[]
      }
      get_metrics_overview: {
        Args: never
        Returns: {
          active_clusters: number
          avg_clusters_per_user: number
          daily_active_clusters: number
          data_through_day: string
          last_rollup_at: string
          messages_30d: number
          total_clusters: number
        }[]
      }
      get_mode_breakdown: {
        Args: never
        Returns: {
          active_clusters: number
          avg_messages_per_cluster: number
          avg_queue_depth: number
          clusters_formed: number
          max_oldest_wait_hours: number
          mode: Database["public"]["Enums"]["matching_mode"]
          queue_joins: number
        }[]
      }
      get_moderation_audit: {
        Args: {
          p_cursor_created_at?: string
          p_cursor_id?: string
          p_limit?: number
        }
        Returns: {
          action: Database["public"]["Enums"]["moderation_action_type"]
          actor_display_name: string
          actor_id: string
          created_at: string
          id: string
          message_id: string
          metadata: Json
          reason: string
          report_id: string
          target_display_name: string
          target_user_id: string
        }[]
      }
      get_moderation_audit_v2: {
        Args: { p_cursor?: Json; p_filters?: Json; p_limit?: number }
        Returns: {
          action: Database["public"]["Enums"]["moderation_action_type"]
          actor_display_name: string
          actor_id: string
          appeal_id: string
          comment_id: string
          created_at: string
          id: string
          message_id: string
          metadata: Json
          policy_code: string
          post_id: string
          reason: string
          report_id: string
          target_display_name: string
          target_user_id: string
        }[]
      }
      get_moderation_case_timeline: {
        Args: { p_report_id: string }
        Returns: {
          action: string
          actor_display_name: string
          actor_id: string
          body: string
          created_at: string
          entry_id: string
          kind: string
          metadata: Json
        }[]
      }
      get_moderation_case_v2: {
        Args: { p_report_id: string }
        Returns: {
          assigned_to: string
          assigned_to_display_name: string
          cluster_id: string
          cluster_name: string
          comment: Json
          comment_id: string
          created_at: string
          details: string
          due_at: string
          escalated_at: string
          escalated_by: string
          escalation_reason: string
          evidence: Json
          id: string
          last_activity_at: string
          message_id: string
          post: Json
          post_id: string
          prior_reports: number
          priority_score: number
          reason: Database["public"]["Enums"]["report_reason"]
          reporter: Json
          resolution_note: string
          reviewed_by: string
          severity: Database["public"]["Enums"]["moderation_severity"]
          status: Database["public"]["Enums"]["report_status"]
          target: Json
          target_kind: string
          target_user_id: string
          updated_at: string
        }[]
      }
      get_moderation_message: {
        Args: { p_report_id: string }
        Returns: {
          author_id: string
          content: string
          created_at: string
          image_url: string
          message_id: string
        }[]
      }
      get_moderation_queue: {
        Args: {
          p_assigned_to?: string
          p_cursor_created_at?: string
          p_cursor_id?: string
          p_limit?: number
          p_order?: string
          p_status?: Database["public"]["Enums"]["report_status"]
        }
        Returns: {
          assigned_to: string
          cluster_id: string
          cluster_name: string
          created_at: string
          details: string
          id: string
          message_id: string
          reason: Database["public"]["Enums"]["report_reason"]
          status: Database["public"]["Enums"]["report_status"]
          target_display_name: string
          target_user_id: string
        }[]
      }
      get_moderation_queue_v2: {
        Args: { p_cursor?: Json; p_filters?: Json; p_limit?: number }
        Returns: {
          assigned_to: string
          assigned_to_display_name: string
          cluster_id: string
          cluster_name: string
          comment_id: string
          created_at: string
          due_at: string
          duplicate_open_reports: number
          id: string
          last_activity_at: string
          message_id: string
          post_id: string
          prior_target_reports: number
          priority_score: number
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_display_name: string
          severity: Database["public"]["Enums"]["moderation_severity"]
          snippet: string
          status: Database["public"]["Enums"]["report_status"]
          target_display_name: string
          target_kind: string
          target_user_id: string
        }[]
      }
      get_moderation_report: {
        Args: { p_report_id: string }
        Returns: {
          assigned_to: string
          cluster_id: string
          cluster_name: string
          created_at: string
          details: string
          evidence: Json
          id: string
          message_id: string
          prior_reports: number
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_display_name: string
          reporter_id: string
          resolution_note: string
          reviewed_by: string
          status: Database["public"]["Enums"]["report_status"]
          target_display_name: string
          target_user_id: string
          updated_at: string
        }[]
      }
      get_my_access: {
        Args: never
        Returns: {
          account_status: Database["public"]["Enums"]["account_status"]
          available_session_roles: string[]
          capabilities: string[]
          onboarding_completed: boolean
          restriction_expires_at: string
          roles: string[]
          user_id: string
        }[]
      }
      get_my_appeal: {
        Args: never
        Returns: {
          appealed_expires_at: string
          appealed_reason: string
          appealed_status: Database["public"]["Enums"]["account_status"]
          created_at: string
          decided_at: string
          details: string
          id: string
          response: string
          status: Database["public"]["Enums"]["appeal_status"]
        }[]
      }
      get_my_blocks: {
        Args: never
        Returns: {
          avatar_url: string
          blocked_id: string
          display_name: string
        }[]
      }
      get_my_clusters: {
        Args: never
        Returns: {
          created_at: string
          created_by: string
          id: string
          introductions_completed_at: string
          introductions_deadline: string
          joined_at: string
          matching_mode: Database["public"]["Enums"]["matching_mode"]
          member_count: number
          mode_label: string
          name: string
          origin: string
          queue_key: string
          status: Database["public"]["Enums"]["cluster_status"]
          updated_at: string
        }[]
      }
      get_my_matching_status: {
        Args: never
        Returns: {
          cluster_id: string
          joined: boolean
          label: string
          mode: Database["public"]["Enums"]["matching_mode"]
          queue_key: string
          waiting: number
        }[]
      }
      get_my_mutes: {
        Args: never
        Returns: {
          avatar_thumb_url: string
          avatar_url: string
          display_name: string
          muted_user_id: string
        }[]
      }
      get_my_notifications: {
        Args: never
        Returns: {
          body: string
          cluster_id: string
          created_at: string
          id: string
          payload: Json
          read_at: string
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }[]
      }
      get_my_queue_keys: {
        Args: never
        Returns: {
          mode: Database["public"]["Enums"]["matching_mode"]
          queue_key: string
          waiting: number
        }[]
      }
      get_my_reports: {
        Args: never
        Returns: {
          cluster_id: string
          created_at: string
          details: string
          id: string
          reason: Database["public"]["Enums"]["report_reason"]
          status: Database["public"]["Enums"]["report_status"]
          target_user_id: string
        }[]
      }
      get_my_reports_v2: {
        Args: never
        Returns: {
          cluster_id: string
          cluster_name: string
          created_at: string
          details: string
          id: string
          reason: Database["public"]["Enums"]["report_reason"]
          status: Database["public"]["Enums"]["report_status"]
          target_display_name: string
          target_kind: string
        }[]
      }
      get_my_storage_objects: {
        Args: never
        Returns: {
          bucket: string
          path: string
        }[]
      }
      get_open_mix_compatible_count: {
        Args: { p_max?: number; p_min?: number; p_queue_key: string }
        Returns: number
      }
      get_pending_invitations: {
        Args: never
        Returns: {
          cluster_id: string
          cluster_name: string
          created_at: string
          expires_at: string
          id: string
          inviter_id: string
          inviter_name: string
          mode_label: string
          origin: string
        }[]
      }
      get_post_counts: {
        Args: { p_cluster_id: string }
        Returns: {
          comments_count: number
          likes_count: number
          post_id: string
        }[]
      }
      get_post_counts_many: {
        Args: { p_cluster_ids: string[] }
        Returns: {
          comments_count: number
          likes_count: number
          post_id: string
        }[]
      }
      get_public_cluster_counts: {
        Args: never
        Returns: {
          cluster_count: number
          mode: Database["public"]["Enums"]["matching_mode"]
        }[]
      }
      get_queue_count: {
        Args: {
          p_mode: Database["public"]["Enums"]["matching_mode"]
          p_queue_key: string
        }
        Returns: number
      }
      get_replacement_round: {
        Args: { p_cluster_id: string }
        Returns: {
          attempts: number
          candidate_pool: string[]
          closed_reason: string
          cluster_id: string
          created_at: string
          declined_user_ids: string[]
          id: string
          invited_user_id: string
          mode: Database["public"]["Enums"]["matching_mode"]
          select_candidate_vote_id: string
          status: Database["public"]["Enums"]["replacement_status"]
          updated_at: string
        }[]
      }
      get_retention: {
        Args: never
        Returns: {
          cohort_days: number
          formed: number
          rate: number
          retained: number
        }[]
      }
      get_signal_reply_counts: {
        Args: { p_cluster_id: string }
        Returns: {
          reply_count: number
          signal_id: string
        }[]
      }
      get_staff_account_detail: {
        Args: { p_user_id: string }
        Returns: {
          account_created_at: string
          account_status: Database["public"]["Enums"]["account_status"]
          appeals_count: number
          cluster_names: string[]
          display_name: string
          email: string
          enforcement_count: number
          open_reports_against: number
          reports_filed: number
          restriction_expires_at: string
          restriction_reason: string
          roles: string[]
          total_reports_against: number
          user_id: string
        }[]
      }
      get_staff_moderation_summary: {
        Args: never
        Returns: {
          actioned_7d_count: number
          appeals_submitted_count: number
          assigned_to_me_count: number
          breached_open_count: number
          dismissed_7d_count: number
          oldest_pending_at: string
          pending_count: number
          reports_by_reason: Json
          reviewing_count: number
          unassigned_open_count: number
          urgent_open_count: number
        }[]
      }
      get_staff_unread_counts: {
        Args: never
        Returns: {
          appeals: number
          reports: number
        }[]
      }
      get_storage_objects_for_account: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          bucket: string
          path: string
        }[]
      }
      get_unread_chat_counts: {
        Args: never
        Returns: {
          cluster_id: string
          unread_count: number
        }[]
      }
      get_unread_notification_count: { Args: never; Returns: number }
      get_user_id_by_email: { Args: { p_email: string }; Returns: string }
      get_vote_counts: {
        Args: { p_cluster_id: string }
        Returns: {
          cast_count: number
          my_choice: string
          vote_id: string
        }[]
      }
      grant_platform_role: {
        Args: {
          p_reason: string
          p_role: Database["public"]["Enums"]["platform_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      has_platform_role: {
        Args: {
          p_role: Database["public"]["Enums"]["platform_role"]
          p_user_id: string
        }
        Returns: boolean
      }
      has_verified_totp_factor: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      hide_message: {
        Args: { p_message_id: string; p_reason: string; p_report_id?: string }
        Returns: undefined
      }
      hide_post: {
        Args: { p_post_id: string; p_reason: string; p_report_id?: string }
        Returns: undefined
      }
      hide_post_comment: {
        Args: { p_comment_id: string; p_reason: string; p_report_id?: string }
        Returns: undefined
      }
      invite_to_created_cluster: {
        Args: { p_cluster_id: string; p_invitee_id: string }
        Returns: undefined
      }
      is_account_active: { Args: { p_user_id?: string }; Returns: boolean }
      is_account_active_internal: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      is_active_member: { Args: { p_cluster_id: string }; Returns: boolean }
      is_allowed_gif_url: { Args: { p_url: string }; Returns: boolean }
      is_blocked: { Args: { a: string; b: string }; Returns: boolean }
      is_mentioned: {
        Args: { p_content: string; p_display_name: string }
        Returns: boolean
      }
      is_mentioned_everyone: { Args: { p_content: string }; Returns: boolean }
      issue_warning: {
        Args: {
          p_policy_code?: string
          p_reason: string
          p_report_id?: string
          p_user_id: string
        }
        Returns: undefined
      }
      join_call: { Args: { p_call_id: string }; Returns: string }
      join_queue: {
        Args: {
          p_mode: Database["public"]["Enums"]["matching_mode"]
          p_radius_km?: number
        }
        Returns: {
          queue_key: string
          waiting: number
        }[]
      }
      last_cron_success_at: { Args: { p_jobname: string }; Returns: string }
      leave_call: { Args: { p_call_id: string }; Returns: undefined }
      leave_cluster: { Args: { p_cluster_id: string }; Returns: undefined }
      leave_local_queue: { Args: never; Returns: undefined }
      leave_queue: {
        Args: { p_mode: Database["public"]["Enums"]["matching_mode"] }
        Returns: undefined
      }
      lift_account_restriction: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      lift_expired_suspensions: { Args: never; Returns: undefined }
      list_appeals_page: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_order?: string
          p_status?: Database["public"]["Enums"]["appeal_status"]
        }
        Returns: {
          appealed_reason: string
          appealed_status: Database["public"]["Enums"]["account_status"]
          created_at: string
          decided_at: string
          details: string
          display_name: string
          id: string
          response: string
          status: Database["public"]["Enums"]["appeal_status"]
          user_id: string
        }[]
      }
      list_appeals_page_v2: {
        Args: { p_cursor?: Json; p_filters?: Json; p_limit?: number }
        Returns: {
          appealed_status: Database["public"]["Enums"]["account_status"]
          assigned_to: string
          assigned_to_display_name: string
          created_at: string
          decided_at: string
          display_name: string
          id: string
          review_due_at: string
          snippet: string
          status: Database["public"]["Enums"]["appeal_status"]
          user_id: string
        }[]
      }
      list_moderation_policies: {
        Args: never
        Returns: {
          category_code: string
          category_title: string
          default_severity: Database["public"]["Enums"]["moderation_severity"]
          internal_guidance: string
          recommended_action: string
          template_code: string
          template_title: string
          user_notice: string
        }[]
      }
      list_platform_roles: {
        Args: {
          p_include_revoked?: boolean
          p_role?: Database["public"]["Enums"]["platform_role"]
        }
        Returns: {
          display_name: string
          email: string
          grant_reason: string
          granted_at: string
          granted_by: string
          id: string
          revoked_at: string
          revoked_by: string
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }[]
      }
      list_platform_roles_page: {
        Args: {
          p_include_revoked?: boolean
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_role?: Database["public"]["Enums"]["platform_role"]
        }
        Returns: {
          display_name: string
          email: string
          grant_reason: string
          granted_at: string
          granted_by: string
          id: string
          revoked_at: string
          revoked_by: string
          role: Database["public"]["Enums"]["platform_role"]
          total_count: number
          user_id: string
        }[]
      }
      local_age_compatible: {
        Args: {
          p_other_age: number
          p_other_max: number
          p_other_min: number
          p_seeker_age: number
          p_seeker_max: number
          p_seeker_min: number
        }
        Returns: boolean
      }
      mark_all_read: { Args: never; Returns: undefined }
      mark_call_room_job: {
        Args: { p_error?: string; p_id: string; p_status: string }
        Returns: undefined
      }
      mark_cluster_read: { Args: { p_cluster_id: string }; Returns: undefined }
      mark_outbound_email: {
        Args: { p_error?: string; p_id: string; p_status: string }
        Returns: undefined
      }
      mark_push_notification: {
        Args: { p_error?: string; p_id: string; p_status: string }
        Returns: undefined
      }
      mark_staff_notifications_read: {
        Args: { p_type: Database["public"]["Enums"]["notification_type"] }
        Returns: undefined
      }
      maybe_form_cluster: {
        Args: {
          p_mode: Database["public"]["Enums"]["matching_mode"]
          p_queue_key: string
        }
        Returns: undefined
      }
      meetup_quorum: { Args: never; Returns: number }
      moderation_priority_for_severity: {
        Args: { p_severity: Database["public"]["Enums"]["moderation_severity"] }
        Returns: number
      }
      moderation_severity_for_reason: {
        Args: { p_reason: Database["public"]["Enums"]["report_reason"] }
        Returns: Database["public"]["Enums"]["moderation_severity"]
      }
      moderation_sla_for_severity: {
        Args: { p_severity: Database["public"]["Enums"]["moderation_severity"] }
        Returns: string
      }
      notification_allowed: {
        Args: {
          p_cluster_id: string
          p_pref: Database["public"]["Tables"]["notification_prefs"]["Row"]
          p_type: Database["public"]["Enums"]["notification_type"]
        }
        Returns: boolean
      }
      notify_staff: {
        Args: {
          p_admin_only?: boolean
          p_body: string
          p_cluster_id: string
          p_exclude_user_id?: string
          p_payload?: Json
          p_title: string
          p_type: Database["public"]["Enums"]["notification_type"]
        }
        Returns: undefined
      }
      progress_replacements: { Args: never; Returns: undefined }
      prune_cron_history: { Args: never; Returns: undefined }
      prune_finished_outbox: { Args: never; Returns: undefined }
      prune_old_message_reads: { Args: never; Returns: undefined }
      prune_stale_notifications: { Args: never; Returns: undefined }
      pump_call_room_jobs: { Args: never; Returns: undefined }
      pump_meetup_reminders: { Args: never; Returns: undefined }
      pump_outbound_emails: { Args: never; Returns: undefined }
      pump_push_notifications: { Args: never; Returns: undefined }
      push_burst_body: { Args: { p_lines: Json }; Returns: string }
      push_burst_lines: {
        Args: { p_line: string; p_lines: Json }
        Returns: Json
      }
      push_muted: {
        Args: {
          p_pref: Database["public"]["Tables"]["notification_prefs"]["Row"]
        }
        Returns: boolean
      }
      raise_signal: {
        Args: { p_cluster_id: string; p_prompt: string }
        Returns: string
      }
      recover_stuck_push_sending: { Args: never; Returns: undefined }
      recover_stuck_sending: { Args: never; Returns: undefined }
      register_push_token: {
        Args: { p_expo_push_token: string }
        Returns: undefined
      }
      release_appeal: { Args: { p_appeal_id: string }; Returns: undefined }
      release_call_seat: {
        Args: {
          p_call_id: string
          p_session_sid?: string
          p_session_started_at: string
          p_user_id: string
        }
        Returns: boolean
      }
      release_moderation_report: {
        Args: { p_report_id: string }
        Returns: undefined
      }
      release_user_call_seats: {
        Args: { p_cluster_id?: string; p_user_id: string }
        Returns: undefined
      }
      reopen_report_as_reviewing: {
        Args: { p_note?: string; p_report_id: string }
        Returns: undefined
      }
      reply_signal: {
        Args: { p_content: string; p_signal_id: string }
        Returns: undefined
      }
      report_member: {
        Args: {
          p_cluster_id: string
          p_details?: string
          p_message_id?: string
          p_reason: Database["public"]["Enums"]["report_reason"]
          p_target_user_id: string
        }
        Returns: string
      }
      report_post: {
        Args: {
          p_cluster_id: string
          p_details?: string
          p_post_id: string
          p_reason: Database["public"]["Enums"]["report_reason"]
        }
        Returns: string
      }
      report_post_comment: {
        Args: {
          p_cluster_id: string
          p_comment_id: string
          p_details?: string
          p_reason: Database["public"]["Enums"]["report_reason"]
        }
        Returns: string
      }
      request_appeal_second_review: {
        Args: { p_appeal_id: string }
        Returns: undefined
      }
      resolve_moderation_report: {
        Args: {
          p_action?: Json
          p_note?: string
          p_report_id: string
          p_status: Database["public"]["Enums"]["report_status"]
        }
        Returns: undefined
      }
      restore_message: {
        Args: { p_message_id: string; p_reason: string; p_report_id?: string }
        Returns: undefined
      }
      restore_post: {
        Args: { p_post_id: string; p_reason: string; p_report_id?: string }
        Returns: undefined
      }
      restore_post_comment: {
        Args: { p_comment_id: string; p_reason: string; p_report_id?: string }
        Returns: undefined
      }
      retake_call_seat: {
        Args: { p_call_id: string; p_livekit_sid: string }
        Returns: string
      }
      revoke_platform_role: {
        Args: {
          p_reason: string
          p_role: Database["public"]["Enums"]["platform_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      rollup_daily_metrics: { Args: { p_day?: string }; Returns: undefined }
      rsvp_meetup: {
        Args: { p_meetup_id: string; p_status: string }
        Returns: undefined
      }
      search_accounts: {
        Args: { p_query: string }
        Returns: {
          display_name: string
          email: string
          user_id: string
        }[]
      }
      search_accounts_v2: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          account_status: Database["public"]["Enums"]["account_status"]
          display_name: string
          email: string
          roles: string[]
          user_id: string
        }[]
      }
      send_message: {
        Args: {
          p_audio_duration_sec?: number
          p_audio_mime?: string
          p_audio_url?: string
          p_audio_waveform?: Json
          p_cluster_id: string
          p_content?: string
          p_image_url?: string
          p_reply_to_id?: string
        }
        Returns: string
      }
      set_local_age_prefs: {
        Args: { p_max?: number; p_min?: number }
        Returns: undefined
      }
      set_local_area: {
        Args: { p_area: string; p_country_code?: string }
        Returns: undefined
      }
      set_moderation_case_severity: {
        Args: {
          p_reason: string
          p_report_id: string
          p_severity: Database["public"]["Enums"]["moderation_severity"]
        }
        Returns: undefined
      }
      set_open_mix_age_prefs: {
        Args: { p_max?: number; p_min?: number }
        Returns: undefined
      }
      set_signal_status: {
        Args: {
          p_signal_id: string
          p_status: Database["public"]["Enums"]["signal_status"]
        }
        Returns: undefined
      }
      source_candidates: {
        Args: { p_round_id: string; p_system_user: string }
        Returns: undefined
      }
      start_call: { Args: { p_cluster_id: string }; Returns: string }
      start_name_vote: {
        Args: { p_cluster_id: string; p_name: string }
        Returns: string
      }
      start_replace_vote: {
        Args: { p_cluster_id: string; p_target_member_id: string }
        Returns: string
      }
      start_replacement: { Args: { p_cluster_id: string }; Returns: string }
      submit_appeal: { Args: { p_details: string }; Returns: string }
      submit_intro_answers: {
        Args: { p_answers: Json; p_cluster_id: string }
        Returns: undefined
      }
      submit_meetup_feedback: {
        Args: { p_meet_again?: string; p_meetup_id: string; p_rating: string }
        Returns: undefined
      }
      toggle_comment_like: {
        Args: { p_comment_id: string }
        Returns: undefined
      }
      toggle_message_reaction: {
        Args: { p_emoji: string; p_message_id: string }
        Returns: undefined
      }
      toggle_post_like: { Args: { p_post_id: string }; Returns: undefined }
      unregister_push_token: {
        Args: { p_expo_push_token: string }
        Returns: undefined
      }
      vote_meetup_slot: {
        Args: { p_meetup_id: string; p_slot_id: string }
        Returns: undefined
      }
      vote_on: {
        Args: { p_choice: string; p_vote_id: string }
        Returns: undefined
      }
      wake_call_room_worker: { Args: never; Returns: undefined }
      wake_push_worker: { Args: never; Returns: undefined }
    }
    Enums: {
      account_status: "active" | "suspended" | "banned"
      appeal_status: "submitted" | "resolved"
      cluster_status: "introductions" | "active" | "archived"
      image_moderation_status: "pending" | "approved" | "rejected"
      invitation_status: "pending" | "accepted" | "declined" | "expired"
      matching_mode:
        | "exact_birthdate"
        | "birth_year_month"
        | "birth_month"
        | "birth_year"
        | "local"
        | "open_mix"
        | "generation"
      meetup_status:
        | "proposed"
        | "voting"
        | "confirmed"
        | "starting"
        | "active"
        | "completed"
        | "cancelled"
      moderation_action_type:
        | "report_claimed"
        | "report_released"
        | "report_dismissed"
        | "report_actioned"
        | "warning_issued"
        | "message_hidden"
        | "message_restored"
        | "suspension_applied"
        | "suspension_lifted"
        | "ban_applied"
        | "ban_lifted"
        | "role_granted"
        | "role_revoked"
        | "appeal_decided"
        | "post_hidden"
        | "post_restored"
        | "post_comment_hidden"
        | "post_comment_restored"
        | "note_added"
        | "case_assigned"
        | "case_escalated"
        | "severity_changed"
        | "appeal_claimed"
        | "appeal_released"
        | "appeal_assigned"
        | "appeal_note_added"
        | "appeal_second_review_requested"
      moderation_severity: "low" | "medium" | "high" | "urgent"
      notification_type:
        | "message"
        | "mention"
        | "reaction"
        | "vote_started"
        | "vote_result"
        | "cluster_formed"
        | "invitation_received"
        | "signal_new"
        | "replacement"
        | "unlocked"
        | "queue_update"
        | "moderation_notice"
        | "post_comment"
        | "post_like"
        | "report_new"
        | "appeal_new"
        | "meetup_invite"
        | "meetup_confirmed"
        | "meetup_reminder_24h"
        | "meetup_reminder_15m"
        | "meetup_starting"
        | "signal_reply"
        | "signal_status"
        | "incoming_call"
      outbound_email_template:
        | "message-hidden"
        | "warning-issued"
        | "account-suspended"
        | "account-banned"
        | "restriction-lifted"
        | "report-received"
        | "report-resolved"
        | "appeal-received"
        | "appeal-resolved"
        | "cluster-formed"
      platform_role: "moderator" | "admin"
      profile_status: "online" | "away" | "busy" | "invisible"
      replacement_status:
        | "selecting_candidates"
        | "voting"
        | "inviting"
        | "filled"
        | "closed"
      report_reason:
        | "harassment"
        | "hate_speech"
        | "spam"
        | "inappropriate_content"
        | "other"
      report_status: "pending" | "reviewing" | "actioned" | "dismissed"
      signal_status: "open" | "in_progress" | "resolved"
      vote_status: "open" | "closed"
      vote_type: "replace_member" | "change_name" | "select_candidate"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      account_status: ["active", "suspended", "banned"],
      appeal_status: ["submitted", "resolved"],
      cluster_status: ["introductions", "active", "archived"],
      image_moderation_status: ["pending", "approved", "rejected"],
      invitation_status: ["pending", "accepted", "declined", "expired"],
      matching_mode: [
        "exact_birthdate",
        "birth_year_month",
        "birth_month",
        "birth_year",
        "local",
        "open_mix",
        "generation",
      ],
      meetup_status: [
        "proposed",
        "voting",
        "confirmed",
        "starting",
        "active",
        "completed",
        "cancelled",
      ],
      moderation_action_type: [
        "report_claimed",
        "report_released",
        "report_dismissed",
        "report_actioned",
        "warning_issued",
        "message_hidden",
        "message_restored",
        "suspension_applied",
        "suspension_lifted",
        "ban_applied",
        "ban_lifted",
        "role_granted",
        "role_revoked",
        "appeal_decided",
        "post_hidden",
        "post_restored",
        "post_comment_hidden",
        "post_comment_restored",
        "note_added",
        "case_assigned",
        "case_escalated",
        "severity_changed",
        "appeal_claimed",
        "appeal_released",
        "appeal_assigned",
        "appeal_note_added",
        "appeal_second_review_requested",
      ],
      moderation_severity: ["low", "medium", "high", "urgent"],
      notification_type: [
        "message",
        "mention",
        "reaction",
        "vote_started",
        "vote_result",
        "cluster_formed",
        "invitation_received",
        "signal_new",
        "replacement",
        "unlocked",
        "queue_update",
        "moderation_notice",
        "post_comment",
        "post_like",
        "report_new",
        "appeal_new",
        "meetup_invite",
        "meetup_confirmed",
        "meetup_reminder_24h",
        "meetup_reminder_15m",
        "meetup_starting",
        "signal_reply",
        "signal_status",
        "incoming_call",
      ],
      outbound_email_template: [
        "message-hidden",
        "warning-issued",
        "account-suspended",
        "account-banned",
        "restriction-lifted",
        "report-received",
        "report-resolved",
        "appeal-received",
        "appeal-resolved",
        "cluster-formed",
      ],
      platform_role: ["moderator", "admin"],
      profile_status: ["online", "away", "busy", "invisible"],
      replacement_status: [
        "selecting_candidates",
        "voting",
        "inviting",
        "filled",
        "closed",
      ],
      report_reason: [
        "harassment",
        "hate_speech",
        "spam",
        "inappropriate_content",
        "other",
      ],
      report_status: ["pending", "reviewing", "actioned", "dismissed"],
      signal_status: ["open", "in_progress", "resolved"],
      vote_status: ["open", "closed"],
      vote_type: ["replace_member", "change_name", "select_candidate"],
    },
  },
} as const

