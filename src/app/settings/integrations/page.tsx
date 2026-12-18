"use client";

import { AppShell } from "@/components/crm/AppShell";
import { IntegrationsManager } from "@/components/integrations/IntegrationsManager";

export default function SettingsIntegrationsPage() {
  return (
    <AppShell allowWithoutActiveSubscription>
      {() => <IntegrationsManager />}
    </AppShell>
  );
}
