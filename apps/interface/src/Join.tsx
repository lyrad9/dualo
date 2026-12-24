import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ShieldCheck, XCircle } from "lucide-react";
import { api, type DeviceKind } from "./api";
import { Button, Mark, Spinner } from "./ui";

/** iPhone family from the screen size (Safari hides the exact model). */
const IPHONES: [number, number, number, string][] = [
  [320, 568, 2, "iPhone SE (1re gén.)"],
  [375, 667, 2, "iPhone SE / 8"],
  [414, 736, 3, "iPhone 8 Plus"],
  [375, 812, 3, "iPhone X / 11 Pro / mini"],
  [414, 896, 2, "iPhone XR / 11"],
  [414, 896, 3, "iPhone 11 Pro Max"],
  [390, 844, 3, "iPhone 12 / 13 / 14"],
  [428, 926, 3, "iPhone 12–13 Pro Max / 14 Plus"],
  [393, 852, 3, "iPhone 14 Pro / 15 / 16"],
  [430, 932, 3, "iPhone 14 Pro Max / 15 Plus / 16 Plus"],
  [402, 874, 3, "iPhone 16 Pro / 17"],
  [440, 956, 3, "iPhone 16 Pro Max / 17 Pro Max"],
  [420, 912, 3, "iPhone Air"],
];
function iphoneModel(): string {
  const w = Math.min(screen.width, screen.height);
  const h = Math.max(screen.width, screen.height);
  const dpr = Math.round(devicePixelRatio);
  return IPHONES.find(([a, b, d]) => a === w && b === h && d === dpr)?.[3] ?? "iPhone";
}

/** Stable random id for this browser: pairing again replaces its old entry on the PC. */
export function clientId(): string {
  try {
    let id = localStorage.getItem("dualo.client");
    if (!id) {
      id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("dualo.client", id);
    }
    return id;
  } catch {
    return "";
  }
}

/** Guess a friendly name, model and system for this browser (the PC can rename it later). */
function describe(): { name: string; model: string; kind: DeviceKind; os: string } {
  const ua = navigator.userAgent;
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  const ios = /OS (\d+)[_.](\d+)/.exec(ua);
  const iosName = ios ? `iOS ${ios[1]}.${ios[2]}` : "iOS";
  const browser = /CriOS/.test(ua) ? "Chrome" : /FxiOS/.test(ua) ? "Firefox" : /EdgiOS|Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : "Safari";
  // Smart TVs (Samsung Tizen, LG webOS, Android/Google TV, Sony, Philips…)
  if (/SMART-TV|SmartTV|Tizen|Web0S|webOS|NetCast|BRAVIA|AFT[A-Z]|Android TV|GoogleTV|CrKey|HbbTV|Philips|VIDAA/i.test(ua)) {
    const brand = /Tizen/i.test(ua) ? "Samsung" : /Web0S|webOS|NetCast/i.test(ua) ? "LG" : /BRAVIA/i.test(ua) ? "Sony" : /Philips/i.test(ua) ? "Philips" : /VIDAA/i.test(ua) ? "Hisense" : "";
    return { name: brand ? `TV ${brand}` : "TV", model: brand, kind: "tv", os: "" };
  }
  if (/iPhone/.test(ua)) {
    const model = iphoneModel();
    return { name: `${model.split(" / ")[0]} (${browser})`, model, kind: "iphone", os: iosName };
  }
  if (/iPad/.test(ua) || touchMac) return { name: `iPad (${browser})`, model: "iPad", kind: "ipad", os: ios ? iosName.replace("iOS", "iPadOS") : "iPadOS" };
  if (/Android/.test(ua)) {
    const m = /Android ([\d.]+);(?:[^;)]*;)*\s*([^;)]+?)(?: Build|\))/.exec(ua);
    const model = m?.[2]?.trim() && m[2].trim() !== "K" ? m[2].trim() : "Android";
    return { name: `${model} (${browser})`, model, kind: "android", os: m ? `Android ${m[1]}` : "Android" };
  }
  if (/Windows|Macintosh|Linux/.test(ua)) {
    const os = /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : "Linux";
    return { name: `Ordinateur ${os} (${browser})`, model: os === "macOS" ? "Mac" : "PC", kind: "computer", os };
  }
  return { name: browser, model: "", kind: "browser", os: "" };
}

type Phase = "code" | "waiting" | "approved" | "refused" | "error";

/** Pairing from a browser: code from the PC screen → approval on the PC → logged in. */
export function Join({ initialCode = "", away }: { initialCode?: string; away?: { password: boolean } }) {
  // Outside home, the password chosen on the PC replaces the code and the click there.
  const [byPassword, setByPassword] = useState(!!away?.password && !initialCode);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState(initialCode);
  const [phase, setPhase] = useState<Phase>("code");
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const start = async (c: string) => {
    setError(null);
    const who = describe();
    try {
      const { request } = byPassword
        ? await api.claimAway(c, who.name, who.model, who.kind, clientId(), who.os)
        : await api.claim(c, who.name, who.model, who.kind, clientId(), who.os);
      if (!byPassword) setPhase("waiting");
      for (;;) {
        const r = await api.waitPair(request);
        if (r.status === "pending") continue;
        if (r.status === "approved") {
          setPhase("approved");
          // The approval answer set this browser's cookie.
          // A TV is paired to show the PC's screen: go straight there.
          setTimeout(() => location.replace(who.kind === "tv" ? "/#/screen" : "/"), 900);
        } else if (r.status === "refused") setPhase("refused");
        else {
          setPhase("error");
          setError("La demande a expiré. Recommence avec le code affiché sur le PC.");
        }
        return;
      }
    } catch (e) {
      setPhase("code");
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    if (initialCode.length === 6 && !started.current) {
      started.current = true;
      void start(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-12 text-center animate-rise">
      <Mark className="size-16" />
      {phase === "waiting" ? (
        <>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Confirme sur ton PC</h1>
          <p className="mt-2 max-w-sm text-muted-foreground">Une fenêtre « Nouvel appareil » vient de s'ouvrir dans Dualo sur le PC. Clique sur « Autoriser ».</p>
          <Spinner className="mt-8 size-7 text-brand" />
        </>
      ) : phase === "approved" ? (
        <>
          <CheckCircle2 className="mt-6 size-10 text-emerald-500" />
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">C'est fait !</h1>
          <p className="mt-2 text-muted-foreground">Cet appareil est relié à ton PC.</p>
        </>
      ) : phase === "refused" ? (
        <>
          <XCircle className="mt-6 size-10 text-red-500" />
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Demande refusée</h1>
          <p className="mt-2 max-w-sm text-muted-foreground">Le PC n'a pas autorisé cet appareil.</p>
          <Button className="mt-6" onClick={() => setPhase("code")}>Réessayer</Button>
        </>
      ) : (
        <>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Connecte cet appareil</h1>
          <p className="mt-2 max-w-sm text-muted-foreground">
            {byPassword
              ? "Tape le mot de passe hors domicile choisi sur ton PC. Rien à confirmer là-bas."
              : "Sur ton PC, ouvre Dualo puis « Connecter un appareil » : scanne le QR code, ou tape ici le code à 6 chiffres."}
          </p>
          <form
            className="mt-8 flex w-full max-w-xs flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (byPassword ? password : code.length === 6) void start(byPassword ? password : code);
            }}
          >
            {byPassword ? (
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                aria-label="Mot de passe hors domicile"
                placeholder="Mot de passe"
                className="h-14 rounded-2xl border border-line bg-panel px-4 text-center outline-none focus:border-brand"
                style={{ fontSize: 18 }}
              />
            ) : (
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="Code à 6 chiffres"
              placeholder="••••••"
              className="h-14 rounded-2xl border border-line bg-panel text-center font-mono text-3xl tracking-[0.4em] outline-none focus:border-brand"
              style={{ fontSize: 28 }}
            />
            )}
            {error && <p className="text-sm text-red-500">{error}</p>}
            <Button type="submit" variant="primary" disabled={byPassword ? !password : code.length !== 6} className="h-11">Se connecter</Button>
          </form>
          {away?.password && (
            <button className="mt-4 text-sm font-medium text-brand" onClick={() => (setByPassword(!byPassword), setError(null))}>
              {byPassword ? "Utiliser le code du PC" : "Utiliser le mot de passe"}
            </button>
          )}
          {away && !away.password && (
            <p className="mt-5 max-w-xs text-sm text-muted-foreground">
              Loin de ton PC ? Il faut d'abord y choisir un mot de passe : Réglages › Accès hors domicile.
            </p>
          )}
          <p className="mt-6 flex max-w-xs items-center gap-2 text-xs text-faint">
            <ShieldCheck className="size-4 shrink-0" /> {byPassword ? "Une seule fois sur cet appareil. Le PC te prévient de chaque nouvel appareil." : "Le PC te demandera de confirmer : personne ne peut s'appairer sans ton accord."}
          </p>
        </>
      )}
    </div>
  );
}
