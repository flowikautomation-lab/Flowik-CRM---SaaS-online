ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS arquivado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS arquivado_em timestamptz;

CREATE INDEX IF NOT EXISTS idx_contacts_tenant_arquivado_msg
  ON public.contacts (tenant_id, arquivado, ultima_msg_em DESC);
