import { useCallback, useEffect, useRef, useState } from "react";
import { Cast, Check, Clapperboard, Globe, MonitorUp, ShieldCheck, Smartphone, Trash2, TriangleAlert, Video, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { api, type Component, type ComponentId, type SetupJob } from "./api";
import { Button, IconButton, Logo, Spinner } from "./ui";

/**
 * "Prépare ton PC" (Windows): what each part of Dualo is for, ticked unless the PC already has it.
 * Shown once at the first launch, then kept in the settings to add or remove a part.
 */
const ABOUT: Record<ComponentId, { icon: LucideIcon; name: string; program?: string; use: string }> = {
  firewall: { icon: ShieldCheck, name: "Connexion au téléphone", use: "Autorise Dualo dans le pare-feu de Windows. Sans cela, le téléphone ne peut pas joindre ce PC." },
  ffmpeg: { icon: Clapperboard, name: "Écran du PC et vidéos", program: "ffmpeg", use: "Envoie l'écran du PC en direct, lit tes vidéos sur le téléphone et crée leurs miniatures." },
  webcam: { icon: Video, name: "Webcam Dualo", use: "La caméra du téléphone devient celle du PC dans Meet, Teams et Zoom." },
  screen: { icon: MonitorUp, name: "Second écran", program: "Virtual Display Driver", use: "Agrandit ton bureau sur un téléphone, une tablette ou une TV, comme un deuxième moniteur." },
  uxplay: { icon: Cast, name: "Écran de l'iPhone sur le PC", program: "UxPlay", use: "Reçoit la recopie d'écran AirPlay. Utile seulement avec un iPhone ou un iPad." },
  scrcpy: { icon: Smartphone, name: "Écran d'un Android sur le PC", program: "scrcpy", use: "Affiche l'écran d'un téléphone Android, par câble USB ou par Wi-Fi." },
  cloudflared: { icon: Globe, name: "Accès hors de chez toi", program: "cloudflared", use: "Joint ce PC en 4G ou depuis un autre Wi-Fi. Reste coupé tant que tu ne l'actives pas dans les réglages." },
};

const megabytes = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} Mo`;
const ready = (c: Component) => c.state === "installed" || c.state === "present";

function useSetup(tickMissing: boolean, onChange?: () => void) {
  const [list, setList] = useState<Component[] | null>(null);
  const [job, setJob] = useState<SetupJob>({ running: false, doing: [], results: {} });
  const [ticked, setTicked] = useState<Set<ComponentId>>(new Set());
  const [error, setError] = useState("");
  const alive = useRef(true);

  /** First launch: tick what the PC lacks, untick what it has. After an installation, only what failed stays ticked. */
  const load = useCallback(async (failed?: SetupJob["results"]) => {
    const { components } = await api.components();
    if (!alive.current) return;
    setList(components);
    setTicked(new Set(components.filter((c) => c.state === "absent" && (failed ? failed[c.id] : tickMissing)).map((c) => c.id)));
  }, [tickMissing]);

  const follow = useCallback(async () => {
    for (;;) {
      const j = await api.setupJob();
      if (!alive.current) return j;
      if (!j.running) return j;
      setJob(j);
      await new Promise((r) => setTimeout(r, 600));
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    // An installation started before this page was opened (or reloaded) is still shown.
    api.setupJob()
      .then(async (j) => {
        if (!j.running) return load();
        await load();
        const end = await follow();
        await load(end.results);
        setJob(end);
      })
      .catch((e: Error) => setError(e.message));
    return () => void (alive.current = false);
  }, [load, follow]);

  const work = async (start: Promise<SetupJob>) => {
    try {
      setJob(await start);
      const j = await follow();
      // Still "running" while the list is read again (a few seconds): the old one would be wrong.
      setJob({ ...j, running: true });
      await load(j.results);
      setJob(j);
      onChange?.();
      return j;
    } catch (e) {
      toast.error((e as Error).message);
      setJob((j) => ({ ...j, running: false, doing: [] }));
      return null;
    }
  };
  return {
    list, job, ticked, error,
    toggle: (id: ComponentId) => setTicked((t) => {
      const n = new Set(t);
      if (!n.delete(id)) n.add(id);
      return n;
    }),
    install: () => work(api.installComponents([...ticked])),
    remove: (id: ComponentId) => work(api.removeComponent(id)),
  };
}

type Setup = ReturnType<typeof useSetup>;

function Row({ c, s, canRemove }: { c: Component; s: Setup; canRemove: boolean }) {
  const a = ABOUT[c.id];
  const doing = s.job.doing.includes(c.id);
  const failed = s.job.results[c.id];
  // Just installed, before the list is read again (a removal leaves an installed part here).
  const done = ready(c) || (s.job.running && failed === "" && c.state === "absent");
  // The PC's own copy is fine, but Dualo's can still be chosen.
  const choice = c.state === "absent" || (c.state === "present" && c.size > 0);
  const off = c.state === "unavailable";
  return (
    <li>
      <label className={`flex items-start gap-3 px-4 py-3.5 sm:gap-4 ${choice && !s.job.running ? "cursor-pointer transition-colors hover:bg-hover" : ""} ${off ? "opacity-60" : ""}`}>
        <input
          type="checkbox"
          className="mt-2.5 size-4.5 shrink-0 accent-brand"
          checked={s.ticked.has(c.id)}
          disabled={!choice || s.job.running}
          onChange={() => s.toggle(c.id)}
        />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <a.icon className="size-4.5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
            {a.name}
            {a.program && <span className="text-xs font-normal text-muted-foreground">{a.program}</span>}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{a.use}</span>
          {c.detail && !ready(c) && <span className="mt-1 block text-xs break-words text-muted-foreground">{c.detail}</span>}
          {failed && !doing && (
            <span role="alert" className="mt-1 flex items-start gap-1.5 text-xs text-destructive">
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              {failed}
            </span>
          )}
        </span>
        <span className="mt-2 shrink-0 text-xs text-muted-foreground tabular-nums">
          {doing ? (
            <Spinner className="size-4.5 text-brand" />
          ) : done ? (
            <span className="flex items-center gap-1 font-medium text-teal-700 dark:text-aqua" title={c.detail || undefined}>
              <Check className="size-4" aria-hidden="true" />
              {c.state === "present" ? "Déjà sur ce PC" : "Installé"}
            </span>
          ) : c.size > 0 ? (
            megabytes(c.size)
          ) : null}
        </span>
        {canRemove && c.removable && (
          <IconButton
            label={`Retirer ${a.name}`}
            className="-my-0.5 hover:text-destructive"
            disabled={s.job.running}
            onClick={async (e) => {
              e.preventDefault();
              const j = await s.remove(c.id);
              if (j && !j.results[c.id]) toast.success(`${a.name} : retiré`);
            }}
          >
            <Trash2 className="size-4" />
          </IconButton>
        )}
      </label>
    </li>
  );
}

function List({ s, canRemove }: { s: Setup; canRemove: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel" aria-busy={s.job.running}>
      {s.list!.map((c) => <Row key={c.id} c={c} s={s} canRemove={canRemove} />)}
    </ul>
  );
}

/** What pressing the button will do: disk space, and the Windows question. */
function Cost({ s }: { s: Setup }) {
  if (s.job.running) {
    const admin = s.job.doing.some((id) => s.list!.find((c) => c.id === id)?.admin);
    return <p className="text-sm text-muted-foreground" role="status">{admin ? "Réponds Oui à la question de Windows, puis patiente." : s.job.doing.length ? "Installation en cours…" : "Vérification…"}</p>;
  }
  const chosen = s.list!.filter((c) => s.ticked.has(c.id));
  if (!chosen.length) return null;
  const size = chosen.reduce((n, c) => n + c.size, 0);
  return (
    <p className="text-sm text-muted-foreground">
      {[size > 0 && `${megabytes(size)} sur le disque.`, chosen.some((c) => c.admin) && "Windows te demandera une seule confirmation."].filter(Boolean).join(" ")}
    </p>
  );
}

const retry = (s: Setup) => [...s.ticked].some((id) => s.job.results[id]);

/** First launch: the whole window. */
export function SetupPage({ onDone }: { onDone: () => void }) {
  const s = useSetup(true);
  const later = async () => {
    // Remember that the question was answered, without installing anything.
    await api.installComponents([]).catch(() => {});
    onDone();
  };
  const tried = Object.keys(s.job.results).length > 0;
  return (
    <main className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
      <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-8 animate-rise">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">Prépare ton PC</h1>
        <p className="mt-2 text-sm text-muted-foreground">Décoche ce qui ne te sert pas. Tu pourras l'ajouter ou le retirer plus tard dans les réglages.</p>
        <div className="mt-6">
          {s.error ? (
            <p role="alert" className="text-sm text-destructive">{s.error}</p>
          ) : s.list ? (
            <List s={s} canRemove={false} />
          ) : (
            <div className="flex items-center gap-3 py-16 text-sm text-muted-foreground" role="status">
              <Spinner className="size-5 text-brand" />
              Dualo regarde ce que ton PC a déjà…
            </div>
          )}
        </div>
      </div>
      </div>
      <div className="border-t border-line bg-panel">
        <div className="mx-auto flex w-full max-w-2xl flex-col-reverse gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-8">
          <div className="flex-1">{s.list && <Cost s={s} />}</div>
          {!s.job.running && (!s.list || s.ticked.size > 0) && <Button variant="ghost" onClick={later}>{tried ? "Continuer sans" : "Plus tard"}</Button>}
          {s.list && (s.job.running || s.ticked.size > 0) && (
            <Button
              variant="primary"
              disabled={s.job.running}
              onClick={async () => {
                const j = await s.install();
                if (j && !Object.values(j.results).some(Boolean)) toast.success("Ton PC est prêt");
              }}
            >
              {s.job.running ? "Patiente…" : retry(s) ? "Réessayer" : "Installer"}
            </Button>
          )}
          {s.list && !s.job.running && s.ticked.size === 0 && <Button variant="primary" onClick={later}>Ouvrir Dualo</Button>}
        </div>
      </div>
    </main>
  );
}

/** Settings: the same list, to add or remove a part. */
export function ComponentsSettings({ onChange }: { onChange: () => void }) {
  const s = useSetup(false, onChange);
  return (
    <section className="mt-10">
      <h2 className="font-semibold">Composants</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Ce que Dualo a installé sur ce PC, et ce que tu peux ajouter.</p>
      <div className="mt-4">
        {s.error ? <p role="alert" className="text-sm text-destructive">{s.error}</p> : s.list ? <List s={s} canRemove /> : <Spinner className="size-5 text-faint" />}
      </div>
      {s.list && (s.job.running || s.ticked.size > 0) && (
        <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
          <div className="flex-1"><Cost s={s} /></div>
          <Button variant="primary" disabled={s.job.running} onClick={s.install}>{s.job.running ? "Patiente…" : retry(s) ? "Réessayer" : "Installer"}</Button>
        </div>
      )}
    </section>
  );
}
