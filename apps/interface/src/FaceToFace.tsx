import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowUpRight, Camera, Circle, CloudUpload, Maximize2, MonitorSmartphone, Square } from "lucide-react";
import { api, phoneUrl, transferThumb, type Clip, type Device, type Pairing, type PhoneAsset, type PhoneStatus, type Transfer } from "./api";
import { BatteryBadge } from "./BatteryBadge";
import { FirewallBanner } from "./FirewallBanner";
import { useAirplay } from "./IphoneScreen";
import { ago } from "./Notifications";
import { can, words } from "./os";
import { PhoneFrame, phoneStyle } from "./PhoneFrame";
import { Button, IconButton, KindIcon, Mark, Spinner } from "./ui";
import { UPLOADED_EVENT, useUploads } from "./Uploads";

/** Asks again every few seconds while the page is on screen. */
export function usePoll<T>(get: () => Promise<T>, every: number, key: string, on = true): T | null {
  const [value, setValue] = useState<T | null>(null);
  const fn = useRef(get);
  fn.current = get;
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const tick = () => document.visibilityState === "visible" && fn.current().then((v) => alive && setValue(v)).catch(() => {});
    tick();
    const t = setInterval(tick, every);
    window.addEventListener(UPLOADED_EVENT, tick);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener(UPLOADED_EVENT, tick);
    };
  }, [every, key, on]);
  return value;
}

/** PC home: the phone in the middle, what is on it to the left, what went between the two to the right. */
export function FaceToFace({ phone }: { phone: PhoneStatus }) {
  const { send } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [over, setOver] = useState(false);
  const [landed, setLanded] = useState(false);
  const devices = usePoll(api.devices, 6000, "devices");
  // Phone not here right now: the last one seen keeps its place.
  const last = [...(devices ?? [])].filter((d) => d.kind === "iphone" || d.kind === "android" || d.kind === "ipad").sort((a, b) => b.lastSeen - a.lastSeen)[0];
  const alone = !phone.connected && !phone.browser && devices !== null && !last;

  const give = (files: File[]) => {
    if (!files.length || !phone.connected) return;
    send("phone", files);
    setLanded(true);
    setTimeout(() => setLanded(false), 900);
  };
  const withFiles = (e: DragEvent) => phone.connected && e.dataTransfer.types.includes("Files");

  return (
    <div
      className="flex h-full min-h-0 flex-col max-lg:h-auto"
      onDragEnter={(e) => {
        if (!withFiles(e)) return;
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => withFiles(e) && e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        give(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-7">
        <FirewallBanner />
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          give(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <div className="grid min-h-0 w-full flex-1 gap-x-10 gap-y-10 md:max-lg:grid-cols-2 md:max-lg:grid-rows-[auto_1fr] px-4 sm:px-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)_minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col gap-8 pt-4 lg:justify-between lg:pt-[7vh] lg:pb-4">
          <Who phone={phone} last={last} alone={alone} loading={devices === null && !phone.connected} onSend={() => input.current?.click()} />
          {phone.connected && <Recent key={phone.deviceId} phone={phone} />}
        </section>

        <section className="phone-in max-md:order-first max-md:h-[min(72vh,620px)] md:max-lg:col-start-2 md:max-lg:row-start-1 md:max-lg:row-span-2 md:max-lg:h-[calc(100vh-210px)] md:max-lg:sticky md:max-lg:top-0 min-h-0 lg:-mt-10 lg:[body:has([data-notice])_&]:mt-6">
          <Phone phone={phone} over={over || landed} dropping={over} alone={alone} onSend={() => input.current?.click()} />
        </section>

        {/* Mêmes marges que la barre du haut : ce qui dépasse des cartes (ombres) tient dans la marge, et la barre de défilement est cachée. */}
        <section className="-mx-4 min-h-0 overflow-y-auto px-4 pt-4 [scrollbar-width:none] sm:-mx-7 sm:px-7 lg:pt-[7vh]">
          <Between alone={alone} />
        </section>
      </div>
    </div>
  );
}

function Who({ phone, last, alone, loading, onSend }: { phone: PhoneStatus; last?: Device; alone: boolean; loading: boolean; onSend: () => void }) {
  if (loading) return <div />;
  if (alone) {
    return (
      <div>
        <h1 className="display home-title">Relie ton téléphone</h1>
        <p className="mt-5 max-w-[34ch] text-[17px] leading-relaxed text-muted-foreground">
          Ouvre l'appareil photo du téléphone et vise le code. Une seule fois suffit : après, ils se retrouvent tout seuls sur le même Wi-Fi.
        </p>
        <a href="#/pair" className="mt-6 inline-block">
          <Button variant="primary" className="h-11 px-5 text-[15px]">Voir les étapes</Button>
        </a>
      </div>
    );
  }
  const name = phone.connected || phone.browser ? phone.name ?? "Ton téléphone" : last?.name ?? "Ton téléphone";
  return (
    <div>
      <h1 className="display home-title line-clamp-3 break-words">{name}</h1>
      <div className="mt-5 flex items-center gap-2 text-[15px] font-semibold">
        {phone.connected ? (
          phone.battery ? (
            <>
              <BatteryBadge battery={phone.battery} className="text-[15px] text-fg [&_svg]:size-5" />
              {phone.battery.charging && <span>en charge</span>}
            </>
          ) : (
            "Connecté"
          )
        ) : phone.browser ? (
          "Connecté par son navigateur"
        ) : (
          <span className="text-muted-foreground">{last?.lastSeen ? `Vu ${ago(last.lastSeen)}` : "Pas connecté"}</span>
        )}
      </div>
      <p className="mt-4 max-w-[34ch] text-[17px] leading-relaxed text-muted-foreground">
        {phone.connected
          ? "Dépose un fichier sur le téléphone, il arrive dedans."
          : phone.browser
            ? "Il pilote ce PC, ouvre tes dossiers et t'envoie des fichiers. Ses photos et ses documents s'affichent ici quand l'app Dualo est ouverte dessus."
            : "Ouvre Dualo sur le téléphone, sur le même Wi-Fi que ce PC."}
      </p>
      {phone.connected ? (
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Button variant="primary" className="h-11 px-5 text-[15px]" icon={<CloudUpload className="size-[18px]" />} onClick={onSend}>
            Envoyer un fichier
          </Button>
          {/* An iPhone sends its screen by itself (AirPlay); an Android phone is asked for it. */}
          {can().airplay && !isIphone(phone) && (
            <a href="#/iphone" tabIndex={-1}>
              <Button className="h-11 px-5 text-[15px]" icon={<MonitorSmartphone className="size-[18px]" />}>Voir son écran</Button>
            </a>
          )}
        </div>
      ) : phone.browser ? (
        <a href="#/history" className="mt-6 inline-block">
          <Button className="h-11 px-5 text-[15px]">Voir ce qui est passé entre les deux</Button>
        </a>
      ) : (
        <a href="#/pair" className="mt-6 inline-block">
          <Button className="h-11 px-5 text-[15px]">Connecter un autre téléphone</Button>
        </a>
      )}
    </div>
  );
}

const isIphone = (phone: PhoneStatus) => /iphone|ipad/i.test(`${phone.model ?? ""} ${phone.name ?? ""}`);
const startOfDay = () => new Date().setHours(0, 0, 0, 0);

/** The last photos of the phone, dealt like a hand of cards. */
function Recent({ phone }: { phone: PhoneStatus }) {
  const page = usePoll(() => api.phoneAssets(undefined, "photo"), 30_000, phone.deviceId ?? "");
  const shots = page?.assets.slice(0, 3).reverse() ?? [];
  if (!shots.length) return null;
  const today = page!.assets.filter((a) => a.ctime >= startOfDay()).length;
  return (
    <a href="#/phone" className="group block w-full max-w-[min(320px,38vh)] rounded-2xl max-lg:mb-4 lg:[@media(max-height:640px)]:hidden">
      <div className="fan relative aspect-[1.3]">
        {shots.map((a: PhoneAsset) => (
          <img key={a.src} src={phoneUrl.thumb(a.src)} alt="" />
        ))}
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-[15px] font-semibold">
        {today ? `${today}${today === page!.assets.length && page!.hasNextPage ? " ou plus" : ""} nouvelle${today > 1 ? "s" : ""} photo${today > 1 ? "s" : ""} aujourd'hui` : "Ses dernières photos"}
        <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
      </p>
    </a>
  );
}

function Phone({ phone, over, dropping, alone, onSend }: { phone: PhoneStatus; over: boolean; dropping: boolean; alone: boolean; onSend: () => void }) {
  const airplay = can().airplay;
  const { canvas, status, live, size, recording, supported, screenshot, record } = useAirplay(true, airplay);
  const iphone = isIphone(phone);
  const portrait = !live || size.h > size.w;
  const [wall, setWall] = useState<string | null>(null);
  useEffect(() => {
    setWall(null);
    if (!phone.connected) return;
    let alive = true;
    api.phoneAssets(undefined, "photo").then((p) => alive && p.assets[0] && setWall(phoneUrl.jpeg(p.assets[0].src))).catch(() => {});
    return () => {
      alive = false;
    };
  }, [phone.connected, phone.deviceId]);

  let idle: ReactNode;
  if (alone) idle = <PairCode />;
  else if (!phone.connected) {
    idle = (
      <Standby>
        <Mark className="size-[22cqw]" />
        {phone.browser && airplay && iphone && supported && status?.installed !== false && (
          <span className="mt-[7cqw] block text-[4.7cqw] leading-[1.45] text-white/90">
            Pour voir son écran : Centre de contrôle, Recopie de l'écran, puis Dualo.
          </span>
        )}
      </Standby>
    );
  } else {
    idle = (
      <Standby wall={wall}>
        <span className="text-[6.6cqw] leading-[1.25] font-semibold text-balance">Dépose un fichier ici</span>
        {airplay && iphone && supported && status?.installed !== false && (
          <span className="mt-[4cqw] block text-[4.7cqw] leading-[1.45] text-white/90">
            Pour voir son écran : Centre de contrôle, Recopie de l'écran, puis Dualo.
          </span>
        )}
      </Standby>
    );
  }

  return (
    <div className="relative flex size-full flex-col items-center justify-center">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <PhoneFrame
          width={live ? size.w : 9}
          height={live ? size.h : 19.5}
          style={live ? phoneStyle(status?.device?.model) : "island"}
          fit={portrait ? { height: "min(100cqh, 205cqw)" } : { width: "min(100cqw, 205cqh)" }}
        >
          <div className="absolute inset-0 overflow-hidden [border-radius:inherit]">
            <canvas ref={canvas} className={live ? "block size-full bg-black" : "hidden"} />
            {!live && !dropping && idle}
            {phone.connected && !live && <button className="absolute inset-0 cursor-pointer" aria-label="Choisir un fichier à envoyer au téléphone" onClick={onSend} />}
            <div
              className={`absolute inset-x-0 bottom-0 flex flex-col items-center justify-end bg-gradient-to-t from-ink/95 via-ink/70 to-transparent px-4 pt-24 pb-10 text-center text-white transition-opacity duration-200 ${dropping ? "opacity-100" : "pointer-events-none opacity-0"}`}
              aria-hidden={!dropping}
            >
              <CloudUpload className="size-9 text-aqua" />
              <p className="mt-2 text-lg font-semibold">Lâche, il arrive dedans</p>
            </div>
            <span className="phone-ring" data-on={over} />
          </div>
        </PhoneFrame>
      </div>
      {live && (
        <div className="dock absolute top-1/2 right-0 flex -translate-y-1/2 flex-col gap-0.5 rounded-2xl p-1 max-lg:right-2 xl:right-4">
          <IconButton label="Capture d'écran" onClick={screenshot}>
            <Camera className="size-[18px]" />
          </IconButton>
          <IconButton label={recording ? "Arrêter la vidéo" : "Filmer l'écran"} onClick={record} className={recording ? "text-red-600" : ""}>
            {recording ? <Square className="size-4 fill-current" /> : <Circle className="size-[18px]" />}
          </IconButton>
          <a href="#/iphone" tabIndex={-1}>
            <IconButton label="Agrandir">
              <Maximize2 className="size-[18px]" />
            </IconButton>
          </a>
        </div>
      )}
    </div>
  );
}

/** What the phone's screen shows here when the phone does not send it. */
function Standby({ wall, children }: { wall?: string | null; children: ReactNode }) {
  return (
    <div className="absolute inset-0 isolate bg-[#3b50cf] text-white [container-type:inline-size]">
      <img src={wall ?? "/bg/rubans.webp"} alt="" className={`absolute inset-0 size-full object-cover ${wall ? "" : "mix-blend-multiply"}`} />
      {!wall && <div className="absolute inset-0 bg-ink/65" />}
      {wall && <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 via-45% to-transparent to-75%" />}
      <div className={`absolute inset-0 flex flex-col items-center px-[9cqw] text-center ${wall ? "justify-end pb-[13cqw]" : "justify-center"}`}>{children}</div>
    </div>
  );
}

/** No phone yet: the code to scan, on the phone itself. */
function PairCode() {
  const [data, setData] = useState<Pairing | null>(null);
  useEffect(() => {
    const load = () => api.pairing().then(setData).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);
  const qr = data && (data.appQr && data.metro.state !== "missing" ? data.appQr : data.qr);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-white px-[8cqw] text-center text-ink [container-type:inline-size]">
      {qr ? (
        <>
          <div className="w-full [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="Code à scanner avec le téléphone" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="mt-[7cqw] font-mono text-[11cqw] leading-none font-semibold tracking-[0.08em] tabular-nums">
            {data.code.slice(0, 3)} {data.code.slice(3)}
          </p>
          <p className="mt-[3cqw] text-[4.8cqw] text-[#5d6478]">ou tape ce code</p>
        </>
      ) : data ? (
        <p className="text-[5.4cqw]">Connecte ce PC au Wi-Fi pour afficher le code.</p>
      ) : (
        <Spinner className="size-8 text-brand" />
      )}
    </div>
  );
}

function when(t: number) {
  const d = new Date(t);
  if (t >= startOfDay()) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (t >= startOfDay() - 86400e3) return "hier";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function Between({ alone }: { alone: boolean }) {
  const clip = usePoll(api.clipboard, 3000, "clip");
  const history = usePoll(() => api.history({ limit: "4" }), 5000, "history");
  const items = history?.items.slice(0, 4) ?? [];
  if (alone) return null;
  return (
    <>
      {clip?.enabled && <Copied clip={clip} />}
      {history && (
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold">Passé entre les deux</h2>
            {items.length > 0 && <a href="#/history" className="rounded text-sm font-medium text-accent-foreground hover:underline">Tout voir</a>}
          </div>
          {items.length === 0 ? (
            <p className="text-[15px] leading-relaxed text-muted-foreground">Les fichiers envoyés d'un appareil à l'autre s'afficheront ici.</p>
          ) : (
            <ul className="divide-y divide-fg/10">
              {items.map((t) => (
                <Passed key={t.id} t={t} />
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

function Copied({ clip }: { clip: Clip }) {
  const empty = clip.kind === "none" || (clip.kind === "text" && !clip.text.trim());
  if (empty) return null;
  const pc = clip.from === "pc";
  return (
    <div className="mb-9">
      <h2 className="mb-3 truncate text-[15px] font-semibold">{pc ? "Copié sur ce PC" : `Copié sur ${clip.from}`}</h2>
      <a href="#/clipboard" className="block rounded-[18px] bg-panel p-4 text-[15.5px] leading-normal shadow-[0_18px_34px_-20px_rgb(11_16_32/0.45)] transition-transform hover:-translate-y-0.5">
        {clip.kind === "text" ? (
          <span className="line-clamp-4 break-words whitespace-pre-line">{clip.text}</span>
        ) : clip.kind === "image" ? (
          <img src={`/api/clipboard/file/${clip.image}`} alt="Image copiée" className="max-h-40 w-full rounded-xl object-contain" />
        ) : (
          <span className="line-clamp-3">{clip.files.map((f) => f.name).join(", ")}</span>
        )}
        <span className="mt-3 flex justify-between gap-3 text-[13px] text-muted-foreground">
          <span>{clip.changedAt ? ago(clip.changedAt) : ""}</span>
          <span className="font-semibold text-accent-foreground">{pc ? "Envoyé au téléphone" : `Colle avec ${words().paste}`}</span>
        </span>
      </a>
    </div>
  );
}

function Passed({ t }: { t: Transfer }) {
  const [failed, setFailed] = useState(false);
  const picture = !failed && !!t.path && (t.kind === "image" || t.kind === "video");
  return (
    <li>
      <button
        disabled={!t.path}
        onClick={() => api.revealTransfer(t.id).catch(() => (location.hash = "#/history"))}
        title={t.path ? `Afficher dans ${words().files}` : undefined}
        className="flex w-full items-center gap-3 rounded-xl py-2.5 text-left enabled:hover:opacity-80"
      >
        <span className="flex size-[42px] shrink-0 items-center justify-center overflow-hidden rounded-[11px] bg-panel">
          {picture ? <img src={transferThumb(t.id)} alt="" className="size-full object-cover" onError={() => setFailed(true)} /> : <KindIcon kind={t.kind as never} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{t.name}</span>
          <span className="block truncate text-[13px] text-muted-foreground">
            {t.dir === "to-phone" ? "vers le téléphone" : "vers le PC"}, {when(t.at)}
          </span>
        </span>
      </button>
    </li>
  );
}
