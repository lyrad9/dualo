import { useEffect, useState } from "react";
import { AppWindow, Camera, Copy, Check, Globe, RefreshCw, RotateCcw, ShieldCheck, Wifi } from "lucide-react";
import { pcOs } from "./os";
import { api, type Pairing } from "./api";
import { Dialog } from "./Dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button, Spinner } from "./ui";

export function Pair() {
  const [data, setData] = useState<Pairing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [mode, setMode] = useState<"app" | "safari">("app");

  const load = () => api.pairing().then(setData).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  // The code lasts 10 minutes: refresh it (and the QR codes) when it expires.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (data && now > data.expires - 25_000) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  const left = data ? Math.max(0, Math.round((data.expires - now) / 1000)) : 0;

  const appReady = !!data?.appQr && data.metro.state !== "missing";
  const useApp = mode === "app" && appReady;
  const url = useApp ? data?.appLink ?? undefined : data?.urls[0];
  const qr = useApp ? data?.appQr : data?.qr;
  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-2 pb-6 sm:px-8 md:pt-4 animate-rise">
      <h1 className="display text-[32px] md:text-4xl">Scanne ce code avec ton téléphone</h1>
      <p className="mt-4 max-w-xl text-muted-foreground">
        Une seule fois par appareil. Tu confirmeras sur ce PC, puis l'appareil retrouve ton PC tout seul sur le même Wi-Fi.
      </p>

      {appReady && (
        <Tabs value={mode} onValueChange={(v) => setMode(v as "app" | "safari")} className="mt-6">
          <TabsList className="h-10 rounded-xl">
            <TabsTrigger value="app" className="gap-2 rounded-lg px-3.5">
              <AppWindow className="size-4" /> App Dualo (recommandé)
            </TabsTrigger>
            <TabsTrigger value="safari" className="gap-2 rounded-lg px-3.5">
              <Globe className="size-4" /> Navigateur, sans app
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-[340px_1fr]">
        <div className="flex flex-col items-center rounded-3xl border border-line bg-panel p-6">
          <div className="flex aspect-square w-full max-w-[280px] items-center justify-center rounded-2xl bg-white p-5 shadow-inner">
            {error ? (
              <p className="text-center text-sm text-red-500">{error}</p>
            ) : !data ? (
              <Spinner className="size-7 text-neutral-400" />
            ) : qr ? (
              <div className="size-full [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} aria-label="QR code d'appairage" role="img" />
            ) : (
              <p className="text-center text-sm text-neutral-600">Aucun réseau détecté. Connecte ton PC au Wi-Fi.</p>
            )}
          </div>
          {data && (
            <div className="mt-5 w-full text-center">
              <p className="text-xs font-medium text-muted-foreground">Ou tape ce code sur l'appareil</p>
              <p className="mt-1 font-mono text-4xl font-semibold tracking-[0.25em] tabular-nums">{data.code.slice(0, 3)} {data.code.slice(3)}</p>
              <p className="mt-1 flex items-center justify-center gap-2 text-xs text-faint">
                valable encore {Math.floor(left / 60)} min {String(left % 60).padStart(2, "0")}
                <button onClick={() => api.renewCode().then(load)} className="inline-flex items-center gap-1 text-brand hover:underline">
                  <RefreshCw className="size-3" /> nouveau code
                </button>
              </p>
              {data.address && <p className="mt-1 text-xs text-faint">Adresse du PC : <span className="font-mono">{data.address}</span></p>}
            </div>
          )}
          {url && (
            <button onClick={copy} className="mt-4 flex w-full items-center gap-2 rounded-xl bg-sunken px-3 py-2 text-left text-xs text-muted-foreground hover:text-fg">
              <span className="min-w-0 flex-1 truncate font-mono">{url}</span>
              {copied ? <Check className="size-4 text-emerald-500" /> : <Copy className="size-4" />}
            </button>
          )}
        </div>

        <ol className="space-y-3">
          {(useApp
            ? [
                { icon: AppWindow, title: "Installe Expo Go", text: "Gratuit sur l'App Store et Google Play. C'est lui qui fait tourner l'app Dualo pendant cette première version." },
                { icon: Camera, title: "Scanne avec l'appareil photo", text: "Touche le lien qui apparaît : Dualo s'ouvre dans Expo Go." },
                { icon: ShieldCheck, title: "Confirme sur ce PC", text: "Une fenêtre « Nouvel appareil » s'ouvre ici : clique sur Autoriser. Puis, sur le téléphone, autorise le réseau local et tes photos." },
              ]
            : [
                { icon: Wifi, title: "Même Wi-Fi", text: "Vérifie que ton téléphone est connecté au même réseau que ce PC." },
                { icon: Camera, title: "Ouvre l'appareil photo", text: "Vise le code, puis touche le lien qui apparaît (ou ouvre l'adresse du PC dans le navigateur et tape le code)." },
                { icon: ShieldCheck, title: "Confirme sur ce PC", text: "Clique sur Autoriser dans la fenêtre « Nouvel appareil »." + (pcOs() === "windows" ? " Si Windows demande d'autoriser Node.js sur le réseau, choisis « Réseaux privés »." : "") },
              ]
          ).map((s, i) => (
            <li key={i} className="flex gap-4 rounded-2xl border border-line bg-panel p-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                <s.icon className="size-5" />
              </div>
              <div>
                <p className="font-semibold">
                  <span className="mr-1.5 text-faint">{i + 1}.</span>
                  {s.title}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">{s.text}</p>
              </div>
            </li>
          ))}
          <li className="rounded-2xl bg-sunken p-4 text-sm text-muted-foreground">
            {useApp ? (
              <>
                <span className="font-semibold text-fg">Serveur de l'app : </span>
                {{ ready: "prêt", starting: "démarrage en cours (premier lancement : environ une minute)…", failed: "en panne, relance Dualo", off: "arrêté", missing: "absent" }[data!.metro.state]}
              </>
            ) : (
              <>
                <span className="font-semibold text-fg">Astuce :</span> dans le menu du navigateur (Partager sur iPhone), touche « Sur l'écran d'accueil » pour avoir Dualo comme une app.
              </>
            )}
          </li>
          <li className="pt-2">
            <Button variant="danger" icon={<RotateCcw className="size-4" />} onClick={() => setConfirmReset(true)}>
              Déconnecter tous les appareils
            </Button>
          </li>
        </ol>
      </div>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Déconnecter tous les appareils ?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>Annuler</Button>
            <Button
              variant="primary"
              className="bg-red-600 hover:bg-red-700 shadow-red-600/30"
              onClick={async () => {
                await api.resetPairing();
                setConfirmReset(false);
                setData(null);
                load();
              }}
            >
              Déconnecter
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">Tous les appareils perdent l'accès à ce PC. Chacun devra être appairé de nouveau. Pour en retirer un seul, passe par la page Appareils.</p>
      </Dialog>
    </div>
  );
}
