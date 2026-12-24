import { useEffect, useState } from "react";
import { ChevronRight, ClipboardCopy, Pencil, CornerLeftUp, Folder, HardDrive, MonitorSmartphone, Plus, Power, Trash2 } from "lucide-react";
import { api, type BrowseResult, type ScreenInfo, type Settings as S } from "./api";
import { Dialog } from "./Dialog";
import { can, pcOs } from "./os";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Devices } from "./Devices";
import { IphoneNotifySettings, WinNotifySettings } from "./Notifications";
import { RemoteAccessSettings } from "./RemoteAccess";
import { ComponentsSettings } from "./Setup";
import { Button, IconButton, SlideRow, Spinner } from "./ui";
import { UpdateSettings } from "./Update";

const TABS = [
  { id: "general", label: "Général" },
  { id: "appareils", label: "Appareils" },
  { id: "partage", label: "Partage" },
  { id: "pilotage", label: "Pilotage" },
  { id: "acces", label: "Accès hors domicile" },
  { id: "notifications", label: "Notifications" },
  { id: "composants", label: "Composants" },
];

export function Settings({ tab, onRootsChanged }: { tab?: string; onRootsChanged: () => void }) {
  const tabs = TABS.filter((x) => x.id !== "composants" || pcOs() === "windows");
  const current = tabs.some((x) => x.id === tab) ? tab! : "general";
  const [s, setS] = useState<S | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Counts the changes of components: the switches that depend on them are read again.
  const [parts, setParts] = useState(0);
  const [picking, setPicking] = useState(false);
  const [removing, setRemoving] = useState<S["roots"][number] | null>(null);

  useEffect(() => {
    api.settings().then(setS).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="p-8 text-red-500">{error}</p>;
  if (!s) return <div className="flex justify-center p-16"><Spinner className="size-6 text-faint" /></div>;

  return (
    <Tabs value={current} onValueChange={(v) => (location.hash = `#/settings/${v}`)} className="h-full min-h-0 gap-0">
      <div className="mx-auto w-full max-w-4xl shrink-0 px-4 pt-2 pb-3 sm:px-8 md:pt-4">
        <h1 className="display hidden text-4xl md:block">Réglages</h1>
        <SlideRow>
          <TabsList aria-label="Réglages" className="gap-2 bg-transparent p-0.5 group-data-[orientation=horizontal]/tabs:h-auto md:mt-4">
            {tabs.map((x) => (
              <TabsTrigger key={x.id} value={x.id} className="h-10 flex-none rounded-full bg-card px-4 text-foreground shadow-[0_1px_3px_rgb(11_16_32/0.1)] hover:bg-hover data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:data-[state=active]:bg-primary">
                {x.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </SlideRow>
      </div>
      <div key={current} className="page-scroll flex-1 [scrollbar-gutter:stable_both-edges]">
        <div className="mx-auto w-full max-w-4xl px-4 pt-2 sm:px-8 animate-rise [&>div>section:first-child]:mt-2">
          <TabsContent value="general">
      <section className="mt-10">
        <h2 className="font-semibold">Démarrage</h2>
        <label className="mt-4 flex cursor-pointer items-center gap-4 rounded-2xl border border-line bg-panel px-4 py-3.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-aqua/15 text-teal-600 dark:text-aqua">
            <Power className="size-4.5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium">{pcOs() === "windows" ? "Lancer Dualo avec Windows" : "Lancer Dualo à l'ouverture de la session"}</p>
            <p className="text-xs text-muted-foreground">Ton téléphone trouve toujours ton PC, sans rien lancer à la main.</p>
          </div>
          <Switch checked={s.autostart} onCheckedChange={async (v) => {
              const r = await api.setAutostart(v);
              setS({ ...s, autostart: r.autostart });
            }} />
        </label>
      </section>
      <section className="mt-10">
        <h2 className="font-semibold">Ce PC</h2>
        <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-panel text-sm">
          <NameRow
            label="Nom du PC"
            hint="Le nom que voient tes appareils."
            value={s.deviceName}
            onSave={async (v) => {
              const r = await api.setPcName(v);
              setS({ ...s, deviceName: r.deviceName });
            }}
          />
          <div className="flex items-center gap-4 px-4 py-3">
            <p className="w-32 shrink-0 text-muted-foreground">Adresse</p>
            <p className="font-mono text-xs leading-5">{s.addresses.map((a) => `${a}:${s.port}`).join("  ·  ") || "Pas de réseau"}</p>
          </div>
        </div>
        <ScreenNames />
      </section>
            <UpdateSettings />
          </TabsContent>
          <TabsContent value="appareils" className="pt-2">
            <Devices />
          </TabsContent>
          <TabsContent value="partage">
      <section className="mt-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-semibold">Dossiers partagés</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Ton téléphone ne voit que ces dossiers, rien d'autre sur ton PC.</p>
          </div>
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setPicking(true)}>Ajouter</Button>
        </div>
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
          {s.roots.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Aucun dossier partagé.</li>}
          {s.roots.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
                <Folder className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.name}</p>
                <p className="truncate text-xs text-muted-foreground">{r.path}</p>
              </div>
              <IconButton label={`Ne plus partager ${r.name}`} onClick={() => setRemoving(r)} className="hover:text-red-500">
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-10">
        <h2 className="font-semibold">Presse-papiers</h2>
        <label className="mt-4 flex cursor-pointer items-center gap-4 rounded-2xl border border-line bg-panel px-4 py-3.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <ClipboardCopy className="size-4.5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium">Presse-papiers partagé</p>
            <p className="text-xs text-muted-foreground">Le texte copié sur le PC arrive dans le presse-papiers du téléphone (app Dualo ouverte), et le téléphone peut envoyer le sien.</p>
          </div>
          <Switch checked={s.clipboard} onCheckedChange={async (v) => {
              const r = await api.setClipboardSync(v);
              setS({ ...s, clipboard: r.enabled });
            }} />
        </label>
      </section>
          </TabsContent>
          <TabsContent value="pilotage">
      <section className="mt-10">
        <h2 className="font-semibold">Pilotage</h2>
        <label className="mt-4 flex cursor-pointer items-center gap-4 rounded-2xl border border-line bg-panel px-4 py-3.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <MonitorSmartphone className="size-4.5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium">Piloter ce PC depuis le téléphone</p>
            <p className="text-xs text-muted-foreground">Désactivé tant que tu ne le demandes pas. Une fois activé, tes appareils connectés voient l'écran et contrôlent la souris et le clavier.</p>
          </div>
          <Switch checked={s.remoteControl} onCheckedChange={async (v) => {
              const r = await api.setRemote(v);
              setS({ ...s, remoteControl: r.enabled });
            }} />
        </label>
      </section>
            {can().dynamicLock && <DynamicLockSetting />}
          </TabsContent>
          <TabsContent value="acces">
            <RemoteAccessSettings key={parts} />
          </TabsContent>
          <TabsContent value="notifications">
            <IphoneNotifySettings />
            {can().osNotifications && <WinNotifySettings />}
          </TabsContent>
          {pcOs() === "windows" && (
            <TabsContent value="composants">
              <ComponentsSettings onChange={() => setParts((n) => n + 1)} />
            </TabsContent>
          )}
        </div>
      </div>

      <FolderPicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={async (path, name) => {
          const r = await api.addRoot(name, path);
          setS({ ...s, roots: r.roots });
          setPicking(false);
          onRootsChanged();
        }}
      />
      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Ne plus partager ce dossier ?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>Annuler</Button>
            <Button
              variant="primary"
              onClick={async () => {
                const r = await api.removeRoot(removing!.id);
                setS({ ...s, roots: r.roots });
                setRemoving(null);
                onRootsChanged();
              }}
            >
              Ne plus partager
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          « {removing?.name} » disparaît de Dualo. Le dossier et ses fichiers restent sur ton PC.
        </p>
      </Dialog>
    </Tabs>
  );
}

function FolderPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (path: string, name: string) => Promise<void> }) {
  const [res, setRes] = useState<BrowseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");

  const browse = (path?: string) => {
    setError(null);
    api.browse(path).then((r) => {
      setRes(r);
      setName(r.path ? r.path.split(/[\\/]/).filter(Boolean).pop() ?? "" : "");
    }).catch((e) => setError(e.message));
  };
  useEffect(() => {
    if (open) browse();
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Choisir un dossier à partager"
      wide
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom affiché"
            disabled={!res?.path}
            className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-panel px-3 text-sm outline-none focus:border-brand disabled:opacity-50"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Annuler</Button>
            <Button
              variant="primary"
              disabled={!res?.path}
              onClick={() => res?.path && onPick(res.path, name).catch((e) => setError(e.message))}
            >
              Partager ce dossier
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex items-center gap-2 rounded-xl bg-sunken px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{res?.path ?? "Ce PC"}</span>
        {res?.path && (
          <IconButton label="Dossier parent" className="size-7" onClick={() => browse(res.parent ?? undefined)}>
            <CornerLeftUp className="size-4" />
          </IconButton>
        )}
      </div>
      {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
      <ul className="mt-3 min-h-60">
        {!res ? (
          <li className="flex justify-center py-10"><Spinner className="size-5 text-faint" /></li>
        ) : res.dirs.length === 0 ? (
          <li className="py-10 text-center text-sm text-muted-foreground">Aucun sous-dossier.</li>
        ) : (
          res.dirs.map((d) => (
            <li key={d.path}>
              <button onClick={() => browse(d.path)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-hover">
                {res.path ? <Folder className="size-4.5 text-brand" /> : <HardDrive className="size-4.5 text-muted-foreground" />}
                <span className="flex-1 truncate">{d.name}</span>
                <ChevronRight className="size-4 text-faint" />
              </button>
            </li>
          ))
        )}
      </ul>
    </Dialog>
  );
}

/** A name with an inline "Renommer" editor. */
function NameRow({ label, hint, value, onSave }: { label: string; hint?: string; value: string; onSave: (v: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await onSave(draft.trim());
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <div className="w-32 shrink-0">
        <p className="text-muted-foreground">{label}</p>
        {hint && !editing ? <p className="text-[11px] text-faint">{hint}</p> : null}
      </div>
      {editing ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input
            autoFocus
            value={draft}
            maxLength={40}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
            className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-card px-3 text-base outline-none focus-visible:border-brand md:text-sm"
          />
          <Button variant="primary" type="submit" disabled={busy}>OK</Button>
        </form>
      ) : (
        <>
          <p className="min-w-0 flex-1 truncate font-medium">{value}</p>
          <IconButton label={`Renommer ${value}`} onClick={() => { setDraft(value); setEditing(true); }}>
            <Pencil className="size-4" />
          </IconButton>
        </>
      )}
    </div>
  );
}

/** The PC's screens, renamable (the names show in the remote control and the TV page). */
function ScreenNames() {
  const [list, setList] = useState<ScreenInfo[] | null>(null);
  useEffect(() => {
    api.screens().then(setList).catch(() => setList([]));
  }, []);
  if (!list?.length) return null;
  return (
    <>
      <h3 className="mt-6 text-sm font-semibold">Écrans</h3>
      <div className="mt-3 divide-y divide-line rounded-2xl border border-line bg-panel text-sm">
        {list.map((sc) => (
          <NameRow
            key={sc.id}
            label={`${sc.w} × ${sc.h}`}
            hint={sc.virtual ? "Second écran virtuel" : sc.primary ? "Écran principal" : undefined}
            value={sc.label}
            onSave={async (v) => setList(await api.renameScreen(sc.id, v))}
          />
        ))}
      </div>
    </>
  );
}

/** Lock the PC when the paired iPhone goes away (Windows' Dynamic Lock, over Bluetooth). */
function DynamicLockSetting() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    api.dynamicLock().then((r) => setOn(r.enabled)).catch(() => setOn(null));
  }, []);
  if (on === null) return null;
  return (
    <section className="mt-10">
      <label className="flex cursor-pointer items-start gap-4 rounded-2xl border border-line bg-panel px-4 py-3.5">
        <div className="flex-1">
          <p className="text-sm font-medium">Verrouiller le PC quand je pars</p>
          <p className="text-xs text-muted-foreground">
            Le PC se verrouille tout seul environ 30 secondes après que ton téléphone s'éloigne (Bluetooth). Il faut que le téléphone soit appairé au PC
            en Bluetooth (Paramètres › Bluetooth et appareils).
          </p>
        </div>
        <Switch checked={on} onCheckedChange={async (v) => setOn((await api.setDynamicLock(v)).enabled)} />
      </label>
    </section>
  );
}
