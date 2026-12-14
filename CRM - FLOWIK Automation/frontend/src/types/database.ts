export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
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
      ai_chat_messages: {
        Row: {
          actions_taken: Json
          char_count: number
          conteudo: string
          criado_em: string
          id: string
          role: 'user' | 'assistant' | 'tool'
          tenant_id: string
          thread_id: string
          user_id: string
        }
        Insert: {
          actions_taken?: Json
          char_count?: number
          conteudo: string
          criado_em?: string
          id?: string
          role: 'user' | 'assistant' | 'tool'
          tenant_id: string
          thread_id: string
          user_id: string
        }
        Update: {
          actions_taken?: Json
          char_count?: number
          conteudo?: string
          criado_em?: string
          id?: string
          role?: 'user' | 'assistant' | 'tool'
          tenant_id?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: []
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
        Relationships: []
      }
      ai_usage_weekly: {
        Row: {
          atualizado_em: string
          chars_used: number
          requests_count: number
          user_id: string
          week_start: string
        }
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
      ai_agents: {
        Row: {
          id: string
          tenant_id: string
          tipo: 'suporte' | 'atendimento'
          nome: string
          ativo: boolean
          personalidade: string | null
          prompt: string | null
          transferir_apos_minutos: number
          horarios: Json
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          tenant_id: string
          tipo: 'suporte' | 'atendimento'
          nome?: string
          ativo?: boolean
          personalidade?: string | null
          prompt?: string | null
          transferir_apos_minutos?: number
          horarios?: Json
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          tenant_id?: string
          tipo?: 'suporte' | 'atendimento'
          nome?: string
          ativo?: boolean
          personalidade?: string | null
          prompt?: string | null
          transferir_apos_minutos?: number
          horarios?: Json
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      agent_knowledge: {
        Row: {
          id: string
          agent_id: string
          tenant_id: string
          titulo: string
          conteudo: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          agent_id: string
          tenant_id: string
          titulo: string
          conteudo?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          agent_id?: string
          tenant_id?: string
          titulo?: string
          conteudo?: string | null
          criado_em?: string
        }
        Relationships: []
      }
      agent_skills: {
        Row: {
          id: string
          agent_id: string
          tenant_id: string
          nome: string
          descricao: string | null
          webhook_url: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          agent_id: string
          tenant_id: string
          nome: string
          descricao?: string | null
          webhook_url?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          agent_id?: string
          tenant_id?: string
          nome?: string
          descricao?: string | null
          webhook_url?: string | null
          criado_em?: string
        }
        Relationships: []
      }
      routing_rules: {
        Row: {
          id: string
          tenant_id: string
          condicao: 'palavra_chave' | 'primeiro_contato' | 'horario' | 'sempre'
          valor: string | null
          destino: 'agente' | 'humano'
          agente_id: string | null
          ordem: number
          criado_em: string
        }
        Insert: {
          id?: string
          tenant_id: string
          condicao: 'palavra_chave' | 'primeiro_contato' | 'horario' | 'sempre'
          valor?: string | null
          destino: 'agente' | 'humano'
          agente_id?: string | null
          ordem?: number
          criado_em?: string
        }
        Update: {
          id?: string
          tenant_id?: string
          condicao?: 'palavra_chave' | 'primeiro_contato' | 'horario' | 'sempre'
          valor?: string | null
          destino?: 'agente' | 'humano'
          agente_id?: string | null
          ordem?: number
          criado_em?: string
        }
        Relationships: []
      }
      human_takeover_config: {
        Row: {
          tenant_id: string
          mensagem: string | null
          atualizado_em: string
        }
        Insert: {
          tenant_id: string
          mensagem?: string | null
          atualizado_em?: string
        }
        Update: {
          tenant_id?: string
          mensagem?: string | null
          atualizado_em?: string
        }
        Relationships: []
      }
      whatsapp_api_configs: {
        Row: {
          id: string
          tenant_id: string
          provider: 'w-api' | 'z-api' | 'evolution' | 'custom'
          nome: string
          base_url: string
          instance_id: string | null
          token: string
          token_masked: string
          client_token: string | null
          client_token_masked: string
          ativo: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          tenant_id: string
          provider: 'w-api' | 'z-api' | 'evolution' | 'custom'
          nome: string
          base_url: string
          instance_id?: string | null
          token: string
          token_masked?: string
          client_token?: string | null
          client_token_masked?: string
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          tenant_id?: string
          provider?: 'w-api' | 'z-api' | 'evolution' | 'custom'
          nome?: string
          base_url?: string
          instance_id?: string | null
          token?: string
          token_masked?: string
          client_token?: string | null
          client_token_masked?: string
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          atualizado_em: string
          avatar_url: string | null
          canal: string | null
          chat_id: string
          criado_em: string
          custo: number | null
          empresa: string | null
          ia_pausada: boolean
          id: string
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
        Insert: {
          atualizado_em?: string
          avatar_url?: string | null
          canal?: string | null
          chat_id: string
          criado_em?: string
          custo?: number | null
          empresa?: string | null
          ia_pausada?: boolean
          id?: string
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
          atualizado_em?: string
          avatar_url?: string | null
          canal?: string | null
          chat_id?: string
          criado_em?: string
          custo?: number | null
          empresa?: string | null
          ia_pausada?: boolean
          id?: string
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
            foreignKeyName: "contacts_session_id_tenant_id_fkey"
            columns: ["session_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_sessions"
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
      messages: {
        Row: {
          contact_id: string
          conteudo: string | null
          criado_em: string
          direcao: Database["public"]["Enums"]["msg_direcao"]
          enviada_em: string | null
          external_id: string | null
          id: string
          media_mimetype: string | null
          media_url: string | null
          remetente: Database["public"]["Enums"]["msg_remetente"]
          tenant_id: string
          tipo: Database["public"]["Enums"]["msg_tipo"]
        }
        Insert: {
          contact_id: string
          conteudo?: string | null
          criado_em?: string
          direcao: Database["public"]["Enums"]["msg_direcao"]
          enviada_em?: string | null
          external_id?: string | null
          id?: string
          media_mimetype?: string | null
          media_url?: string | null
          remetente: Database["public"]["Enums"]["msg_remetente"]
          tenant_id: string
          tipo?: Database["public"]["Enums"]["msg_tipo"]
        }
        Update: {
          contact_id?: string
          conteudo?: string | null
          criado_em?: string
          direcao?: Database["public"]["Enums"]["msg_direcao"]
          enviada_em?: string | null
          external_id?: string | null
          id?: string
          media_mimetype?: string | null
          media_url?: string | null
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
      pipeline_stages: {
        Row: {
          cor: string
          id: string
          is_inicial: boolean
          nome: string
          ordem: number
          tenant_id: string
          tipo: string
        }
        Insert: {
          cor?: string
          id?: string
          is_inicial?: boolean
          nome: string
          ordem?: number
          tenant_id: string
          tipo?: string
        }
        Update: {
          cor?: string
          id?: string
          is_inicial?: boolean
          nome?: string
          ordem?: number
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
      products: {
        Row: {
          ativo: boolean
          atualizado_em: string
          busca: unknown
          categoria: string | null
          criado_em: string
          descricao: string | null
          estoque: number | null
          extra: Json
          id: string
          imagem_url: string | null
          nome: string
          preco: number | null
          sku: string | null
          tenant_id: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          busca?: unknown
          categoria?: string | null
          criado_em?: string
          descricao?: string | null
          estoque?: number | null
          extra?: Json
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
          busca?: unknown
          categoria?: string | null
          criado_em?: string
          descricao?: string | null
          estoque?: number | null
          extra?: Json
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
          criado_em: string
          id: string
          is_super_admin: boolean
          nome: string | null
        }
        Insert: {
          avatar_url?: string | null
          criado_em?: string
          id: string
          is_super_admin?: boolean
          nome?: string | null
        }
        Update: {
          avatar_url?: string | null
          criado_em?: string
          id?: string
          is_super_admin?: boolean
          nome?: string | null
        }
        Relationships: []
      }
      tenant_members: {
        Row: {
          criado_em: string
          role: Database["public"]["Enums"]["member_role"]
          tenant_id: string
          user_id: string
        }
        Insert: {
          criado_em?: string
          role?: Database["public"]["Enums"]["member_role"]
          tenant_id: string
          user_id: string
        }
        Update: {
          criado_em?: string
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
          criado_em: string
          horario_funcionamento: Json | null
          ia_ativa: boolean
          ia_prompt: string | null
          id: string
          nome: string
          plano: string
          slug: string | null
          timezone: string
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          horario_funcionamento?: Json | null
          ia_ativa?: boolean
          ia_prompt?: string | null
          id?: string
          nome: string
          plano?: string
          slug?: string | null
          timezone?: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          horario_funcionamento?: Json | null
          ia_ativa?: boolean
          ia_prompt?: string | null
          id?: string
          nome?: string
          plano?: string
          slug?: string | null
          timezone?: string
        }
        Relationships: []
      }
      whatsapp_session_secrets: {
        Row: {
          session_id: string
          webhook_secret: string
        }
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
        ]
      }
      whatsapp_sessions: {
        Row: {
          atualizado_em: string
          criado_em: string
          id: string
          nome_perfil: string | null
          numero: string | null
          session_name: string
          status: Database["public"]["Enums"]["sessao_status"]
          tenant_id: string
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome_perfil?: string | null
          numero?: string | null
          session_name: string
          status?: Database["public"]["Enums"]["sessao_status"]
          tenant_id: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome_perfil?: string | null
          numero?: string | null
          session_name?: string
          status?: Database["public"]["Enums"]["sessao_status"]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_tenant: { Args: { p_nome: string }; Returns: string }
      dashboard_metrics: {
        Args: { p_dias?: number; p_tenant: string }
        Returns: Json
      }
      has_role: {
        Args: { roles: Database["public"]["Enums"]["member_role"][]; t: string }
        Returns: boolean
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
      get_ai_weekly_usage: { Args: never; Returns: Json }
      is_member: { Args: { t: string }; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      admin_platform_stats: { Args: never; Returns: Json }
      admin_list_users: {
        Args: never
        Returns: Array<{
          id: string
          email: string
          nome: string
          is_super_admin: boolean
          created_at: string
          last_sign_in_at: string | null
          workspaces: Json
        }>
      }
      admin_toggle_super_admin: {
        Args: { p_user_id: string; p_is_super: boolean }
        Returns: undefined
      }
      admin_assign_user_tenant: {
        Args: {
          p_user_id: string
          p_tenant_id: string
          p_role?: Database["public"]["Enums"]["member_role"]
        }
        Returns: undefined
      }
      admin_remove_user_tenant: {
        Args: { p_user_id: string; p_tenant_id: string }
        Returns: undefined
      }
      admin_update_tenant: {
        Args: { p_tenant_id: string; p_plano: string; p_ia_ativa: boolean }
        Returns: undefined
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

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']

export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']

export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']

export type Enums<T extends keyof Database['public']['Enums']> =
  Database['public']['Enums'][T]
