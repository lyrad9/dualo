import { useEffect, useState } from "react";
import { Copy, Globe } from "lucide-react";
import { toast } from "sonner";
import { api, type RemoteAccess } from "./api";
import { Button } from "./ui";
import { Switch } from "@/components/ui/switch";

const TEXT: Record<RemoteAccess["state"], string> = {
  off: "Désactivé : Dualo n'est joignable que sur le Wi-Fi de la maison.",
  starting: "Ouverture du tunnel…",
  on: "Actif : tes appareils appairés joignent ce PC par Internet.",
  error: "Le tunnel ne s'ouvre pas pour l'instant, nouvel essai automatique.",
  missing: "Le programme du tunnel (cloudflared) n'est pas installé : ajoute-le dans Composants, plus haut.",
};

/** Links a phone from afar, with nobody at the PC. */
function Password({ set, onChange }: { set: boolean; onChange: (s: RemoteAccess) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const save = async (password: string) => {
    setError("");
    try {
      onChange(await api.setAwayPassword(password));
      setOpen(false);
      setValue("");
      toast.success(password ? "Mot de passe enregistré" : "Mot de passe retiré");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="font-medium">Mot de passe hors domicile</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {set
              ? "Réglé : un nouveau téléphone se relie avec, sans personne devant ce PC."
              : "Sans lui, relier un nouveau téléphone demande de cliquer « Autoriser » sur ce PC."}
          </p>
        </div>
        {!open && <Button onClick={() => setOpen(true)}>{set ? "Changer" : "Choisir"}</Button>}
        {set && !open && <Button variant="ghost" onClick={() => void save("")}>Retirer</Button>}
      </div>
      {open && (
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save(value);
          }}
        >
          <input
            type="password"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="new-password"
            aria-label="Nouveau mot de passe"
            placeholder="10 caractères au moins"
            className="h-10 min-w-0 flex-1 basis-52 rounded-xl border border-line bg-panel px-3 text-sm outline-none focus:border-brand"
          />
          <Button type="submit" variant="primary" disabled={value.length < 10}>Enregistrer</Button>
          <Button type="button" variant="ghost" onClick={() => (setOpen(false), setValue(""), setError(""))}>Annuler</Button>
          <p className="basis-full text-xs text-muted-foreground">Choisis-le unique : il donne accès à tes dossiers partagés, et au pilotage si tu l'as activé.</p>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** PC settings: access from outside home (encrypted Cloudflare tunnel). */
export function RemoteAccessSettings() {
  const [s, setS] = useState<RemoteAccess | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => api.remoteAccess().then((r) => !stop && setS(r)).catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);
  if (!s || !s.available) return null;
  return (
    <section className="mt-10">
      <div className="flex items-start gap-4">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <Globe className="size-4.5" />
        </div>
        <div className="flex-1">
          <h2 className="font-semibold">Accès hors domicile</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Utilise Dualo quand le téléphone et ce PC ne sont pas sur le même Wi-Fi (4G, partage de connexion, ailleurs), par un tunnel chiffré (Cloudflare, gratuit). Seuls tes appareils appairés y
            ont accès, avec leur clé ; les réglages restent réservés à ce PC.
          </p>
        </div>
        <Switch checked={s.enabled} aria-label="Accès hors domicile" onCheckedChange={async (v) => setS(await api.setRemoteAccess(v))} />
      </div>
      {s.enabled && (
        <div className={`mt-4 rounded-2xl border px-4 py-3 text-sm ${s.state === "on" ? "border-emerald-500/30 bg-emerald-500/5" : "border-line bg-panel"}`}>
          <p className="font-medium">{TEXT[s.state]}</p>
          {s.detail && s.state !== "on" && <p className="mt-1 text-muted-foreground">{s.detail}</p>}
          {s.url && (
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-sunken px-2.5 py-1.5 text-xs">{s.url}</code>
              <button
                aria-label="Copier l'adresse"
                className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-hover hover:text-fg"
                onClick={() => {
                  void navigator.clipboard?.writeText(s.url).then(() => toast.success("Adresse copiée"));
                }}
              >
                <Copy className="size-4" />
              </button>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            L'adresse change à chaque démarrage du PC : l'app du téléphone la reçoit toute seule quand elle est connectée, et bascule d'elle-même entre
            le Wi-Fi et Internet.
          </p>
          <Password set={s.password} onChange={setS} />
        </div>
      )}
    </section>
  );
}
