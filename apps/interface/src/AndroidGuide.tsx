import { useCallback, useEffect, useState, type ReactNode } from "react";
import { MonitorSmartphone } from "lucide-react";
import { api, type AndroidStatus } from "./api";
import { Segmented } from "./controls";
import { pcOs } from "./os";
import { Button, Spinner } from "./ui";

/** Shows an Android phone's screen: one button once the phone accepts this PC, the steps before that. */
export function AndroidGuide() {
  const [s, setS] = useState<AndroidStatus | null>(null);
  const [by, setBy] = useState<"cable" | "wifi">("cable");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => api.android().then(setS).catch(() => {}), []);
  useEffect(() => {
    void load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  if (!s) return <Spinner className="size-7 text-brand" />;
  if (!s.installed) {
    return (
      <p className="text-muted-foreground">
        {pcOs() === "windows" ? <>La recopie Android n'est pas installée : ajoute-la dans <a className="text-brand underline" href="#/settings/composants">Réglages › Composants</a>.</> : "Le programme de recopie Android est absent de cette installation."}
      </p>
    );
  }

  const show = async (serial: string) => {
    setBusy(serial);
    setError("");
    try {
      setS(await api.startAndroid(serial));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy("");
  };

  if (s.showing) {
    return (
      <>
        <Spinner className="size-7 text-brand" />
        <p className="text-lg font-semibold">{s.showing.name} arrive…</p>
        <Button onClick={() => api.stopAndroid().then(setS).catch(() => {})}>Annuler</Button>
      </>
    );
  }

  const ready = s.phones.filter((p) => p.state === "ready");
  const asking = s.phones.find((p) => p.state === "unauthorized");
  const problem = error || s.error;
  return (
    <>
      {problem && <p role="alert" className="rounded-xl bg-panel px-4 py-3 text-sm font-medium text-destructive">{problem}</p>}
      {ready.length > 0 ? (
        <>
          <p className="text-lg font-semibold">{ready.length > 1 ? "Quel téléphone afficher ?" : "Ton téléphone est prêt"}</p>
          <div className="flex flex-col items-stretch gap-2">
            {ready.map((p) => (
              <Button key={p.serial} variant="primary" className="h-11 px-5 text-[15px]" disabled={!!busy} icon={busy === p.serial ? <Spinner className="size-4" /> : <MonitorSmartphone className="size-[18px]" />} onClick={() => show(p.serial)}>
                Afficher {p.name} {p.wifi ? "(Wi-Fi)" : "(câble)"}
              </Button>
            ))}
          </div>
        </>
      ) : asking ? (
        <>
          <Spinner className="size-7 text-brand" />
          <p className="text-lg font-semibold">Regarde ton téléphone</p>
          <p className="text-sm text-muted-foreground">
            Il demande s'il peut autoriser ce PC. Coche <b>Toujours autoriser</b>, puis touche <b>Autoriser</b>.
          </p>
        </>
      ) : (
        <>
          <p className="text-lg font-semibold">Une seule fois : prépare ton téléphone</p>
          <Segmented
            label="Liaison"
            value={by}
            onChange={setBy}
            options={[
              { value: "cable", label: "Avec un câble" },
              { value: "wifi", label: "Par Wi-Fi" },
            ]}
          />
          <ol className="space-y-2 text-left text-sm text-muted-foreground">
            <li>
              1. Réglages › À propos du téléphone : touche 7 fois <b>Numéro de build</b> (sur Samsung, dans « Informations sur le logiciel » ; sur Xiaomi, touche la version de MIUI ou HyperOS).
            </li>
            {by === "cable" ? (
              <>
                <li>2. Cherche <b>Options pour les développeurs</b> dans les réglages, et active <b>Débogage USB</b>.</li>
                <li>3. Branche le téléphone à ce PC, puis touche <b>Autoriser</b>.</li>
              </>
            ) : (
              <>
                <li>2. Cherche <b>Options pour les développeurs</b> dans les réglages, et active <b>Débogage sans fil</b> (Android 11 ou plus récent).</li>
                <li>3. Ouvre <b>Débogage sans fil</b>, touche <b>Associer l'appareil avec un code QR</b>, et vise ce code :</li>
              </>
            )}
          </ol>
          {by === "wifi" && <WifiCode state={s.pairing} />}
          <p className="text-xs text-muted-foreground">
            Le débogage laisse ce PC contrôler le téléphone : n'accepte que ton propre PC, et coupe-le quand tu ne t'en sers plus.
          </p>
        </>
      )}
    </>
  );
}

function WifiCode({ state }: { state: AndroidStatus["pairing"] }) {
  const [qr, setQr] = useState("");
  const ask = useCallback(() => api.pairAndroid(true).then((r) => setQr(r.qr)).catch(() => {}), []);
  useEffect(() => {
    void ask();
    return () => void api.pairAndroid(false).catch(() => {});
  }, [ask]);

  let below: ReactNode = "Le téléphone et ce PC doivent être sur le même Wi-Fi.";
  if (state.state === "pairing" || state.state === "done") below = <span className="inline-flex items-center gap-2"><Spinner className="size-4 text-brand" /> Téléphone trouvé, liaison en cours…</span>;
  if (state.state === "error") {
    return (
      <div className="flex flex-col items-center gap-3">
        <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>
        <Button onClick={ask}>Nouveau code</Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3">
      {qr ? (
        <div className="size-44 rounded-2xl bg-white p-3 [&_svg]:size-full" role="img" aria-label="Code à scanner depuis Débogage sans fil" dangerouslySetInnerHTML={{ __html: qr }} />
      ) : (
        <Spinner className="size-7 text-brand" />
      )}
      <p className="text-sm text-muted-foreground">{below}</p>
    </div>
  );
}
