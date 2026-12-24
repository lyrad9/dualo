import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, CheckCheck, FileUp, MonitorSmartphone, Smartphone, Trash2, AppWindow, Info } from "lucide-react";
import { toast } from "sonner";
import { api, type IphoneNotify, type IphoneNotifyStatus, type Note, type WinApp } from "./api";
import { pcOs } from "./os";
import { Button, Empty, Spinner } from "./ui";
import { Switch } from "@/components/ui/switch";

const ICON: Record<Note["kind"], typeof Bell> = {
  file: FileUp,
  pair: Smartphone,
  remote: MonitorSmartphone,
  device: Smartphone,
  windows: AppWindow,
  iphone: Smartphone,
  info: Info,
};

export function ago(ms: number): string {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Polls this device's notification feed; new ones pop up as toasts. */
export function useNotifications(enabled: boolean) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [unread, setUnread] = useState(0);
  const last = useRef(-1);

  const refresh = useCallback(async () => {
    try {
      const f = await api.notifications(0);
      setNotes(f.notes);
      setUnread(f.unread);
      const newest = f.notes[0]?.id ?? 0;
      if (last.current >= 0) {
        // Toast only what arrived since the previous poll (not the history at start-up).
        for (const n of f.notes.filter((x) => x.id > last.current).reverse()) {
          toast(n.app ? `${n.app} · ${n.title}` : n.title, {
            description: n.body || undefined,
            action: n.link ? { label: "Voir", onClick: () => (location.hash = n.link!) } : undefined,
          });
        }
      }
      last.current = Math.max(last.current, newest);
    } catch {
      /* offline: try again later */
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [enabled, refresh]);

  return { notes, unread, refresh };
}

export function NotificationsPage({ feed }: { feed: ReturnType<typeof useNotifications> }) {
  const { notes, unread, refresh } = feed;
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    refresh().then(() => setLoaded(true));
  }, [refresh]);
  // Opening the page marks everything as read.
  useEffect(() => {
    if (unread > 0) api.markNotificationsRead().then(refresh).catch(() => {});
  }, [unread, refresh]);

  return (
    <div className="in-[.is-pc]:flex in-[.is-pc]:h-full in-[.is-pc]:flex-col">
      <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pt-2 pb-3 sm:px-8 md:pt-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="display hidden text-4xl md:block">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">Ce qui se passe entre tes appareils : fichiers reçus, nouveaux appareils, pilotage, notifications choisies.</p>
        </div>
        {notes.length > 0 && (
          <div className="flex gap-1">
            <Button variant="ghost" icon={<CheckCheck className="size-4" />} onClick={() => api.markNotificationsRead().then(refresh)}>
              <span className="hidden sm:inline">Tout lu</span>
            </Button>
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => api.clearNotifications().then(refresh)}>
              <span className="hidden sm:inline">Effacer</span>
            </Button>
          </div>
        )}
      </div>

      </div>
      <div className="page-scroll flex-1 [scrollbar-gutter:stable_both-edges]">
      <div className="mx-auto w-full max-w-3xl px-4 pt-2 pb-6 sm:px-8 animate-rise">
      {!loaded ? (
        <div className="flex justify-center p-16"><Spinner className="size-6 text-faint" /></div>
      ) : notes.length === 0 ? (
        <div className="mt-2 rounded-2xl border border-dashed">
          <Empty icon={<BellOff className="size-6" />} title="Rien pour l'instant">
            Les fichiers reçus, les nouveaux appareils et le pilotage s'afficheront ici.
          </Empty>
        </div>
      ) : (
        <ul className="mt-2 divide-y overflow-hidden rounded-2xl border bg-card">
          {notes.map((n) => {
            const I = ICON[n.kind] ?? Info;
            const body = (
              <>
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <I className="size-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {n.app && <span className="mr-1.5 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{n.app}</span>}
                    {n.title}
                  </p>
                  {n.body && <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-sm text-muted-foreground">{n.body}</p>}
                </div>
                <span className="shrink-0 text-xs text-faint">{ago(n.at)}</span>
              </>
            );
            return (
              <li key={n.id}>
                {n.link ? (
                  <a href={n.link} className="flex items-start gap-3 px-4 py-3.5 hover:bg-hover">{body}</a>
                ) : (
                  <div className="flex items-start gap-3 px-4 py-3.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      </div>
      </div>
    </div>
  );
}

/** Settings (PC): which Windows apps may notify the phones. */
export function WinNotifySettings() {
  const [apps, setApps] = useState<WinApp[] | null>(null);
  useEffect(() => {
    api.winApps().then(setApps).catch(() => setApps([]));
  }, []);
  return (
    <section className="mt-10">
      <h2 className="font-semibold">Notifications {pcOs() === "linux" ? "de Linux" : "Windows"} sur le téléphone</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Choisis les apps dont les notifications sont envoyées à tes téléphones. Elles s'affichent quand l'app Dualo est ouverte sur le téléphone (et à son ouverture, dans l'onglet Notifications).
      </p>
      <ul className="mt-4 divide-y overflow-hidden rounded-2xl border bg-card">
        {!apps ? (
          <li className="flex justify-center p-6"><Spinner className="size-5 text-faint" /></li>
        ) : apps.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm text-muted-foreground">Aucune app n'a encore envoyé de notification sur ce PC.</li>
        ) : (
          apps.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <AppWindow className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.name}</p>
                <p className="truncate text-xs text-muted-foreground">{a.count} notification{a.count > 1 ? "s" : ""} récente{a.count > 1 ? "s" : ""}</p>
              </div>
              <Switch
                checked={a.enabled}
                aria-label={`Envoyer les notifications de ${a.name}`}
                onCheckedChange={async (v) => setApps(await api.setWinApp(a.id, v))}
              />
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

const STATE_TEXT: Record<IphoneNotifyStatus["state"], string> = {
  off: "Désactivé.",
  missing: "Le programme Bluetooth de Dualo est absent de cette installation.",
  searching: "En attente de l'iPhone…",
  connecting: "Connexion à l'iPhone…",
  connected: "Connecté : les notifications de l'iPhone arrivent sur ce PC.",
  "no-ancs": "L'iPhone ne partage pas ses notifications.",
  denied: "L'iPhone a refusé le partage des notifications.",
  error: "Problème avec le Bluetooth.",
};

/** iPhone notifications on the PC, over Bluetooth (PC settings). */
export function IphoneNotifySettings() {
  const [data, setData] = useState<IphoneNotify | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => api.iphoneNotify().then((d) => !stop && setData(d)).catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);
  if (!data || !data.status.available) return null;
  const st = data.status;
  const ok = st.state === "connected";
  return (
    <section className="mt-10">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h2 className="font-semibold">Notifications de l'iPhone sur ce PC</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Par Bluetooth, comme une montre connectée : WhatsApp, Messages, appels… s'affichent sur le PC, même quand l'app Dualo est fermée sur l'iPhone.
          </p>
        </div>
        <Switch checked={st.enabled} aria-label="Recevoir les notifications de l'iPhone" onCheckedChange={async (v) => setData(await api.setIphoneNotify({ enabled: v }))} />
      </div>
      {st.enabled && (
        <div className={`mt-4 rounded-2xl border px-4 py-3 text-sm ${ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-line bg-panel"}`}>
          <p className="font-medium">
            {st.device ? `${st.device} · ` : ""}
            {STATE_TEXT[st.state]}
          </p>
          {st.detail && !ok && <p className="mt-1 text-muted-foreground">{st.detail}</p>}
          {!ok && (
            <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-muted-foreground">
              <li>Sur le PC : Paramètres › Bluetooth et appareils › Ajouter un appareil › Bluetooth, et choisis ton iPhone (Bluetooth activé sur l'iPhone, écran Réglages › Bluetooth ouvert).</li>
              <li>Confirme le même code sur les deux appareils.</li>
              <li>Sur l'iPhone : Réglages › Bluetooth › (i) à côté de ce PC › active « Partager les notifications système ».</li>
            </ol>
          )}
        </div>
      )}
      {st.enabled && data.apps.length > 0 && (
        <ul className="mt-4 divide-y overflow-hidden rounded-2xl border bg-card">
          {data.apps.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <Smartphone className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.name}</p>
                <p className="truncate text-xs text-muted-foreground">{a.count} notification{a.count > 1 ? "s" : ""}</p>
              </div>
              <Switch
                checked={a.on}
                aria-label={`Afficher les notifications de ${a.name}`}
                onCheckedChange={async (v) => setData(await api.setIphoneNotify({ app: a.id, on: v }))}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
