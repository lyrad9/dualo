import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { api } from "./api";
import { Button } from "./ui";

/**
 * PC only: Dualo needs Windows firewall rules (its server and the AirPlay receiver) so phones can
 * reach it on any network. If some are missing, one button asks Windows once and adds them.
 */
export function FirewallBanner() {
  const [missing, setMissing] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.firewall().then((r) => setMissing(r.missing)).catch(() => setMissing([]));
  }, []);

  if (!missing?.length) return null;
  return (
    <div data-notice className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center md:mt-8">
      <ShieldAlert className="size-6 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="flex-1 text-sm">
        <p className="font-semibold">Autorise Dualo sur le réseau</p>
        <p className="text-muted-foreground">
          Sans ça, le pare-feu de Windows empêche ton téléphone de joindre ce PC (fichiers, recopie AirPlay). Windows va te demander une
          confirmation, une seule fois.
        </p>
      </div>
      <Button
        variant="primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await api.firewallAllow();
            setMissing(r.missing);
            if (r.missing.length) toast.error("Autorisation refusée ou incomplète : réessaie et accepte la demande de Windows.");
            else toast.success("C'est autorisé : tes appareils peuvent joindre ce PC.");
          } catch (e) {
            toast.error((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "En attente de Windows…" : "Autoriser"}
      </Button>
    </div>
  );
}
