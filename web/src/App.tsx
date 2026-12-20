import { toast } from "sonner";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Folder, FolderOpen, Images, MonitorSmartphone, QrCode, Settings as Gear, Smartphone, Users, WifiOff, Bell, Tv, Clipboard as ClipIcon, Music2, History as HistoryIcon, Zap, BellRing, Video } from "lucide-react";
import { NotificationsPage, useNotifications } from "./Notifications";
import { api, ApiError, setPhoneDevice, type PhoneStatus, type Root, type Status } from "./api";
import { Devices, PairRequests } from "./Devices";
import { Join } from "./Join";
import { ClipboardPage } from "./Clipboard";
import { Player } from "./Player";
import { FirewallBanner } from "./FirewallBanner";
import { BatteryBadge } from "./BatteryBadge";
import { HistoryPage } from "./History";
import { QuickActionsPage } from "./QuickActions";
import { CameraSend, WebcamView } from "./Camera";
import { Explorer } from "./Explorer";
import { Pair } from "./Pair";
import { Remote } from "./Remote";
import { Screen } from "./Screen";
import { IphoneScreen } from "./IphoneScreen";
import { PhoneFiles, PhoneGallery, usePhoneStatus } from "./Phone";
import { href, useRoute, type Route } from "./router";
import { Settings } from "./Settings";
import { Button, Empty, Logo, Mark, Spinner } from "./ui";
import { UploadProvider } from "./Uploads";

/** Set by the iPhone app when this interface runs inside it: no "iPhone" section then. */
const IN_APP = typeof window !== "undefined" && (window as unknown as { DUALO_APP?: boolean }).DUALO_APP === true;

export function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [roots, setRoots] = useState<Root[] | null>(null);
  const [offline, setOffline] = useState<string | null>(null);

  const loadRoots = useCallback(() => {
    api.roots().then(setRoots).catch(() => setRoots([]));
  }, []);

  useEffect(() => {
    api
      .status()
      .then((s) => {
        setStatus(s);
        if (s.authorized) loadRoots();
      })
      .catch((e: ApiError) => setOffline(e.message));
  }, [loadRoots]);

  if (offline) {
    return (
      <Center>
        <Empty icon={<WifiOff className="size-6" />} title="PC injoignable">
          <p>{offline}</p>
          <Button className="mt-4" onClick={() => location.reload()}>Réessayer</Button>
        </Empty>
      </Center>
    );
  }
  if (!status) {
    return (
      <Center>
        <Spinner className="size-6 text-faint" />
      </Center>
    );
  }
  return <Shell status={status} roots={roots} loadRoots={loadRoots} />;
}

function Shell({ status, roots, loadRoots }: { status: Status; roots: Root[] | null; loadRoots: () => void }) {
  const route = useRoute();
  const phone = usePhoneStatus(status.authorized && !IN_APP);
  const feed = useNotifications(status.authorized);
  // Several phones open at once: the "iPhone" pages show the one picked in the sidebar.
  // Remembered, so a phone that connects later (or a restart) never takes its place.
  const [picked, setPickedState] = useState<string | null>(() => {
    try {
      return localStorage.getItem("dualo.phone");
    } catch {
      return null;
    }
  });
  const setPicked = (id: string) => {
    setPickedState(id);
    try {
      localStorage.setItem("dualo.phone", id);
    } catch {
      /* private mode */
    }
  };
  const phones = phone.phones ?? [];
  // Not picked yet (or gone): stay on the phone connected first, not the newest one.
  const current = phones.find((p) => p.deviceId === picked) ?? [...phones].sort((a, b) => a.connectedAt - b.connectedAt)[0];
  setPhoneDevice(phones.length > 1 && current ? current.deviceId : null);
  const shown: PhoneStatus = current ? { ...phone, name: current.name, model: current.model, deviceId: current.deviceId, battery: current.battery } : phone;
  if (route.name === "join") return <Join initialCode={route.code} />;
  if (!status.authorized || route.name === "unpaired") return <Join />;
  if (route.name === "screen") {
    if (status.local) {
      return (
        <Center>
          <Empty icon={<MonitorSmartphone className="size-6" />} title="À ouvrir sur la TV ou l'iPhone">
            <p>Pour afficher l'écran de ce PC sur une TV : ouvre l'adresse de ce PC dans le navigateur de la TV et tape le code de « Connecter un appareil ».</p>
            <a className="mt-4 inline-block text-brand" href="#/">Retour</a>
          </Empty>
        </Center>
      );
    }
    return <Screen onExit={() => (history.length > 1 ? history.back() : (location.hash = "#/"))} />;
  }
  if (route.name === "remote") {
    if (status.local) {
      return (
        <Center>
          <Empty icon={<MonitorSmartphone className="size-6" />} title="À ouvrir depuis l'iPhone">
            <p>Le pilotage sert à contrôler ce PC depuis ton iPhone : ouvre Dualo sur l'iPhone, puis « Piloter le PC ».</p>
            <a className="mt-4 inline-block text-brand" href="#/">Retour</a>
          </Empty>
        </Center>
      );
    }
    return <Remote onExit={() => (history.length > 1 ? history.back() : (location.hash = "#/"))} />;
  }

  const pcOnly = (node: ReactNode) => (status.local ? node : <Empty icon={<Gear className="size-6" />} title="Réservé au PC">Ouvre Dualo sur ton PC pour accéder à cette page.</Empty>);

  let page: ReactNode;
  let title = status.deviceName;
  let back: Route | null = null;
  if (route.name === "pc") {
    page = <Explorer root={route.root} path={route.path} />;
    const root = roots?.find((r) => r.id === route.root);
    const parts = route.path ? route.path.split("/") : [];
    title = parts.at(-1) ?? root?.name ?? "";
    back = parts.length ? { name: "pc", root: route.root, path: parts.slice(0, -1).join("/") } : { name: "home" };
  } else if (route.name === "phone") {
    page = <PhoneGallery key={current?.deviceId} status={shown} />;
    title = "Galerie de l'iPhone";
    back = { name: "home" };
  } else if (route.name === "phonefiles") {
    page = <PhoneFiles key={current?.deviceId} status={shown} path={route.path} />;
    const parts = route.path ? route.path.split("/") : [];
    title = parts.at(-1) ?? "Documents de l'iPhone";
    back = parts.length ? { name: "phonefiles", path: parts.slice(0, -1).join("/") } : { name: "home" };
  } else if (route.name === "pair") {
    page = pcOnly(<Pair />);
    title = "Connecter un appareil";
    back = { name: "home" };
  } else if (route.name === "iphone") {
    page = <IphoneScreen local={status.local} />;
    title = "Écran de l'iPhone";
    back = { name: "home" };
  } else if (route.name === "camera") {
    page = <CameraSend />;
    title = "Webcam pour le PC";
    back = { name: "home" };
  } else if (route.name === "webcam") {
    page = <WebcamView />;
    title = "Caméra du téléphone";
    back = { name: "home" };
  } else if (route.name === "actions") {
    page = <QuickActionsPage local={status.local} />;
    title = "Commandes";
    back = { name: "home" };
  } else if (route.name === "history") {
    page = <HistoryPage local={status.local} />;
    title = "Historique";
    back = { name: "home" };
  } else if (route.name === "player") {
    page = <Player />;
    title = "Télécommande";
    back = { name: "home" };
  } else if (route.name === "clipboard") {
    page = <ClipboardPage local={status.local} />;
    title = "Presse-papiers";
    back = { name: "home" };
  } else if (route.name === "notifications") {
    page = <NotificationsPage feed={feed} />;
    title = "Notifications";
    back = { name: "home" };
  } else if (route.name === "devices") {
    page = pcOnly(<Devices />);
    title = "Appareils";
    back = { name: "home" };
  } else if (route.name === "settings") {
    page = pcOnly(<Settings onRootsChanged={loadRoots} />);
    title = "Réglages";
    back = { name: "home" };
  } else {
    page = <Home status={status} roots={roots} phone={shown} />;
  }

  return (
    <UploadProvider>
      <div className="flex h-full">
        <Sidebar status={status} roots={roots} route={route} phone={shown} phones={phones} onPick={setPicked} unread={feed.unread} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileBar title={title} back={back} local={status.local} unread={feed.unread} />
          <main className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{page}</main>
        </div>
      </div>
      {status.local && <PairRequests />}
    </UploadProvider>
  );
}

function Center({ children }: { children: ReactNode }) {
  return <div className="flex h-full items-center justify-center">{children}</div>;
}

function Sidebar({
  status, roots, route, phone, phones, onPick, unread,
}: { status: Status; roots: Root[] | null; route: Route; phone: PhoneStatus; phones: NonNullable<PhoneStatus["phones"]>; onPick: (id: string) => void; unread: number }) {
  const item = (active: boolean) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${active ? "bg-selected font-medium text-brand" : "text-muted-foreground hover:bg-hover hover:text-fg"}`;
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-panel md:flex">
      <a href="#/" className="flex h-16 items-center px-5">
        <Logo />
      </a>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2 scrollbar-thin">
        <div>
          <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-faint uppercase">{status.deviceName}</p>
          <ul className="space-y-0.5">
            {!status.local && (
              <li>
                <a href="#/remote" className={item(false)}>
                  <MonitorSmartphone className="size-4.5" strokeWidth={1.75} />
                  <span className="truncate">Piloter le PC</span>
                </a>
              </li>
            )}
            {roots?.map((r) => (
              <li key={r.id}>
                <a href={href({ name: "pc", root: r.id, path: "" })} className={item(route.name === "pc" && route.root === r.id)}>
                  <Folder className="size-4.5" strokeWidth={1.75} />
                  <span className="truncate">{r.name}</span>
                </a>
              </li>
            ))}
            {roots?.length === 0 && <li className="px-3 py-1 text-sm text-faint">Aucun dossier partagé</li>}
          </ul>
        </div>
        {!IN_APP && (
          <div>
            <p className="flex items-center gap-2 px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-faint uppercase">
              <span className="truncate">{phone.connected ? phone.name ?? "iPhone" : "iPhone"}</span>
              <span className={`size-1.5 shrink-0 rounded-full ${phone.connected ? "bg-emerald-500" : "bg-faint/50"}`} aria-hidden="true" />
              {phone.connected && <BatteryBadge battery={phone.battery} className="ml-auto normal-case tracking-normal" />}
            </p>
            {phones.length > 1 && (
              <div className="mb-1 flex flex-wrap gap-1 px-2">
                {phones.map((p) => (
                  <button
                    key={p.deviceId}
                    onClick={() => onPick(p.deviceId)}
                    aria-pressed={p.deviceId === phone.deviceId}
                    className={`max-w-full truncate rounded-lg px-2 py-1 text-xs ${p.deviceId === phone.deviceId ? "bg-selected font-medium text-brand" : "bg-sunken text-muted-foreground hover:text-fg"}`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
            <ul className="space-y-0.5">
              <li>
                <a href="#/iphone" className={item(route.name === "iphone")}>
                  <MonitorSmartphone className="size-4.5" strokeWidth={1.75} /> Écran (AirPlay)
                </a>
              </li>
              <li>
                <a href="#/phone" className={item(route.name === "phone")}>
                  <Images className="size-4.5" strokeWidth={1.75} /> Galerie
                </a>
              </li>
              <li>
                <a href={href({ name: "phonefiles", path: "" })} className={item(route.name === "phonefiles")}>
                  <FolderOpen className="size-4.5" strokeWidth={1.75} /> Documents
                </a>
              </li>
              {status.local && (
                <li>
                  <a href="#/webcam" className={item(route.name === "webcam")}>
                    <Video className="size-4.5" strokeWidth={1.75} /> Caméra
                  </a>
                </li>
              )}
              {status.local && phone.connected && (
                <li>
                  <button
                    className={`${item(false)} w-full`}
                    onClick={() =>
                      api
                        .ringPhone(phone.deviceId)
                        .then(() => toast.success(`${phone.name ?? "L'iPhone"} sonne`))
                        .catch((e) => toast.error((e as Error).message))
                    }
                  >
                    <BellRing className="size-4.5" strokeWidth={1.75} /> Faire sonner
                  </button>
                </li>
              )}
            </ul>
            {!phone.connected && <p className="px-3 pt-1 text-xs text-faint">Ouvre l'app Dualo sur l'iPhone</p>}
          </div>
        )}
      </nav>
      {!status.local && (
        <div className="border-t border-line p-3">
          <a href="#/notifications" className={item(route.name === "notifications")}>
            <Bell className="size-4.5" strokeWidth={1.75} />
            <span className="flex-1">Notifications</span>
            {unread > 0 && <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">{unread}</span>}
          </a>
          <a href="#/clipboard" className={item(route.name === "clipboard")}>
            <ClipIcon className="size-4.5" strokeWidth={1.75} /> Presse-papiers
          </a>
          <a href="#/player" className={item(route.name === "player")}>
            <Music2 className="size-4.5" strokeWidth={1.75} /> Télécommande
          </a>
          <a href="#/history" className={item(route.name === "history")}>
            <HistoryIcon className="size-4.5" strokeWidth={1.75} /> Historique
          </a>
          <a href="#/actions" className={item(route.name === "actions")}>
            <Zap className="size-4.5" strokeWidth={1.75} /> Commandes
          </a>
        </div>
      )}
      {status.local && (
        <div className="space-y-0.5 border-t border-line p-3">
          <a href="#/notifications" className={item(route.name === "notifications")}>
            <Bell className="size-4.5" strokeWidth={1.75} />
            <span className="flex-1">Notifications</span>
            {unread > 0 && <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">{unread}</span>}
          </a>
          <a href="#/history" className={item(route.name === "history")}>
            <HistoryIcon className="size-4.5" strokeWidth={1.75} /> Historique
          </a>
          <a href="#/pair" className={item(route.name === "pair")}>
            <QrCode className="size-4.5" strokeWidth={1.75} /> Connecter un appareil
          </a>
          <a href="#/devices" className={item(route.name === "devices")}>
            <Users className="size-4.5" strokeWidth={1.75} /> Appareils
          </a>
          <a href="#/settings" className={item(route.name === "settings")}>
            <Gear className="size-4.5" strokeWidth={1.75} /> Réglages
          </a>
        </div>
      )}
    </aside>
  );
}

function MobileBar({ title, back, local, unread }: { title: string; back: Route | null; local: boolean; unread: number }) {
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-line bg-panel/90 backdrop-blur-xl md:hidden">
      <div className="flex h-13 items-center gap-1 px-2">
        {back ? (
          <a href={href(back)} className="inline-flex size-10 items-center justify-center rounded-xl text-brand" aria-label="Retour">
            <ChevronLeft className="size-6" />
          </a>
        ) : (
          <span className="flex size-10 items-center justify-center">
            <Mark className="size-6" />
          </span>
        )}
        <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</p>
        <a href="#/notifications" className="relative inline-flex size-10 items-center justify-center rounded-xl text-muted-foreground" aria-label={`Notifications${unread ? ` (${unread} non lues)` : ""}`}>
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-primary-foreground">{unread > 9 ? "9+" : unread}</span>
          )}
        </a>
        {local && !back && (
          <a href="#/settings" className="inline-flex size-10 items-center justify-center rounded-xl text-muted-foreground" aria-label="Réglages">
            <Gear className="size-5" />
          </a>
        )}
      </div>
    </header>
  );
}

function Home({ status, roots, phone }: { status: Status; roots: Root[] | null; phone: PhoneStatus }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10 animate-rise">
      <div className="hidden md:block">
        <p className="text-sm font-medium text-brand">{status.local ? "Ce PC" : "Connecté à"}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{status.deviceName}</h1>
      </div>

      {status.local && <FirewallBanner />}

      {!status.local && (
        <a
          href="#/remote"
          className="mb-6 flex items-center gap-4 overflow-hidden rounded-2xl bg-ink p-5 text-white transition-transform hover:-translate-y-0.5 md:mt-8 dark:bg-raised dark:ring-1 dark:ring-line"
        >
          <div className="flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-aqua">
            <MonitorSmartphone className="size-6" />
          </div>
          <div className="flex-1">
            <p className="font-semibold">Piloter le PC</p>
            <p className="text-sm text-white/60">Vois l'écran en direct, souris et clavier depuis ton téléphone.</p>
          </div>
          <ChevronRight className="size-5 text-white/50" />
        </a>
      )}

      {!status.local && (
        <a
          href="#/screen"
          className="mb-6 -mt-3 flex items-center gap-4 rounded-2xl border bg-card p-5 transition-transform hover:-translate-y-0.5 md:-mt-3"
        >
          <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <Tv className="size-6" />
          </div>
          <div className="flex-1">
            <p className="font-semibold">Afficher l'écran du PC</p>
            <p className="text-sm text-muted-foreground">Recopie ou second écran, sur cet appareil (TV, iPhone, tablette). Affichage seul.</p>
          </div>
          <ChevronRight className="size-5 text-faint" />
        </a>
      )}

      {!status.local && (
        <div className="mb-6 -mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { to: "#/player", icon: Music2, label: "Télécommande", hint: "Musique, vidéo, diapos" },
            { to: "#/actions", icon: Zap, label: "Commandes", hint: "Veille, verrou, arrêt…" },
            { to: "#/camera", icon: Video, label: "Webcam", hint: "Ta caméra sur le PC" },
            { to: "#/clipboard", icon: ClipIcon, label: "Presse-papiers", hint: "Texte, images" },
            { to: "#/history", icon: HistoryIcon, label: "Historique", hint: "Transferts" },
          ].map((t) => (
            <a
              key={t.to}
              href={t.to}
              className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-panel px-2 py-4 text-center transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
            >
              <div className="flex size-11 items-center justify-center rounded-xl bg-brand/10 text-brand">
                <t.icon className="size-5.5" strokeWidth={1.75} />
              </div>
              <p className="text-[13px] leading-tight font-semibold">{t.label}</p>
              <p className="text-[11px] leading-tight text-muted-foreground">{t.hint}</p>
            </a>
          ))}
        </div>
      )}

      <h2 className="mb-3 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase md:mt-8">Dossiers partagés</h2>
      {!roots ? (
        <Spinner className="size-5 text-faint" />
      ) : roots.length === 0 ? (
        <Empty icon={<Folder className="size-6" />} title="Aucun dossier partagé">
          {status.local ? <a className="text-brand" href="#/settings">Ajoute un dossier dans les réglages.</a> : "Ajoute des dossiers depuis le PC."}
        </Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roots.map((r) => (
            <li key={r.id}>
              <a
                href={href({ name: "pc", root: r.id, path: "" })}
                className="group flex items-center gap-4 rounded-2xl border border-line bg-panel p-4 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lg hover:shadow-brand/5"
              >
                <div className="flex size-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <Folder className="size-6" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.name}</p>
                  {r.path && <p className="truncate text-xs text-muted-foreground">{r.path}</p>}
                </div>
                <ChevronRight className="size-5 text-faint transition-transform group-hover:translate-x-0.5" />
              </a>
            </li>
          ))}
        </ul>
      )}

      {status.local && (
        <a
          href="#/pair"
          className="mt-8 flex items-center gap-4 overflow-hidden rounded-2xl bg-ink p-5 text-white transition-transform hover:-translate-y-0.5 dark:bg-raised dark:ring-1 dark:ring-line"
        >
          <div className="flex size-12 items-center justify-center rounded-xl bg-white/10">
            <QrCode className="size-6" />
          </div>
          <div className="flex-1">
            <p className="font-semibold">Connecter ton iPhone</p>
            <p className="text-sm text-white/60">Scanne un QR code, et parcours ce PC depuis ton téléphone.</p>
          </div>
          <ChevronRight className="size-5 text-white/50" />
        </a>
      )}

      {!IN_APP && (
        <a
          href="#/phone"
          className={`mt-3 flex items-center gap-4 rounded-2xl border p-5 transition-all hover:-translate-y-0.5 ${phone.connected ? "border-line bg-panel hover:border-brand/40" : "border-dashed border-line text-muted-foreground"}`}
        >
          <div className={`flex size-12 items-center justify-center rounded-xl ${phone.connected ? "bg-aqua/15 text-teal-600 dark:text-aqua" : "bg-sunken"}`}>
            <Smartphone className="size-6" />
          </div>
          <div className="flex-1">
            <p className="flex items-center gap-2 font-semibold text-fg">
              {phone.connected ? `${phone.name ?? "iPhone"} est connecté` : "Les photos et vidéos de l'iPhone"}
              {phone.connected && <BatteryBadge battery={phone.battery} />}
            </p>
            <p className="text-sm text-muted-foreground">
              {phone.connected ? "Parcours sa galerie et envoie-lui des fichiers." : "Ouvre l'app Dualo sur ton iPhone pour les voir ici."}
            </p>
          </div>
          <ChevronRight className="size-5 text-faint" />
        </a>
      )}
    </div>
  );
}
