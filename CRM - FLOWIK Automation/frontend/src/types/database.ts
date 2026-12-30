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
      achievements: {
        Row: {
          badge_key: string
          id: string
          metadata: NonNullable<Json>
          unlocked_at: string
          user_id: string
          workspace_id: string
          xp_bonus: number
        }
        ComputedFields: never
        Insert: {
          badge_key: string
          id?: string
          metadata?: NonNullable<Json>
          unlocked_at?: string
          user_id: string
          workspace_id: string
          xp_bonus?: number
        }
        Update: {
          badge_key?: string
          id?: string
          metadata?: NonNullable<Json>
          unlocked_at?: string
          user_id?: string
          workspace_id?: string
          xp_bonus?: number
        }
        Relationships: [
          {
            foreignKeyName: "achievements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "achievements_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      activities: {
        Row: {
          activity_type: string
          completed: boolean
          completed_at: string | null
          contact_id: string | null
          created_at: string
          description: string
          due_at: string | null
          id: string
          lead_id: string | null
          motivo_ia: string | null
          organization_id: string
          pergunta_lead: string | null
          resolvido_em: string | null
          tenant_id: string | null
          title: string | null
          transbordo_tipo: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          completed?: boolean
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          description: string
          due_at?: string | null
          id?: string
          lead_id?: string | null
          motivo_ia?: string | null
          organization_id: string
          pergunta_lead?: string | null
          resolvido_em?: string | null
          tenant_id?: string | null
          title?: string | null
          transbordo_tipo?: string | null
          user_id?: string | null
        }
        Update: {
          activity_type?: string
          completed?: boolean
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string
          due_at?: string | null
          id?: string
          lead_id?: string | null
          motivo_ia?: string | null
          organization_id?: string
          pergunta_lead?: string | null
          resolvido_em?: string | null
          tenant_id?: string | null
          title?: string | null
          transbordo_tipo?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_knowledge: {
        Row: {
          agent_id: string
          conteudo: string
          criado_em: string
          id: string
          tenant_id: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          conteudo: string
          criado_em?: string
          id?: string
          tenant_id: string
          titulo: string
        }
        Update: {
          agent_id?: string
          conteudo?: string
          criado_em?: string
          id?: string
          tenant_id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_knowledge_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "ai_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_knowledge_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_skills: {
        Row: {
          agent_id: string
          criado_em: string
          descricao: string
          id: string
          nome: string
          tenant_id: string
          webhook_url: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          criado_em?: string
          descricao?: string
          id?: string
          nome: string
          tenant_id: string
          webhook_url?: string | null
        }
        Update: {
          agent_id?: string
          criado_em?: string
          descricao?: string
          id?: string
          nome?: string
          tenant_id?: string
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_skills_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "ai_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_skills_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_agents: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          delay_resposta_segundos: number
          empresa_info: NonNullable<Json>
          faq: NonNullable<Json>
          horarios: NonNullable<Json>
          id: string
          integracoes_config: NonNullable<Json>
          mensagens_picadas: boolean
          nome: string
          objecoes: NonNullable<Json>
          personalidade: string
          planilhas_conhecimento: NonNullable<Json>
          prompt: string
          tenant_id: string
          tipo: string
          transferir_apos_minutos: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          delay_resposta_segundos?: number
          empresa_info?: NonNullable<Json>
          faq?: NonNullable<Json>
          horarios?: NonNullable<Json>
          id?: string
          integracoes_config?: NonNullable<Json>
          mensagens_picadas?: boolean
          nome?: string
          objecoes?: NonNullable<Json>
          personalidade?: string
          planilhas_conhecimento?: NonNullable<Json>
          prompt?: string
          tenant_id: string
          tipo: string
          transferir_apos_minutos?: number
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          delay_resposta_segundos?: number
          empresa_info?: NonNullable<Json>
          faq?: NonNullable<Json>
          horarios?: NonNullable<Json>
          id?: string
          integracoes_config?: NonNullable<Json>
          mensagens_picadas?: boolean
          nome?: string
          objecoes?: NonNullable<Json>
          personalidade?: string
          planilhas_conhecimento?: NonNullable<Json>
          prompt?: string
          tenant_id?: string
          tipo?: string
          transferir_apos_minutos?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_agents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_chat_messages: {
        Row: {
          actions_taken: NonNullable<Json>
          char_count: number
          conteudo: string
          criado_em: string
          id: string
          role: string
          tenant_id: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actions_taken?: NonNullable<Json>
          char_count?: number
          conteudo: string
          criado_em?: string
          id?: string
          role: string
          tenant_id: string
          thread_id: string
          user_id: string
        }
        Update: {
          actions_taken?: NonNullable<Json>
          char_count?: number
          conteudo?: string
          criado_em?: string
          id?: string
          role?: string
          tenant_id?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_chat_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_chat_threads: {
        Row: {
          atualizado_em: string
          criado_em: string
          id: string
          tenant_id: string
          titulo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          tenant_id: string
          titulo?: string
          user_id: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          tenant_id?: string
          titulo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_chat_threads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_rate_limits: {
        Row: {
          atualizado_em: string
          hour_count: number
          hour_window: string
          in_flight_until: string | null
          minute_count: number
          minute_window: string
          scope_key: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          hour_count?: number
          hour_window?: string
          in_flight_until?: string | null
          minute_count?: number
          minute_window?: string
          scope_key: string
        }
        Update: {
          atualizado_em?: string
          hour_count?: number
          hour_window?: string
          in_flight_until?: string | null
          minute_count?: number
          minute_window?: string
          scope_key?: string
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          quantity: number
          usage_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          quantity?: number
          usage_type: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          quantity?: number
          usage_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_weekly: {
        Row: {
          atualizado_em: string
          chars_used: number
          requests_count: number
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          chars_used?: number
          requests_count?: number
          user_id: string
          week_start: string
        }
        Update: {
          atualizado_em?: string
          chars_used?: number
          requests_count?: number
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      app_pages: {
        Row: {
          beneficios: NonNullable<Json>
          descricao: string | null
          nome: string
          ordem: number
          slug: string
          titulo_bloqueio: string | null
          trial_liberado: boolean
        }
        ComputedFields: never
        Insert: {
          beneficios?: NonNullable<Json>
          descricao?: string | null
          nome: string
          ordem?: number
          slug: string
          titulo_bloqueio?: string | null
          trial_liberado?: boolean
        }
        Update: {
          beneficios?: NonNullable<Json>
          descricao?: string | null
          nome?: string
          ordem?: number
          slug?: string
          titulo_bloqueio?: string | null
          trial_liberado?: boolean
        }
        Relationships: []
      }
      appointments: {
        Row: {
          atualizado_em: string
          contact_id: string | null
          criado_em: string
          descricao: string | null
          fim: string
          google_event_id: string | null
          id: string
          inicio: string
          origem: string
          status: Database["public"]["Enums"]["agenda_status"]
          tenant_id: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          contact_id?: string | null
          criado_em?: string
          descricao?: string | null
          fim: string
          google_event_id?: string | null
          id?: string
          inicio: string
          origem?: string
          status?: Database["public"]["Enums"]["agenda_status"]
          tenant_id: string
          titulo: string
        }
        Update: {
          atualizado_em?: string
          contact_id?: string | null
          criado_em?: string
          descricao?: string | null
          fim?: string
          google_event_id?: string | null
          id?: string
          inicio?: string
          origem?: string
          status?: Database["public"]["Enums"]["agenda_status"]
          tenant_id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_contact_id_tenant_id_fkey"
            columns: ["contact_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          acao: string
          criado_em: string
          detalhes: NonNullable<Json>
          id: string
          registro_id: string | null
          tabela: string
          tenant_id: string
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          criado_em?: string
          detalhes?: NonNullable<Json>
          id?: string
          registro_id?: string | null
          tabela: string
          tenant_id: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          acao?: string
          criado_em?: string
          detalhes?: NonNullable<Json>
          id?: string
          registro_id?: string | null
          tabela?: string
          tenant_id?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_flows: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          definicao: NonNullable<Json>
          descricao: string | null
          execucoes_total: number
          gatilho: string
          id: string
          nome: string
          tenant_id: string
          ultima_execucao_em: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          definicao?: NonNullable<Json>
          descricao?: string | null
          execucoes_total?: number
          gatilho?: string
          id?: string
          nome: string
          tenant_id: string
          ultima_execucao_em?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          definicao?: NonNullable<Json>
          descricao?: string | null
          execucoes_total?: number
          gatilho?: string
          id?: string
          nome?: string
          tenant_id?: string
          ultima_execucao_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_flows_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_idempotency_keys: {
        Row: {
          created_at: string
          error_message: string | null
          external_ref: string | null
          id: string
          idempotency_key: string
          locked_until: string
          status: string
          tenant_id: string
          updated_at: string
          workflow_code: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          external_ref?: string | null
          id?: string
          idempotency_key: string
          locked_until?: string
          status?: string
          tenant_id: string
          updated_at?: string
          workflow_code: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          external_ref?: string | null
          id?: string
          idempotency_key?: string
          locked_until?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          workflow_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_idempotency_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_events: {
        Row: {
          erro: string | null
          event_id: string
          id: string
          organization_id: string | null
          payload: NonNullable<Json>
          processado_em: string | null
          provider: string
          recebido_em: string
          status: string
          tenant_id: string | null
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          erro?: string | null
          event_id: string
          id?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          processado_em?: string | null
          provider: string
          recebido_em?: string
          status?: string
          tenant_id?: string | null
          tipo?: string | null
        }
        Update: {
          erro?: string | null
          event_id?: string
          id?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          processado_em?: string | null
          provider?: string
          recebido_em?: string
          status?: string
          tenant_id?: string | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      business_hours: {
        Row: {
          ai_handles_out_of_hours: boolean
          atualizado_em: string
          criado_em: string
          holidays: NonNullable<Json>
          id: string
          out_of_hours_message: string
          schedule: NonNullable<Json>
          tenant_id: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          ai_handles_out_of_hours?: boolean
          atualizado_em?: string
          criado_em?: string
          holidays?: NonNullable<Json>
          id?: string
          out_of_hours_message?: string
          schedule?: NonNullable<Json>
          tenant_id: string
          timezone?: string
        }
        Update: {
          ai_handles_out_of_hours?: boolean
          atualizado_em?: string
          criado_em?: string
          holidays?: NonNullable<Json>
          id?: string
          out_of_hours_message?: string
          schedule?: NonNullable<Json>
          tenant_id?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_hours_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_integrations: {
        Row: {
          channel: string
          created_at: string
          created_by: string | null
          display_name: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          last_tested_at: string | null
          organization_id: string
          public_config: NonNullable<Json>
          secrets_encrypted: string | null
          secrets_masked: NonNullable<Json>
          status: string
          sync_enabled: boolean
          tenant_id: string | null
          updated_at: string
          updated_by: string | null
          webhook_token: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          created_by?: string | null
          display_name: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          last_tested_at?: string | null
          organization_id: string
          public_config?: NonNullable<Json>
          secrets_encrypted?: string | null
          secrets_masked?: NonNullable<Json>
          status?: string
          sync_enabled?: boolean
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
          webhook_token?: string
        }
        Update: {
          channel?: string
          created_at?: string
          created_by?: string | null
          display_name?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          last_tested_at?: string | null
          organization_id?: string
          public_config?: NonNullable<Json>
          secrets_encrypted?: string | null
          secrets_masked?: NonNullable<Json>
          status?: string
          sync_enabled?: boolean
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
          webhook_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_integrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_integrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_webhook_events: {
        Row: {
          channel: string
          created_at: string
          error_message: string | null
          event_type: string
          external_event_id: string | null
          id: string
          integration_id: string | null
          lead_id: string | null
          organization_id: string
          payload_summary: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          error_message?: string | null
          event_type: string
          external_event_id?: string | null
          id?: string
          integration_id?: string | null
          lead_id?: string | null
          organization_id: string
          payload_summary?: NonNullable<Json>
          status: string
        }
        Update: {
          channel?: string
          created_at?: string
          error_message?: string | null
          event_type?: string
          external_event_id?: string | null
          id?: string
          integration_id?: string | null
          lead_id?: string | null
          organization_id?: string
          payload_summary?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_webhook_events_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: false
            referencedRelation: "channel_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_webhook_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          arquivado: boolean
          arquivado_em: string | null
          assigned_team_id: string | null
          assigned_user_id: string | null
          atualizado_em: string
          avatar_url: string | null
          canal: string | null
          chat_id: string
          comprou: boolean
          criado_em: string
          custo: number | null
          empresa: string | null
          ia_pausada: boolean
          id: string
          intent_summary: string | null
          lead_temperature: string | null
          nao_lidas: number
          nome: string | null
          notas: string | null
          session_id: string | null
          stage_id: string | null
          tags: string[]
          telefone: string | null
          tenant_id: string
          ultima_msg_em: string | null
          ultima_msg_preview: string | null
          valor_estimado: number | null
        }
        ComputedFields: never
        Insert: {
          arquivado?: boolean
          arquivado_em?: string | null
          assigned_team_id?: string | null
          assigned_user_id?: string | null
          atualizado_em?: string
          avatar_url?: string | null
          canal?: string | null
          chat_id: string
          comprou?: boolean
          criado_em?: string
          custo?: number | null
          empresa?: string | null
          ia_pausada?: boolean
          id?: string
          intent_summary?: string | null
          lead_temperature?: string | null
          nao_lidas?: number
          nome?: string | null
          notas?: string | null
          session_id?: string | null
          stage_id?: string | null
          tags?: string[]
          telefone?: string | null
          tenant_id: string
          ultima_msg_em?: string | null
          ultima_msg_preview?: string | null
          valor_estimado?: number | null
        }
        Update: {
          arquivado?: boolean
          arquivado_em?: string | null
          assigned_team_id?: string | null
          assigned_user_id?: string | null
          atualizado_em?: string
          avatar_url?: string | null
          canal?: string | null
          chat_id?: string
          comprou?: boolean
          criado_em?: string
          custo?: number | null
          empresa?: string | null
          ia_pausada?: boolean
          id?: string
          intent_summary?: string | null
          lead_temperature?: string | null
          nao_lidas?: number
          nome?: string | null
          notas?: string | null
          session_id?: string | null
          stage_id?: string | null
          tags?: string[]
          telefone?: string | null
          tenant_id?: string
          ultima_msg_em?: string | null
          ultima_msg_preview?: string | null
          valor_estimado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_assigned_team_id_fkey"
            columns: ["assigned_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_session_id_tenant_id_fkey"
            columns: ["session_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_sessions"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "contacts_session_id_tenant_id_fkey"
            columns: ["session_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_sessions_safe"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "contacts_stage_id_tenant_id_fkey"
            columns: ["stage_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          created_at: string
          id: string
          lead_id: string | null
          organization_id: string
          pipeline_id: string
          stage: string
          title: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lead_id?: string | null
          organization_id: string
          pipeline_id: string
          stage?: string
          title?: string
          updated_at?: string
          value?: number
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          pipeline_id?: string
          stage?: string
          title?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "deals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["id"]
          },
        ]
      }
      email_verification_codes: {
        Row: {
          attempts: number
          code_hash: string
          code_salt: string
          consumed_at: string | null
          created_at: string
          created_ip: string | null
          email: string
          expires_at: string
          id: string
          max_attempts: number
          purpose: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          code_salt: string
          consumed_at?: string | null
          created_at?: string
          created_ip?: string | null
          email: string
          expires_at: string
          id?: string
          max_attempts?: number
          purpose?: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          code_salt?: string
          consumed_at?: string | null
          created_at?: string
          created_ip?: string | null
          email?: string
          expires_at?: string
          id?: string
          max_attempts?: number
          purpose?: string
          user_id?: string
        }
        Relationships: []
      }
      extension_devices: {
        Row: {
          created_at: string
          device_name: string
          extension_slug: string
          id: string
          last_seen_at: string | null
          revoked_at: string | null
          revoked_by: string | null
          status: string
          tenant_id: string
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_name?: string
          extension_slug: string
          id?: string
          last_seen_at?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          tenant_id: string
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_name?: string
          extension_slug?: string
          id?: string
          last_seen_at?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          tenant_id?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "extension_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      extension_usage_counters: {
        Row: {
          periodo: string
          recurso: string
          tenant_id: string
          usado: number
        }
        ComputedFields: never
        Insert: {
          periodo: string
          recurso: string
          tenant_id: string
          usado?: number
        }
        Update: {
          periodo?: string
          recurso?: string
          tenant_id?: string
          usado?: number
        }
        Relationships: [
          {
            foreignKeyName: "extension_usage_counters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_waitlist: {
        Row: {
          created_at: string
          email: string | null
          feature_slug: string
          id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          feature_slug: string
          id?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          feature_slug?: string
          id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_waitlist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      human_takeover_config: {
        Row: {
          atualizado_em: string
          mensagem: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          mensagem?: string
          tenant_id: string
        }
        Update: {
          atualizado_em?: string
          mensagem?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "human_takeover_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          ai_summary: string | null
          company: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          organization_id: string
          phone: string | null
          qualification_score: number
          source: string
          status: string
          suggested_action: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          organization_id: string
          phone?: string | null
          qualification_score?: number
          source?: string
          status?: string
          suggested_action?: string | null
          updated_at?: string
        }
        Update: {
          ai_summary?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          organization_id?: string
          phone?: string | null
          qualification_score?: number
          source?: string
          status?: string
          suggested_action?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_reports: {
        Row: {
          contact_id: string | null
          created_at: string
          id: string
          justificativa_temperatura: string | null
          meeting_id: string
          objecoes: NonNullable<Json>
          proximos_passos: NonNullable<Json>
          rascunho_editavel: string | null
          resumo: string
          temperatura_lead: string | null
          tenant_id: string
          tipo_rascunho: string
          topicos: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          id?: string
          justificativa_temperatura?: string | null
          meeting_id: string
          objecoes?: NonNullable<Json>
          proximos_passos?: NonNullable<Json>
          rascunho_editavel?: string | null
          resumo: string
          temperatura_lead?: string | null
          tenant_id: string
          tipo_rascunho?: string
          topicos?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          id?: string
          justificativa_temperatura?: string | null
          meeting_id?: string
          objecoes?: NonNullable<Json>
          proximos_passos?: NonNullable<Json>
          rascunho_editavel?: string | null
          resumo?: string
          temperatura_lead?: string | null
          tenant_id?: string
          tipo_rascunho?: string
          topicos?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_reports_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_reports_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: true
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          contact_id: string | null
          created_at: string
          duracao_segundos: number
          ended_at: string | null
          id: string
          participantes_avisados: boolean
          started_at: string
          status: string
          tenant_id: string
          titulo: string
          transcricao: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          duracao_segundos?: number
          ended_at?: string | null
          id?: string
          participantes_avisados?: boolean
          started_at?: string
          status?: string
          tenant_id: string
          titulo?: string
          transcricao?: NonNullable<Json>
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          duracao_segundos?: number
          ended_at?: string | null
          id?: string
          participantes_avisados?: boolean
          started_at?: string
          status?: string
          tenant_id?: string
          titulo?: string
          transcricao?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetings_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          organization_id: string
          role_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          organization_id: string
          role_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          organization_id?: string
          role_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_role_key_fkey"
            columns: ["role_key"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["role_key"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          canal: string | null
          contact_id: string
          conteudo: string | null
          criado_em: string
          direcao: Database["public"]["Enums"]["msg_direcao"]
          enviada_em: string | null
          external_id: string | null
          id: string
          media_mimetype: string | null
          media_url: string | null
          origem_evento: string | null
          remetente: Database["public"]["Enums"]["msg_remetente"]
          tenant_id: string
          tipo: Database["public"]["Enums"]["msg_tipo"]
        }
        ComputedFields: never
        Insert: {
          canal?: string | null
          contact_id: string
          conteudo?: string | null
          criado_em?: string
          direcao: Database["public"]["Enums"]["msg_direcao"]
          enviada_em?: string | null
          external_id?: string | null
          id?: string
          media_mimetype?: string | null
          media_url?: string | null
          origem_evento?: string | null
          remetente: Database["public"]["Enums"]["msg_remetente"]
          tenant_id: string
          tipo?: Database["public"]["Enums"]["msg_tipo"]
        }
        Update: {
          canal?: string | null
          contact_id?: string
          conteudo?: string | null
          criado_em?: string
          direcao?: Database["public"]["Enums"]["msg_direcao"]
          enviada_em?: string | null
          external_id?: string | null
          id?: string
          media_mimetype?: string | null
          media_url?: string | null
          origem_evento?: string | null
          remetente?: Database["public"]["Enums"]["msg_remetente"]
          tenant_id?: string
          tipo?: Database["public"]["Enums"]["msg_tipo"]
        }
        Relationships: [
          {
            foreignKeyName: "messages_contact_id_tenant_id_fkey"
            columns: ["contact_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      messages_monthly: {
        Row: {
          channel: string
          content_blind_index: string | null
          content_encrypted: string | null
          created_at: string
          credits_cost: number
          direction: string
          id: string
          lead_id: string | null
          organization_id: string
          sender_type: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction: string
          id?: string
          lead_id?: string | null
          organization_id: string
          sender_type?: string
        }
        Update: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          sender_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_monthly_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_monthly_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      messages_monthly_2026_12: {
        Row: {
          channel: string
          content_blind_index: string | null
          content_encrypted: string | null
          created_at: string
          credits_cost: number
          direction: string
          id: string
          lead_id: string | null
          organization_id: string
          sender_type: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction: string
          id?: string
          lead_id?: string | null
          organization_id: string
          sender_type?: string
        }
        Update: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          sender_type?: string
        }
        Relationships: []
      }
      messages_monthly_2027_01: {
        Row: {
          channel: string
          content_blind_index: string | null
          content_encrypted: string | null
          created_at: string
          credits_cost: number
          direction: string
          id: string
          lead_id: string | null
          organization_id: string
          sender_type: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction: string
          id?: string
          lead_id?: string | null
          organization_id: string
          sender_type?: string
        }
        Update: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          sender_type?: string
        }
        Relationships: []
      }
      messages_monthly_2027_02: {
        Row: {
          channel: string
          content_blind_index: string | null
          content_encrypted: string | null
          created_at: string
          credits_cost: number
          direction: string
          id: string
          lead_id: string | null
          organization_id: string
          sender_type: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction: string
          id?: string
          lead_id?: string | null
          organization_id: string
          sender_type?: string
        }
        Update: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          sender_type?: string
        }
        Relationships: []
      }
      messages_monthly_default: {
        Row: {
          channel: string
          content_blind_index: string | null
          content_encrypted: string | null
          created_at: string
          credits_cost: number
          direction: string
          id: string
          lead_id: string | null
          organization_id: string
          sender_type: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction: string
          id?: string
          lead_id?: string | null
          organization_id: string
          sender_type?: string
        }
        Update: {
          channel?: string
          content_blind_index?: string | null
          content_encrypted?: string | null
          created_at?: string
          credits_cost?: number
          direction?: string
          id?: string
          lead_id?: string | null
          organization_id?: string
          sender_type?: string
        }
        Relationships: []
      }
      n8n_workflow_errors: {
        Row: {
          created_at: string
          error_message: string
          execution_id: string | null
          id: string
          last_node: string | null
          payload: NonNullable<Json>
          tenant_id: string | null
          workflow_id: string
          workflow_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message: string
          execution_id?: string | null
          id?: string
          last_node?: string | null
          payload?: NonNullable<Json>
          tenant_id?: string | null
          workflow_id: string
          workflow_name?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string
          execution_id?: string | null
          id?: string
          last_node?: string | null
          payload?: NonNullable<Json>
          tenant_id?: string | null
          workflow_id?: string
          workflow_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "n8n_workflow_errors_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_analytics_events: {
        Row: {
          ab_copy_variant: string
          ab_order_variant: string
          created_at: string
          duration_ms: number | null
          event_name: string
          id: string
          metadata: NonNullable<Json>
          quality_tier: string | null
          step_key: string | null
          user_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          ab_copy_variant?: string
          ab_order_variant?: string
          created_at?: string
          duration_ms?: number | null
          event_name: string
          id?: string
          metadata?: NonNullable<Json>
          quality_tier?: string | null
          step_key?: string | null
          user_id?: string | null
          workspace_id: string
        }
        Update: {
          ab_copy_variant?: string
          ab_order_variant?: string
          created_at?: string
          duration_ms?: number | null
          event_name?: string
          id?: string
          metadata?: NonNullable<Json>
          quality_tier?: string | null
          step_key?: string | null
          user_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_analytics_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_analytics_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_progress: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          status: string
          step_key: string
          updated_at: string
          user_id: string
          workspace_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          status?: string
          step_key: string
          updated_at?: string
          user_id: string
          workspace_id: string
          xp?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          status?: string
          step_key?: string
          updated_at?: string
          user_id?: string
          workspace_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_progress_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_workspace_state: {
        Row: {
          completed_at: string | null
          created_at: string
          current_step_key: string
          extra_credits_rewarded: number
          founder_badge_unlocked: boolean
          last_active_date: string
          level_index: number
          personalization: NonNullable<Json>
          sandbox_credits_used: number
          sandbox_messages_used: number
          streak_days: number
          total_xp: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          current_step_key?: string
          extra_credits_rewarded?: number
          founder_badge_unlocked?: boolean
          last_active_date?: string
          level_index?: number
          personalization?: NonNullable<Json>
          sandbox_credits_used?: number
          sandbox_messages_used?: number
          streak_days?: number
          total_xp?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          current_step_key?: string
          extra_credits_rewarded?: number
          founder_badge_unlocked?: boolean
          last_active_date?: string
          level_index?: number
          personalization?: NonNullable<Json>
          sandbox_credits_used?: number
          sandbox_messages_used?: number
          streak_days?: number
          total_xp?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_workspace_state_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      opt_outs: {
        Row: {
          criado_em: string
          motivo: string | null
          telefone: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          motivo?: string | null
          telefone: string
          tenant_id: string
        }
        Update: {
          criado_em?: string
          motivo?: string | null
          telefone?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opt_outs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          business_segment: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          onboarding_completed: boolean
          onboarding_step: number
          owner_id: string
          plan_status: string
          slug: string
          stripe_customer_id: string | null
          team_size: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_segment?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          onboarding_completed?: boolean
          onboarding_step?: number
          owner_id: string
          plan_status?: string
          slug: string
          stripe_customer_id?: string | null
          team_size?: string | null
          updated_at?: string
        }
        Update: {
          business_segment?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          onboarding_completed?: boolean
          onboarding_step?: number
          owner_id?: string
          plan_status?: string
          slug?: string
          stripe_customer_id?: string | null
          team_size?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outreach_campaigns: {
        Row: {
          created_at: string
          created_by: string | null
          enviados: number
          falhas: number
          falhas_consecutivas: number
          id: string
          mensagem_template: string
          nome: string
          paused_reason: string | null
          status: string
          tenant_id: string
          total_destinatarios: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          enviados?: number
          falhas?: number
          falhas_consecutivas?: number
          id?: string
          mensagem_template: string
          nome: string
          paused_reason?: string | null
          status?: string
          tenant_id: string
          total_destinatarios?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enviados?: number
          falhas?: number
          falhas_consecutivas?: number
          id?: string
          mensagem_template?: string
          nome?: string
          paused_reason?: string | null
          status?: string
          tenant_id?: string
          total_destinatarios?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outreach_campaigns_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      outreach_queue: {
        Row: {
          attempts: number
          campaign_id: string
          contact_id: string | null
          created_at: string
          id: string
          last_error: string | null
          mensagem_renderizada: string
          prospect_id: string | null
          scheduled_for: string
          sent_at: string | null
          status: string
          telefone: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          campaign_id: string
          contact_id?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          mensagem_renderizada: string
          prospect_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          telefone: string
          tenant_id: string
        }
        Update: {
          attempts?: number
          campaign_id?: string
          contact_id?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          mensagem_renderizada?: string
          prospect_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          telefone?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outreach_queue_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "outreach_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_queue_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_queue_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pairing_codes: {
        Row: {
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          extension_slug: string
          id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          extension_slug: string
          id?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          extension_slug?: string
          id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pairing_codes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          cor: string
          criterio_avanco: string | null
          dias_esfriar: number
          id: string
          is_inicial: boolean
          nome: string
          objetivo: string | null
          ordem: number
          regras_ia: string | null
          temperatura_padrao: string
          tenant_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          cor?: string
          criterio_avanco?: string | null
          dias_esfriar?: number
          id?: string
          is_inicial?: boolean
          nome: string
          objetivo?: string | null
          ordem?: number
          regras_ia?: string | null
          temperatura_padrao?: string
          tenant_id: string
          tipo?: string
        }
        Update: {
          cor?: string
          criterio_avanco?: string | null
          dias_esfriar?: number
          id?: string
          is_inicial?: boolean
          nome?: string
          objetivo?: string | null
          ordem?: number
          regras_ia?: string | null
          temperatura_padrao?: string
          tenant_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pipelines: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipelines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_features: {
        Row: {
          created_at: string
          description: string
          feature_key: string
          minimum_plan: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          feature_key: string
          minimum_plan: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          feature_key?: string
          minimum_plan?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          created_at: string
          currency: string
          description: string
          features: NonNullable<Json>
          id: string
          is_active: boolean
          is_recommended: boolean
          limits: NonNullable<Json>
          monthly_price: number | null
          name: string
          ordem: number
          provider_ids: NonNullable<Json>
          slug: string
          stripe_price_id: string | null
          stripe_product_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          description: string
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_recommended?: boolean
          limits?: NonNullable<Json>
          monthly_price?: number | null
          name: string
          ordem?: number
          provider_ids?: NonNullable<Json>
          slug: string
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          description?: string
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_recommended?: boolean
          limits?: NonNullable<Json>
          monthly_price?: number | null
          name?: string
          ordem?: number
          provider_ids?: NonNullable<Json>
          slug?: string
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      platform_ai_settings: {
        Row: {
          api_key_encrypted: string
          api_key_masked: string
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          base_url: string | null
          id: boolean
          max_output_tokens: number
          model: string
          provider: string
        }
        ComputedFields: never
        Insert: {
          api_key_encrypted: string
          api_key_masked: string
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          base_url?: string | null
          id?: boolean
          max_output_tokens?: number
          model?: string
          provider?: string
        }
        Update: {
          api_key_encrypted?: string
          api_key_masked?: string
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          base_url?: string | null
          id?: boolean
          max_output_tokens?: number
          model?: string
          provider?: string
        }
        Relationships: []
      }
      privacy_requests: {
        Row: {
          completed_at: string | null
          created_at: string
          export_storage_path: string | null
          id: string
          organization_id: string
          request_type: string
          requested_by: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          export_storage_path?: string | null
          id?: string
          organization_id: string
          request_type: string
          requested_by: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          export_storage_path?: string | null
          id?: string
          organization_id?: string
          request_type?: string
          requested_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "privacy_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          ativo: boolean
          atualizado_em: string
          busca: unknown
          categoria: string | null
          criado_em: string
          descricao: string | null
          estoque: number | null
          extra: NonNullable<Json>
          id: string
          imagem_url: string | null
          nome: string
          preco: number | null
          sku: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          busca?: never
          categoria?: string | null
          criado_em?: string
          descricao?: string | null
          estoque?: number | null
          extra?: NonNullable<Json>
          id?: string
          imagem_url?: string | null
          nome: string
          preco?: number | null
          sku?: string | null
          tenant_id: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          busca?: never
          categoria?: string | null
          criado_em?: string
          descricao?: string | null
          estoque?: number | null
          extra?: NonNullable<Json>
          id?: string
          imagem_url?: string | null
          nome?: string
          preco?: number | null
          sku?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          criado_em: string
          crm_tour_completed_at: string | null
          email: string
          full_name: string | null
          id: string
          is_active: boolean
          is_super_admin: boolean
          nome: string | null
          onboarding_concluido_em: string | null
          onboarding_passo: number
          plan_status: string
          preferred_language: string
          stripe_customer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          criado_em?: string
          crm_tour_completed_at?: string | null
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean
          is_super_admin?: boolean
          nome?: string | null
          onboarding_concluido_em?: string | null
          onboarding_passo?: number
          plan_status?: string
          preferred_language?: string
          stripe_customer_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          criado_em?: string
          crm_tour_completed_at?: string | null
          email?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          is_super_admin?: boolean
          nome?: string | null
          onboarding_concluido_em?: string | null
          onboarding_passo?: number
          plan_status?: string
          preferred_language?: string
          stripe_customer_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      prospects: {
        Row: {
          avaliacao: string | null
          categoria: string | null
          endereco: string | null
          extraido_em: string
          has_whatsapp: boolean | null
          id: string
          nome: string | null
          origem_url: string | null
          site: string | null
          status: string
          telefone: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          avaliacao?: string | null
          categoria?: string | null
          endereco?: string | null
          extraido_em?: string
          has_whatsapp?: boolean | null
          id?: string
          nome?: string | null
          origem_url?: string | null
          site?: string | null
          status?: string
          telefone: string
          tenant_id: string
        }
        Update: {
          avaliacao?: string | null
          categoria?: string | null
          endereco?: string | null
          extraido_em?: string
          has_whatsapp?: boolean | null
          id?: string
          nome?: string | null
          origem_url?: string | null
          site?: string | null
          status?: string
          telefone?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prospects_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          label: string
          min_rbac_tier: string
          requires_mfa: boolean
          role_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          label: string
          min_rbac_tier?: string
          requires_mfa?: boolean
          role_key: string
        }
        Update: {
          created_at?: string
          label?: string
          min_rbac_tier?: string
          requires_mfa?: boolean
          role_key?: string
        }
        Relationships: []
      }
      routing_rules: {
        Row: {
          agente_id: string | null
          condicao: string
          criado_em: string
          destino: string
          id: string
          ordem: number
          tenant_id: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          agente_id?: string | null
          condicao: string
          criado_em?: string
          destino: string
          id?: string
          ordem?: number
          tenant_id: string
          valor?: string
        }
        Update: {
          agente_id?: string | null
          condicao?: string
          criado_em?: string
          destino?: string
          id?: string
          ordem?: number
          tenant_id?: string
          valor?: string
        }
        Relationships: [
          {
            foreignKeyName: "routing_rules_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "ai_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routing_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      security_events: {
        Row: {
          actor_type: string
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: string
          ip_hash: string | null
          metadata: NonNullable<Json>
          organization_id: string | null
          request_id: string
          resource: string | null
          retain_until: string
          severity: string
        }
        ComputedFields: never
        Insert: {
          actor_type?: string
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          organization_id?: string | null
          request_id: string
          resource?: string | null
          retain_until?: string
          severity?: string
        }
        Update: {
          actor_type?: string
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          organization_id?: string | null
          request_id?: string
          resource?: string | null
          retain_until?: string
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "security_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_impersonation_sessions: {
        Row: {
          created_at: string
          ended_at: string | null
          expires_at: string
          id: string
          reason: string
          staff_user_id: string
          target_organization_id: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          expires_at: string
          id?: string
          reason: string
          staff_user_id: string
          target_organization_id: string
          target_user_id: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          reason?: string
          staff_user_id?: string
          target_organization_id?: string
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_impersonation_sessions_staff_user_id_fkey"
            columns: ["staff_user_id"]
            isOneToOne: false
            referencedRelation: "staff_users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "staff_impersonation_sessions_target_organization_id_fkey"
            columns: ["target_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_users: {
        Row: {
          created_at: string
          email: string
          is_active: boolean
          mfa_required: boolean
          staff_role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          is_active?: boolean
          mfa_required?: boolean
          staff_role: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          is_active?: boolean
          mfa_required?: boolean
          staff_role?: string
          user_id?: string
        }
        Relationships: []
      }
      stripe_customers: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          stripe_customer_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          stripe_customer_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          stripe_customer_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_customers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_customers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_addons: {
        Row: {
          addon: string
          atualizado_em: string
          criado_em: string
          provider_subscription_id: string | null
          status: string
          tenant_id: string
          valido_ate: string
        }
        ComputedFields: never
        Insert: {
          addon: string
          atualizado_em?: string
          criado_em?: string
          provider_subscription_id?: string | null
          status?: string
          tenant_id: string
          valido_ate: string
        }
        Update: {
          addon?: string
          atualizado_em?: string
          criado_em?: string
          provider_subscription_id?: string | null
          status?: string
          tenant_id?: string
          valido_ate?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_addons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          ai_paused: boolean
          ai_paused_reason: string | null
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          metadata: NonNullable<Json>
          organization_id: string
          plan_id: string
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          read_only_mode: boolean
          status: string
          stripe_customer_id: string | null
          stripe_price_id: string | null
          stripe_subscription_id: string | null
          tenant_id: string | null
          trial_ends_at: string | null
          trial_inicio: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_paused?: boolean
          ai_paused_reason?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          metadata?: NonNullable<Json>
          organization_id: string
          plan_id: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          read_only_mode?: boolean
          status?: string
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          trial_ends_at?: string | null
          trial_inicio?: string | null
          updated_at?: string
        }
        Update: {
          ai_paused?: boolean
          ai_paused_reason?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string
          plan_id?: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          read_only_mode?: boolean
          status?: string
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          trial_ends_at?: string | null
          trial_inicio?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          criado_em: string
          ordem: number
          recebe_leads: boolean
          team_id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          ordem?: number
          recebe_leads?: boolean
          team_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          criado_em?: string
          ordem?: number
          recebe_leads?: boolean
          team_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          atualizado_em: string
          cor: string
          criado_em: string
          descricao: string | null
          distribuicao_ativa: boolean
          id: string
          missao: string | null
          nome: string
          tenant_id: string
          ultimo_indice_roleta: number
          valores: string | null
          visao: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cor?: string
          criado_em?: string
          descricao?: string | null
          distribuicao_ativa?: boolean
          id?: string
          missao?: string | null
          nome: string
          tenant_id: string
          ultimo_indice_roleta?: number
          valores?: string | null
          visao?: string | null
        }
        Update: {
          atualizado_em?: string
          cor?: string
          criado_em?: string
          descricao?: string | null
          distribuicao_ativa?: boolean
          id?: string
          missao?: string | null
          nome?: string
          tenant_id?: string
          ultimo_indice_roleta?: number
          valores?: string | null
          visao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_automation_quotas: {
        Row: {
          alert_100_sent: boolean
          alert_80_sent: boolean
          executions_count: number
          leads_processed: number
          month_key: string
          tenant_id: string
          updated_at: string
          window_requests: number
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          alert_100_sent?: boolean
          alert_80_sent?: boolean
          executions_count?: number
          leads_processed?: number
          month_key: string
          tenant_id: string
          updated_at?: string
          window_requests?: number
          window_started_at?: string
        }
        Update: {
          alert_100_sent?: boolean
          alert_80_sent?: boolean
          executions_count?: number
          leads_processed?: number
          month_key?: string
          tenant_id?: string
          updated_at?: string
          window_requests?: number
          window_started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_automation_quotas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_integration_secrets: {
        Row: {
          config_public: NonNullable<Json>
          created_at: string
          id: string
          is_active: boolean
          label: string
          provider: string
          secret_encrypted: string
          secret_masked: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config_public?: NonNullable<Json>
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          provider: string
          secret_encrypted: string
          secret_masked: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          config_public?: NonNullable<Json>
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          provider?: string
          secret_encrypted?: string
          secret_masked?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_integration_secrets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_members: {
        Row: {
          allowed_pages: string[] | null
          ativo: boolean
          criado_em: string
          recebe_leads: boolean
          role: Database["public"]["Enums"]["member_role"]
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_pages?: string[] | null
          ativo?: boolean
          criado_em?: string
          recebe_leads?: boolean
          role?: Database["public"]["Enums"]["member_role"]
          tenant_id: string
          user_id: string
        }
        Update: {
          allowed_pages?: string[] | null
          ativo?: boolean
          criado_em?: string
          recebe_leads?: boolean
          role?: Database["public"]["Enums"]["member_role"]
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          atualizado_em: string
          business_segment: string | null
          commercial_info: NonNullable<Json>
          criado_em: string
          crm_preferences: NonNullable<Json>
          horario_funcionamento: Json | null
          ia_ativa: boolean
          ia_prompt: string | null
          id: string
          nome: string
          onboarding_completed: boolean
          onboarding_step: number
          organization_id: string | null
          plano: string
          slug: string | null
          team_size: string | null
          timezone: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          business_segment?: string | null
          commercial_info?: NonNullable<Json>
          criado_em?: string
          crm_preferences?: NonNullable<Json>
          horario_funcionamento?: Json | null
          ia_ativa?: boolean
          ia_prompt?: string | null
          id?: string
          nome: string
          onboarding_completed?: boolean
          onboarding_step?: number
          organization_id?: string | null
          plano?: string
          slug?: string | null
          team_size?: string | null
          timezone?: string
        }
        Update: {
          atualizado_em?: string
          business_segment?: string | null
          commercial_info?: NonNullable<Json>
          criado_em?: string
          crm_preferences?: NonNullable<Json>
          horario_funcionamento?: Json | null
          ia_ativa?: boolean
          ia_prompt?: string | null
          id?: string
          nome?: string
          onboarding_completed?: boolean
          onboarding_step?: number
          organization_id?: string | null
          plano?: string
          slug?: string | null
          team_size?: string | null
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      term_acceptances: {
        Row: {
          aceito_em: string
          extension_slug: string
          id: string
          ip_address: string | null
          tenant_id: string
          user_agent: string | null
          user_id: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          aceito_em?: string
          extension_slug: string
          id?: string
          ip_address?: string | null
          tenant_id: string
          user_agent?: string | null
          user_id: string
          versao: number
        }
        Update: {
          aceito_em?: string
          extension_slug?: string
          id?: string
          ip_address?: string | null
          tenant_id?: string
          user_agent?: string | null
          user_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "term_acceptances_extension_slug_versao_fkey"
            columns: ["extension_slug", "versao"]
            isOneToOne: false
            referencedRelation: "term_documents"
            referencedColumns: ["extension_slug", "versao"]
          },
          {
            foreignKeyName: "term_acceptances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      term_documents: {
        Row: {
          extension_slug: string
          publicado_em: string
          revisao_juridica_pendente: boolean
          texto: string
          titulo: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          extension_slug: string
          publicado_em?: string
          revisao_juridica_pendente?: boolean
          texto: string
          titulo: string
          versao: number
        }
        Update: {
          extension_slug?: string
          publicado_em?: string
          revisao_juridica_pendente?: boolean
          texto?: string
          titulo?: string
          versao?: number
        }
        Relationships: []
      }
      usage_counters: {
        Row: {
          active_users: number
          ai_credits_reserved: number
          ai_credits_used: number
          leads_used: number
          organization_id: string
          period_end: string
          period_start: string
          updated_at: string
          whatsapp_numbers: number
        }
        ComputedFields: never
        Insert: {
          active_users?: number
          ai_credits_reserved?: number
          ai_credits_used?: number
          leads_used?: number
          organization_id: string
          period_end: string
          period_start: string
          updated_at?: string
          whatsapp_numbers?: number
        }
        Update: {
          active_users?: number
          ai_credits_reserved?: number
          ai_credits_used?: number
          leads_used?: number
          organization_id?: string
          period_end?: string
          period_start?: string
          updated_at?: string
          whatsapp_numbers?: number
        }
        Relationships: [
          {
            foreignKeyName: "usage_counters_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_events: {
        Row: {
          action_cost: number
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: string
          idempotency_key: string | null
          metadata: NonNullable<Json>
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          action_cost?: number
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          idempotency_key?: string | null
          metadata?: NonNullable<Json>
          organization_id: string
        }
        Update: {
          action_cost?: number
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          idempotency_key?: string | null
          metadata?: NonNullable<Json>
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usage_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sessions: {
        Row: {
          created_at: string
          device_label: string
          expires_at: string
          id: string
          ip_hash: string | null
          last_activity_at: string
          organization_id: string | null
          revoked_at: string | null
          session_token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_label?: string
          expires_at?: string
          id?: string
          ip_hash?: string | null
          last_activity_at?: string
          organization_id?: string | null
          revoked_at?: string | null
          session_token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_label?: string
          expires_at?: string
          id?: string
          ip_hash?: string | null
          last_activity_at?: string
          organization_id?: string | null
          revoked_at?: string | null
          session_token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_dead_letter_queue: {
        Row: {
          created_at: string
          error_reason: string
          id: string
          idempotency_key: string
          payload: NonNullable<Json>
          queue_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_reason: string
          id?: string
          idempotency_key: string
          payload: NonNullable<Json>
          queue_id?: string | null
          source: string
        }
        Update: {
          created_at?: string
          error_reason?: string
          id?: string
          idempotency_key?: string
          payload?: NonNullable<Json>
          queue_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_dead_letter_queue_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "webhook_ingestion_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_events: {
        Row: {
          created_at: string
          error_message: string | null
          event_type: string
          id: string
          processed_at: string | null
          processing_status: string
          stripe_event_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          event_type: string
          id?: string
          processed_at?: string | null
          processing_status?: string
          stripe_event_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          processed_at?: string | null
          processing_status?: string
          stripe_event_id?: string
        }
        Relationships: []
      }
      webhook_ingestion_queue: {
        Row: {
          attempts: number
          created_at: string
          id: string
          idempotency_key: string
          last_error: string | null
          next_retry_at: string
          organization_id: string | null
          payload: NonNullable<Json>
          source: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          next_retry_at?: string
          organization_id?: string | null
          payload: NonNullable<Json>
          source: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          next_retry_at?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          source?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_ingestion_queue_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_api_configs: {
        Row: {
          ativo: boolean
          atualizado_em: string
          base_url: string
          client_token: string
          client_token_masked: string
          criado_em: string
          id: string
          instance_id: string
          nome: string
          provider: string
          tenant_id: string
          token: string
          token_masked: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          base_url: string
          client_token?: string
          client_token_masked?: string
          criado_em?: string
          id?: string
          instance_id?: string
          nome: string
          provider: string
          tenant_id: string
          token: string
          token_masked?: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          base_url?: string
          client_token?: string
          client_token_masked?: string
          criado_em?: string
          id?: string
          instance_id?: string
          nome?: string
          provider?: string
          tenant_id?: string
          token?: string
          token_masked?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_api_configs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_session_secrets: {
        Row: {
          session_id: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          session_id: string
          webhook_secret?: string
        }
        Update: {
          session_id?: string
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_session_secrets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_session_secrets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_sessions_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_sessions: {
        Row: {
          atualizado_em: string
          connected_at: string | null
          connection_status: string
          created_at: string
          criado_em: string
          id: string
          last_seen_at: string | null
          nome_perfil: string | null
          numero: string | null
          phone_last4: string | null
          risk_ack_at: string | null
          risk_ack_by: string | null
          risk_ack_version: string | null
          session_name: string
          status: Database["public"]["Enums"]["sessao_status"]
          tenant_id: string
          user_id: string | null
          waha_session_name: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          connected_at?: string | null
          connection_status?: string
          created_at?: string
          criado_em?: string
          id?: string
          last_seen_at?: string | null
          nome_perfil?: string | null
          numero?: string | null
          phone_last4?: string | null
          risk_ack_at?: string | null
          risk_ack_by?: string | null
          risk_ack_version?: string | null
          session_name: string
          status?: Database["public"]["Enums"]["sessao_status"]
          tenant_id: string
          user_id?: string | null
          waha_session_name?: string | null
          workspace_id?: string | null
        }
        Update: {
          atualizado_em?: string
          connected_at?: string | null
          connection_status?: string
          created_at?: string
          criado_em?: string
          id?: string
          last_seen_at?: string | null
          nome_perfil?: string | null
          numero?: string | null
          phone_last4?: string | null
          risk_ack_at?: string | null
          risk_ack_by?: string | null
          risk_ack_version?: string | null
          session_name?: string
          status?: Database["public"]["Enums"]["sessao_status"]
          tenant_id?: string
          user_id?: string | null
          waha_session_name?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_sessions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          label: string
          last_used_at: string | null
          organization_id: string
          revoked_at: string | null
          scopes: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          label: string
          last_used_at?: string | null
          organization_id: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          label?: string
          last_used_at?: string | null
          organization_id?: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "workspace_api_keys_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_api_keys_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_entitlements: {
        Row: {
          ai_paused: boolean
          effective_limits: NonNullable<Json>
          enabled_features: string[]
          expires_at: string
          is_trial: boolean
          organization_id: string
          plan_slug: string
          read_only: boolean
          subscription_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_paused?: boolean
          effective_limits?: NonNullable<Json>
          enabled_features?: string[]
          expires_at?: string
          is_trial?: boolean
          organization_id: string
          plan_slug: string
          read_only?: boolean
          subscription_status: string
          updated_at?: string
        }
        Update: {
          ai_paused?: boolean
          effective_limits?: NonNullable<Json>
          enabled_features?: string[]
          expires_at?: string
          is_trial?: boolean
          organization_id?: string
          plan_slug?: string
          read_only?: boolean
          subscription_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_entitlements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_invites: {
        Row: {
          accepted_at: string | null
          allowed_pages: string[] | null
          created_at: string
          email: string
          expires_at: string | null
          id: string
          invited_by: string
          invited_name: string | null
          revoked_at: string | null
          role: string
          status: string
          team_ids: string[]
          tenant_id: string | null
          token_hash: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          allowed_pages?: string[] | null
          created_at?: string
          email: string
          expires_at?: string | null
          id?: string
          invited_by: string
          invited_name?: string | null
          revoked_at?: string | null
          role: string
          status?: string
          team_ids?: string[]
          tenant_id?: string | null
          token_hash?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          accepted_at?: string | null
          allowed_pages?: string[] | null
          created_at?: string
          email?: string
          expires_at?: string | null
          id?: string
          invited_by?: string
          invited_name?: string | null
          revoked_at?: string | null
          role?: string
          status?: string
          team_ids?: string[]
          tenant_id?: string | null
          token_hash?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_privacy_settings: {
        Row: {
          ai_disclosure_enabled: boolean
          ai_disclosure_text: string
          opt_out_model_training: boolean
          organization_id: string
          retention_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_disclosure_enabled?: boolean
          ai_disclosure_text?: string
          opt_out_model_training?: boolean
          organization_id: string
          retention_days?: number
          updated_at?: string
        }
        Update: {
          ai_disclosure_enabled?: boolean
          ai_disclosure_text?: string
          opt_out_model_training?: boolean
          organization_id?: string
          retention_days?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_privacy_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      whatsapp_sessions_safe: {
        Row: {
          connected_at: string | null
          connection_status: string | null
          created_at: string | null
          id: string | null
          last_seen_at: string | null
          phone_last4: string | null
          risk_ack_at: string | null
          risk_ack_version: string | null
          status: Database["public"]["Enums"]["sessao_status"] | null
          tenant_id: string | null
          user_id: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          connection_status?: string | null
          created_at?: string | null
          id?: string | null
          last_seen_at?: string | null
          phone_last4?: string | null
          risk_ack_at?: string | null
          risk_ack_version?: string | null
          status?: Database["public"]["Enums"]["sessao_status"] | null
          tenant_id?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Update: {
          connected_at?: string | null
          connection_status?: string | null
          created_at?: string | null
          id?: string | null
          last_seen_at?: string | null
          phone_last4?: string | null
          risk_ack_at?: string | null
          risk_ack_version?: string | null
          status?: Database["public"]["Enums"]["sessao_status"] | null
          tenant_id?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_sessions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      acquire_ai_rate_limit: {
        Args: { p_tenant_id: string; p_user_id: string }
        Returns: Json
      }
      admin_assign_user_tenant: {
        Args: {
          p_role?: Database["public"]["Enums"]["member_role"]
          p_tenant_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          id: string
          is_super_admin: boolean
          last_sign_in_at: string
          nome: string
          workspaces: Json
        }[]
      }
      admin_platform_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_remove_user_tenant: {
        Args: { p_tenant_id: string; p_user_id: string }
        Returns: undefined
      }
      admin_toggle_super_admin: {
        Args: { p_is_super: boolean; p_user_id: string }
        Returns: undefined
      }
      admin_update_tenant: {
        Args: { p_ia_ativa: boolean; p_plano: string; p_tenant_id: string }
        Returns: undefined
      }
      assign_lead_round_robin: {
        Args: { p_contact_id: string; p_team_id?: string; p_tenant: string }
        Returns: Json
      }
      check_workspace_feature: {
        Args: { p_feature_key: string; p_organization_id: string }
        Returns: boolean
      }
      claim_next_outreach_item: {
        Args: {
          p_daily_limit?: number
          p_min_interval_seconds?: number
          p_tenant: string
        }
        Returns: {
          campaign_id: string
          contact_id: string
          mensagem_renderizada: string
          prospect_id: string
          queue_id: string
          telefone: string
        }[]
      }
      complete_automation_idempotency: {
        Args: {
          p_error_message?: string
          p_external_ref?: string
          p_record_id: string
          p_status: string
        }
        Returns: undefined
      }
      consume_ai_weekly_quota: {
        Args: { p_chars: number; p_user_id: string }
        Returns: Json
      }
      consume_meet_minutes: {
        Args: { p_minutes: number; p_tenant: string }
        Returns: Json
      }
      consume_tenant_automation_quota: {
        Args: { p_count_lead?: boolean; p_tenant_id: string }
        Returns: Json
      }
      create_tenant: { Args: { p_nome: string }; Returns: string }
      dashboard_metrics: {
        Args: { p_dias?: number; p_tenant: string }
        Returns: Json
      }
      ensure_workspace: { Args: { p_nome?: string }; Returns: string }
      find_unconfirmed_auth_user_by_email: {
        Args: { p_email: string }
        Returns: {
          email: string
          email_confirmed_at: string
          user_id: string
        }[]
      }
      get_access_state: { Args: { p_tenant: string }; Returns: Json }
      get_ai_weekly_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      has_active_subscription: { Args: { org_id: string }; Returns: boolean }
      has_org_role: {
        Args: { allowed_roles: string[]; org_id: string }
        Returns: boolean
      }
      has_role: {
        Args: { roles: Database["public"]["Enums"]["member_role"][]; t: string }
        Returns: boolean
      }
      import_prospects: {
        Args: { p_itens: Json; p_tenant: string }
        Returns: Json
      }
      ingest_message: {
        Args: {
          p_chat_id: string
          p_conteudo: string
          p_direcao: Database["public"]["Enums"]["msg_direcao"]
          p_enviada_em?: string
          p_external_id: string
          p_media_url?: string
          p_nome: string
          p_remetente: Database["public"]["Enums"]["msg_remetente"]
          p_session_name: string
          p_telefone: string
          p_tipo: Database["public"]["Enums"]["msg_tipo"]
        }
        Returns: Json
      }
      is_member: { Args: { t: string }; Returns: boolean }
      is_org_member: { Args: { org_id: string }; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_tenant_members: {
        Args: { p_tenant: string }
        Returns: {
          allowed_pages: string[]
          ativo: boolean
          avatar_url: string
          criado_em: string
          email: string
          nome: string
          recebe_leads: boolean
          role: Database["public"]["Enums"]["member_role"]
          team_ids: string[]
          user_id: string
        }[]
      }
      org_page_liberada: {
        Args: { p_org_id: string; p_slug: string }
        Returns: boolean
      }
      page_liberada: { Args: { p_slug: string; t: string }; Returns: boolean }
      refresh_cold_leads: { Args: { p_tenant_id: string }; Returns: number }
      refresh_workspace_entitlements: {
        Args: { p_organization_id: string }
        Returns: {
          ai_paused: boolean
          effective_limits: NonNullable<Json>
          enabled_features: string[]
          expires_at: string
          is_trial: boolean
          organization_id: string
          plan_slug: string
          read_only: boolean
          subscription_status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "workspace_entitlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      refund_ai_weekly_quota: {
        Args: { p_chars: number; p_user_id: string }
        Returns: undefined
      }
      release_ai_in_flight: { Args: { p_user_id: string }; Returns: undefined }
      reserve_and_debit_ai_credits: {
        Args: {
          p_action_type: string
          p_actor_user_id?: string
          p_idempotency_key: string
          p_metadata?: Json
          p_organization_id: string
        }
        Returns: Json
      }
      reserve_automation_idempotency: {
        Args: {
          p_idempotency_key: string
          p_lock_seconds?: number
          p_tenant_id: string
          p_workflow_code: string
        }
        Returns: Json
      }
      tenant_access: { Args: { t: string }; Returns: string }
      tenant_access_internal: { Args: { p_tenant: string }; Returns: string }
      tenant_has_active_subscription: { Args: { t: string }; Returns: boolean }
      update_whatsapp_session_status: {
        Args: {
          p_event_at?: string
          p_phone_last4?: string
          p_status: string
          p_waha_session_name: string
        }
        Returns: {
          connected_at: string
          connection_status: string
          id: string
          last_seen_at: string
          phone_last4: string
          tenant_id: string
          workspace_id: string
        }[]
      }
    }
    Enums: {
      agenda_status:
        | "agendado"
        | "confirmado"
        | "cancelado"
        | "concluido"
        | "faltou"
      member_role: "owner" | "admin" | "agente"
      msg_direcao: "in" | "out"
      msg_remetente: "lead" | "ia" | "humano"
      msg_tipo: "texto" | "audio" | "imagem" | "pdf" | "outro"
      sessao_status:
        | "STOPPED"
        | "STARTING"
        | "SCAN_QR_CODE"
        | "WORKING"
        | "FAILED"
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
      agenda_status: [
        "agendado",
        "confirmado",
        "cancelado",
        "concluido",
        "faltou",
      ],
      member_role: ["owner", "admin", "agente"],
      msg_direcao: ["in", "out"],
      msg_remetente: ["lead", "ia", "humano"],
      msg_tipo: ["texto", "audio", "imagem", "pdf", "outro"],
      sessao_status: [
        "STOPPED",
        "STARTING",
        "SCAN_QR_CODE",
        "WORKING",
        "FAILED",
      ],
    },
  },
} as const
