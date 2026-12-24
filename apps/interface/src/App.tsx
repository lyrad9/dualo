import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Bell, Check, ChevronDown, ChevronLeft, MonitorSmartphone, Plus, Settings as Gear, WifiOff } from "lucide-react";
import { api, ApiError, setPhoneDevice, type PhoneStatus, type Root, type Status } from "./api";
import { IN_APP, NATIVE_TABS, toApp } from "./host";
import { BatteryBadge } from "./BatteryBadge";
import { CameraSend, WebcamView } from "./Camera";
import { ClipboardPage } from "./Clipboard";
import { Devices, PairRequests, PilotRequest } from "./Devices";
import { Dock } from "./Dock";
import { Explorer } from "./Explorer";
import { FaceToFace } from "./FaceToFace";
import { FilesPage } from "./Files";
import { HistoryPage } from "./History";
import { IphoneScreen } from "./IphoneScreen";
import { Join } from "./Join";
import { NotificationsPage, useNotifications } from "./Notifications";
import { can, setComputer } from "./os";
import { Pair } from "./Pair";
import { PhoneFiles, PhoneGallery, usePhoneStatus } from "./Phone";
import { Slides } from "./Player";
import { QuickActionsPage } from "./QuickActions";
import { Remote } from "./Remote";
import { href, useRoute, type Route } from "./router";
import { Screen } from "./Screen";
import { Settings } from "./Settings";
import { SetupPage } from "./Setup";
import { SharePage } from "./Share";
import { Button, Empty, Logo, Spinner } from "./ui";
import { UpdateNotice } from "./Update";
import { UploadProvider } from "./Uploads";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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
        setComputer(s);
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
  if (status.setup) return <SetupPage onDone={() => setStatus({ ...status, setup: false })} />;
  return <Shell status={status} roots={roots} loadRoots={loadRoots} />;
}

function Shell({ status, roots, loadRoots }: { status: Status; roots: Root[] | null; loadRoots: () => void }) {
  const route = useRoute();
  const phone = usePhoneStatus(status.authorized && !IN_APP);
  const feed = useNotifications(status.authorized);
  // The phone app draws the tab bar: tell it where we are.
  useEffect(() => toApp({ type: "route", name: route.name }), [route.name]);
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
  if (route.name === "join") return <Join initialCode={route.code} away={status.away} />;
  if (!status.authorized || route.name === "unpaired") return <Join away={status.away} />;
  if (status.local && (route.name === "remote" || route.name === "screen")) {
    return (
      <Center>
        <Empty icon={<MonitorSmartphone className="size-6" />} title="À ouvrir depuis le téléphone">
          <p>
            {route.name === "remote"
              ? "Ouvre Dualo sur ton téléphone : l'écran de ce PC s'affiche, prêt à être piloté."
              : "Pour afficher l'écran de ce PC sur une TV, ouvre l'adresse de ce PC dans le navigateur de la TV et tape le code de « Connecter un appareil »."}
          </p>
          <a className="mt-4 inline-block text-brand" href="#/">Retour</a>
        </Empty>
      </Center>
    );
  }
  // Why the PC cannot show its screen here, when it cannot.
  const noScreen = !can().remote
    ? can().remoteReason || "Pas encore possible sur cet ordinateur."
    : !status.ffmpeg
      ? "Il manque ffmpeg sur le PC. Ouvre Dualo sur le PC, puis Réglages, Composants, et installe « Écran du PC et vidéos »."
      : null;
  if (route.name === "screen") {
    if (noScreen) {
      return (
        <Center>
          <Empty icon={<MonitorSmartphone className="size-6" />} title="Écran du PC indisponible">
            <p>{noScreen}</p>
            <a className="mt-4 inline-block text-brand" href="#/">Retour</a>
          </Empty>
        </Center>
      );
    }
    return <Screen onExit={() => (history.length > 1 ? history.back() : (location.hash = "#/"))} />;
  }
  const piloting = !status.local && (route.name === "home" || route.name === "remote");

  const pcOnly = (node: ReactNode) => (status.local ? node : <Empty icon={<Gear className="size-6" />} title="Réservé au PC">Ouvre Dualo sur ton PC pour accéder à cette page.</Empty>);

  // On the phone, a page opened from a tab goes back to that tab; on the PC the dock is always there.
  const tab = (name: "files" | "actions" | "share"): Route => (status.local ? { name: "home" } : { name });
  let page: ReactNode;
  let title = status.deviceName;
  let back: Route | null = null;
  if (route.name === "pc") {
    page = <Explorer root={route.root} path={route.path} />;
    const root = roots?.find((r) => r.id === route.root);
    const parts = route.path ? route.path.split("/") : [];
    title = parts.at(-1) ?? root?.name ?? "";
    back = parts.length ? { name: "pc", root: route.root, path: parts.slice(0, -1).join("/") } : { name: "files" };
  } else if (route.name === "phone") {
    page = <PhoneGallery key={current?.deviceId} status={shown} />;
    title = "Photos";
    back = tab("files");
  } else if (route.name === "phonefiles") {
    page = <PhoneFiles key={current?.deviceId} status={shown} path={route.path} />;
    const parts = route.path ? route.path.split("/") : [];
    title = parts.at(-1) ?? "Documents du téléphone";
    back = parts.length ? { name: "phonefiles", path: parts.slice(0, -1).join("/") } : { name: "files" };
  } else if (route.name === "files") {
    page = <FilesPage local={status.local} name={status.deviceName} roots={roots} phone={shown} inApp={IN_APP} />;
    title = "Fichiers";
  } else if (route.name === "share") {
    page = <SharePage name={status.deviceName} roots={roots} />;
    title = "Partager";
  } else if (route.name === "actions") {
    page = <QuickActionsPage local={status.local} />;
    title = "Commandes";
  } else if (route.name === "pair") {
    page = pcOnly(<Pair />);
    title = "Connecter un appareil";
    back = { name: "home" };
  } else if (route.name === "iphone") {
    page = <IphoneScreen local={status.local} />;
    title = "Écran du téléphone";
    back = { name: "home" };
  } else if (route.name === "camera") {
    page = <CameraSend />;
    title = "Webcam pour le PC";
    back = { name: IN_APP ? "actions" : "share" };
  } else if (route.name === "webcam") {
    page = <WebcamView />;
    title = "Webcam";
    back = { name: "home" };
  } else if (route.name === "history") {
    page = <HistoryPage local={status.local} />;
    title = "Passé entre les deux";
    back = tab("files");
  } else if (route.name === "player") {
    page = <Slides />;
    title = "Présentation";
    back = tab("actions");
  } else if (route.name === "clipboard") {
    page = <ClipboardPage local={status.local} />;
    title = "Presse-papiers";
    back = tab(IN_APP ? "actions" : "share");
  } else if (route.name === "notifications") {
    page = <NotificationsPage feed={feed} />;
    title = "Notifications";
    back = { name: "home" };
  } else if (route.name === "devices") {
    page = pcOnly(<Devices />);
    title = "Appareils";
    back = { name: "settings" };
  } else if (route.name === "settings") {
    page = pcOnly(<Settings onRootsChanged={loadRoots} />);
    title = "Réglages";
    back = { name: "home" };
  } else {
    page = <FaceToFace phone={shown} />;
  }

  // On the PC's wide window: the page this one was opened from (folders have their own path).
  const ABOVE: Partial<Record<Route["name"], { label: string; to: Route }>> = {
    devices: { label: "Réglages", to: { name: "settings" } },
    history: { label: "Fichiers", to: { name: "files" } },
    clipboard: { label: "Commandes", to: { name: "actions" } },
    player: { label: "Commandes", to: { name: "actions" } },
    pair: { label: "Accueil", to: { name: "home" } },
    iphone: { label: "Accueil", to: { name: "home" } },
    phone: { label: "Fichiers", to: { name: "files" } },
  };
  const above = status.local ? ABOVE[route.name] : undefined;

  return (
    <UploadProvider>
      <div className={`flex h-full flex-col ${status.local ? "is-pc" : "is-phone"}`}>
        {piloting ? (
          <Remote
            name={status.deviceName}
            unread={feed.unread}
            full={route.name === "remote"}
            unavailable={noScreen}
            onFull={(on) => (location.hash = on ? "#/remote" : "#/")}
            onExit={(to) => (location.hash = to)}
          />
        ) : (
          <>
            {status.local && <TopBar phone={shown} phones={phones} onPick={setPicked} home={route.name === "home"} />}
            {!(status.local && route.name === "home") && <PhoneBar title={title} back={back} local={status.local} unread={feed.unread} />}
            <main className={`min-h-0 flex-1 overflow-y-auto pb-dock scrollbar-thin ${status.local && route.name === "home" ? "lg:overflow-visible" : ""}`}>
              {above && (
                <a href={href(above.to)} className="mt-2 ml-4 hidden w-fit items-center gap-1 rounded-full py-1.5 pr-3.5 pl-2 text-[15px] font-semibold text-muted-foreground transition-colors hover:bg-brand/10 hover:text-brand md:inline-flex">
                  <ChevronLeft className="size-5" aria-hidden="true" /> {above.label}
                </a>
              )}
              {page}
            </main>
          </>
        )}
        {(status.local || !NATIVE_TABS) && <Dock route={route} local={status.local} phone={shown} unread={feed.unread} />}
      </div>
      {status.local && <PairRequests />}
      {status.local && <PilotRequest />}
      {status.local && route.name !== "settings" && <UpdateNotice />}
    </UploadProvider>
  );
}

function Center({ children }: { children: ReactNode }) {
  return <div className="flex h-full items-center justify-center">{children}</div>;
}

/** PC: the logo, the phone in use, and the way to add one. */
function TopBar({
  phone, phones, onPick, home,
}: { phone: PhoneStatus; phones: NonNullable<PhoneStatus["phones"]>; onPick: (id: string) => void; home: boolean }) {
  const pill = (
    <>
      <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
      <span className="max-w-44 truncate">{phone.name ?? "Téléphone"}</span>
      <BatteryBadge battery={phone.battery} className="text-fg/80" />
    </>
  );
  const several = phones.length > 1;
  return (
    <header className="relative z-30 flex h-[72px] shrink-0 items-center gap-3 px-4 sm:px-7">
      <a href="#/" aria-label="Dualo, accueil" className="rounded-lg">
        <Logo />
      </a>
      <div className="flex-1" />
      {several ? (
        <DropdownMenu>
          <DropdownMenuTrigger className="dock flex h-10 items-center gap-2 rounded-2xl pr-2.5 pl-3.5 text-sm font-semibold" aria-label={`Téléphone affiché : ${phone.name}. En choisir un autre`}>
            {pill}
            <ChevronDown className="size-4 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 rounded-xl">
            <DropdownMenuLabel>Téléphone affiché</DropdownMenuLabel>
            {phones.map((p) => (
              <DropdownMenuItem key={p.deviceId} onSelect={() => onPick(p.deviceId)} className="rounded-lg">
                <Check className={p.deviceId === phone.deviceId ? "size-4" : "size-4 opacity-0"} />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <BatteryBadge battery={p.battery} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        phone.connected && !home && (
          <a href="#/" className="dock hidden h-10 items-center gap-2 rounded-2xl px-3.5 text-sm font-semibold sm:flex">{pill}</a>
        )
      )}
      <a href="#/pair" className="dock flex h-10 items-center gap-1.5 rounded-2xl px-3.5 text-sm font-semibold transition-colors hover:text-accent-foreground">
        <Plus className="size-4" /> Connecter un appareil
      </a>
    </header>
  );
}

/** Narrow windows and phones: the title of the page, and the way back. */
function PhoneBar({ title, back, local, unread }: { title: string; back: Route | null; local: boolean; unread: number }) {
  const root = !local && !back;
  return (
    <header className={`relative z-30 shrink-0 md:hidden ${local ? "" : "pt-safe"}`}>
      <div className={`flex items-center gap-1 ${root ? "h-[68px] pr-3 pl-5" : "h-13 px-2"}`}>
        {back && (
          <a href={href(back)} className="inline-flex size-11 items-center justify-center rounded-xl text-accent-foreground" aria-label="Retour">
            <ChevronLeft className="size-6" />
          </a>
        )}
        {root ? (
          <h1 className="display min-w-0 flex-1 truncate py-1 text-[32px]">{title}</h1>
        ) : (
          <p className={`min-w-0 flex-1 truncate text-[17px] font-semibold ${back ? "" : "pl-3"}`}>{title}</p>
        )}
        {!local && <BellLink unread={unread} />}
      </div>
    </header>
  );
}

/** Opens the notifications: the app has its own page for them. */
export function BellLink({ unread, className = "" }: { unread: number; className?: string }) {
  return (
    <a
      href="#/notifications"
      onClick={(e) => {
        if (!NATIVE_TABS) return;
        e.preventDefault();
        toApp({ type: "open", screen: "notifications" });
      }}
      className={`relative inline-flex size-11 items-center justify-center rounded-xl ${className}`}
      aria-label={`Notifications${unread ? `, ${unread} non lues` : ""}`}
    >
      <Bell className="size-[22px]" strokeWidth={1.9} />
      {unread > 0 && (
        <span className="absolute top-1 right-0.5 min-w-[18px] rounded-full bg-brand px-1 text-center text-[11px] leading-[18px] font-semibold text-white tabular-nums">{unread > 9 ? "9+" : unread}</span>
      )}
    </a>
  );
}
