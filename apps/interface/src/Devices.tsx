import { useCallback, useEffect, useState } from "react";
import { Tv, Globe, Laptop, MonitorSmartphone, Pencil, Plus, ShieldAlert, Smartphone, Tablet, Unplug } from "lucide-react";
import { api, type Device, type DeviceKind, type PairRequest } from "./api";
import { Dialog } from "./Dialog";
import { Button, Empty, IconButton, Spinner } from "./ui";

const KIND: Record<DeviceKind, { icon: typeof Smartphone; label: string }> = {
  iphone: { icon: Smartphone, label: "iPhone" },
  ipad: { icon: Tablet, label: "iPad" },
  android: { icon: Smartphone, label: "Android" },
  computer: { icon: Laptop, label: "Ordinateur" },
  tv: { icon: Tv, label: "TV" },
  browser: { icon: Globe, label: "Navigateur" },
};

function seen(d: Device): { text: string; live: boolean } {
  if (d.phoneOnline || d.piloting) return { text: d.piloting ? "Pilote ce PC en ce moment" : "Connecté (app ouverte)", live: true };
  if (!d.lastSeen) return { text: "Jamais vu depuis l'appairage", live: false };
  const s = (Date.now() - d.lastSeen) / 1000;
  if (s < 90) return { text: "Actif à l'instant", live: true };
  const when =
    s < 3600 ? `il y a ${Math.round(s / 60)} min` : s < 86400 ? `il y a ${Math.round(s / 3600)} h` : new Date(d.lastSeen).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  return { text: `Vu ${when}`, live: false };
}

export function Devices() {
  const [list, setList] = useState<Device[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Device | null>(null);
  const [revoking, setRevoking] = useState<Device | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.devices().then(setList).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  if (error) return <p className="p-8 text-red-500">{error}</p>;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-2 pb-6 sm:px-8 md:pt-4 animate-rise">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="display hidden text-4xl md:block">Appareils</h1>
          <p className="mt-2.5 text-sm text-muted-foreground">Les téléphones et navigateurs qui ont accès à ce PC. Safari et l'app ont chacun leur ligne : tu peux en déconnecter un sans toucher à l'autre.</p>
        </div>
        <a href="#/pair">
          <Button variant="primary" icon={<Plus className="size-4" />}>Ajouter</Button>
        </a>
      </div>

      {!list ? (
        <div className="flex justify-center p-16"><Spinner className="size-6 text-faint" /></div>
      ) : list.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line">
          <Empty icon={<MonitorSmartphone className="size-6" />} title="Aucun appareil appairé">
            <a className="text-brand" href="#/pair">Connecte ton téléphone</a> pour parcourir ce PC depuis ton téléphone.
          </Empty>
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
          {list.map((d) => {
            const K = KIND[d.kind] ?? KIND.browser;
            const st = seen(d);
            return (
              <li key={d.id} className="flex items-center gap-4 px-4 py-3.5">
                <div className="relative flex size-11 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <K.icon className="size-5" />
                  <span className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-panel ${st.live ? "bg-emerald-500" : "bg-faint/50"}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{d.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {d.model && d.model !== K.label ? d.model : K.label}
                    {d.os ? ` · ${d.os}` : ""} · {st.text}
                    {d.lastIp ? ` · ${d.lastIp}` : ""}
                  </p>
                </div>
                <IconButton label={`Renommer ${d.name}`} onClick={() => { setRenaming(d); setName(d.name); }}>
                  <Pencil className="size-4" />
                </IconButton>
                <IconButton label={`Déconnecter ${d.name}`} onClick={() => setRevoking(d)} className="hover:text-red-500">
                  <Unplug className="size-4" />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title="Renommer l'appareil"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(null)}>Annuler</Button>
            <Button
              variant="primary"
              disabled={busy || !name.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  await api.renameDevice(renaming!.id, name.trim());
                  setRenaming(null);
                  load();
                } finally {
                  setBusy(false);
                }
              }}
            >
              Renommer
            </Button>
          </>
        }
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          className="h-10 w-full rounded-xl border border-line bg-panel px-3 text-sm outline-none focus:border-brand"
          placeholder="Téléphone de Léa"
        />
      </Dialog>

      <Dialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        title={`Déconnecter « ${revoking?.name ?? ""} » ?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRevoking(null)}>Annuler</Button>
            <Button
              variant="primary"
              className="bg-red-600 shadow-red-600/30 hover:bg-red-700"
              onClick={async () => {
                await api.revokeDevice(revoking!.id);
                setRevoking(null);
                load();
              }}
            >
              Déconnecter
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Cet appareil perd immédiatement l'accès à ce PC (dossiers, pilotage). Pour le reconnecter, il faudra l'appairer de nouveau avec le code.
        </p>
      </Dialog>
    </div>
  );
}

/** On the PC: pops up whenever a device asks to be paired. */
/** A phone would like to pilot this PC: it is off until someone here says yes. */
export function PilotRequest() {
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const tick = () => api.remoteStatus().then((s) => alive && setName(s.asking)).catch(() => {});
    tick();
    const t = setInterval(tick, 2500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  const answer = async (on: boolean) => {
    setBusy(true);
    await api.setRemote(on).catch(() => {});
    setName(null);
    setBusy(false);
  };
  return (
    <Dialog
      open={!!name}
      onClose={() => answer(false)}
      title="Pilotage"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={() => answer(false)}>Refuser</Button>
          <Button variant="primary" disabled={busy} onClick={() => answer(true)}>Activer le pilotage</Button>
        </>
      }
    >
      <div className="pt-1 text-sm">
        <p className="text-base font-semibold">« {name} » voudrait piloter ce PC</p>
        <p className="mt-2 text-muted-foreground">Tes appareils connectés verront l'écran et contrôleront la souris et le clavier. Tu peux l'arrêter quand tu veux dans Réglages › Pilotage.</p>
      </div>
    </Dialog>
  );
}

export function PairRequests() {
  const [queue, setQueue] = useState<PairRequest[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const tick = () => api.pendingPairs().then((l) => alive && setQueue(l)).catch(() => {});
    tick();
    const t = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  const r = queue[0];
  const respond = async (approve: boolean) => {
    if (!r) return;
    setBusy(true);
    try {
      await api.answerPair(r.id, approve);
    } catch {
      /* expired meanwhile */
    }
    setQueue((q) => q.filter((x) => x.id !== r.id));
    setBusy(false);
  };
  const K = r ? KIND[r.kind] ?? KIND.browser : KIND.browser;
  return (
    <Dialog
      open={!!r}
      onClose={() => respond(false)}
      title="Nouvel appareil"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={() => respond(false)}>Refuser</Button>
          <Button variant="primary" disabled={busy} onClick={() => respond(true)}>Autoriser</Button>
        </>
      }
    >
      {r && (
        <div className="flex items-start gap-4 pt-1">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <K.icon className="size-6" />
          </div>
          <div className="text-sm">
            <p className="text-base font-semibold">« {r.name} » veut se connecter</p>
            <p className="mt-1 text-muted-foreground">
              {K.label}
              {r.model ? ` · ${r.model}` : ""} · adresse {r.ip}
            </p>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-sunken p-3 text-muted-foreground">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
              Autorise seulement si c'est toi qui viens de saisir le code sur cet appareil. Il pourra parcourir tes dossiers partagés. Pour qu'il pilote aussi ce PC, il faudra l'activer toi-même.
            </p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
