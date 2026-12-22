import { useEffect, useState } from "react";
import {
  BellRing, Clipboard, ExternalLink, Link, Lock, LogOut, Mic, Moon, Pause, Play, Plus, Power, Presentation, RotateCcw, SkipBack, SkipForward,
  Terminal, Trash2, Tv, Video, Volume1, Volume2, VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { api, type QuickAction } from "./api";
import { ConfirmDialog } from "./Actions";
import { words } from "./os";
import { Dictate, OpenLink } from "./LinkAndDictate";
import { Dialog } from "./Dialog";
import { Key } from "./Key";
import { NowPlaying, usePlayer } from "./NowPlaying";
import { Button, IconButton } from "./ui";

const ICON: Record<QuickAction["kind"], typeof Lock> = {
  ring: BellRing,
  lock: Lock,
  sleep: Moon,
  restart: RotateCcw,
  shutdown: Power,
  logoff: LogOut,
  open: ExternalLink,
  command: Terminal,
};

const KEY = "h-[104px] sm:h-[116px]";
const GRID = "grid grid-cols-3 gap-2.5 sm:grid-cols-6";

/** Shorter names, to fit on a key. */
const SHORT: Partial<Record<QuickAction["kind"], string>> = { ring: "Faire sonner", sleep: "Veille", logoff: "Fermer la session" };

/** The keyboard: one key per action on the PC. The PC itself adds its own keys. */
export function QuickActionsPage({ local }: { local: boolean }) {
  const [list, setList] = useState<QuickAction[] | null>(null);
  const [asking, setAsking] = useState<QuickAction | null>(null);
  const [sheet, setSheet] = useState<"link" | "dictate" | null>(null);
  const player = usePlayer();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ label: "", kind: "open" as "open" | "command", value: "", confirm: false });

  useEffect(() => {
    api.actions().then(setList).catch((e) => toast.error((e as Error).message));
  }, []);

  const run = async (a: QuickAction) => {
    try {
      await api.runAction(a.id);
      toast.success(`${a.label} : c'est parti`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const builtin = list?.filter((a) => a.builtin) ?? [];
  const mine = list?.filter((a) => !a.builtin) ?? [];

  const press = (a: QuickAction) => (a.confirm ? setAsking(a) : void run(a));
  const playing = player.s?.playing && player.s.stateKnown !== false;
  const muted = !!player.s?.muted;

  const media = (
    <>
      <Key bare tone="ink" icon={SkipBack} iconSize={28} label="Précédent" className={KEY} onClick={() => player.act("prev")} />
      <Key bare tone="ink" icon={playing ? Pause : Play} iconSize={32} label={playing ? "Pause" : "Lecture"} className={KEY} onClick={() => player.act("playpause")} />
      <Key bare tone="ink" icon={SkipForward} iconSize={28} label="Suivant" className={KEY} onClick={() => player.act("next")} />
      <Key icon={Volume1} label="Moins fort" className={KEY} onClick={() => player.act("volume-down")} />
      <Key icon={VolumeX} label={muted ? "Remettre le son" : "Couper le son"} pressed={muted} className={KEY} onClick={() => player.act("mute")} />
      <Key icon={Volume2} label="Plus fort" className={KEY} onClick={() => player.act("volume-up")} />
    </>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pt-1 sm:px-7 md:pt-2 animate-rise">
      <h1 className="display mb-6 hidden text-4xl md:block">Commandes</h1>
      <div className={local ? "deck" : ""}>
        {local ? (
          <div className="grid gap-3 md:grid-cols-2">
            <NowPlaying player={player} />
            <div className="grid grid-cols-3 gap-2.5">{media}</div>
          </div>
        ) : (
          <>
            <NowPlaying player={player} className="mb-3" />
            <div className={GRID}>
              {media}
              <Key icon={Presentation} label="Présentation" tone="aqua" className={KEY} href="#/player" />
              <Key icon={Video} label="Webcam" className={KEY} href="#/camera" />
              <Key icon={Tv} label="Second écran" className={KEY} href="#/screen" />
              <Key icon={Clipboard} label="Presse-papiers" className={KEY} href="#/clipboard" />
              <Key icon={Link} label="Ouvrir un lien" className={KEY} onClick={() => setSheet("link")} />
              <Key icon={Mic} label="Dicter" tone="blue" className={KEY} onClick={() => setSheet("dictate")} />
            </div>
          </>
        )}
        <div className={`${GRID} mt-2.5`}>
          {builtin.map((a) => (
            <Key key={a.id} icon={ICON[a.kind]} label={SHORT[a.kind] ?? a.label} tone={a.kind === "shutdown" ? "red" : "light"} className={KEY} onClick={() => press(a)} />
          ))}
        </div>

        {(local || mine.length > 0) && <h2 className="mt-8 mb-3 text-lg font-semibold tracking-tight">Mes touches</h2>}
        <div className={GRID}>
          {mine.map((a) => (
            <div key={a.id} className="relative">
              <Key icon={ICON[a.kind]} label={a.label} tone="blue" className={KEY} onClick={() => press(a)} />
              {local && (
                <IconButton
                  label={`Supprimer ${a.label}`}
                  className="absolute top-2 right-2.5 size-8 text-white/85 hover:bg-white/20 hover:text-white"
                  onClick={async () => setList(await api.deleteAction(a.id))}
                >
                  <Trash2 className="size-4" />
                </IconButton>
              )}
            </div>
          ))}
          {local && <Key icon={Plus} label="Ajouter" hint="Site, app ou script" tone="add" className={KEY} onClick={() => setEditing(true)} />}
        </div>
        {!local && !mine.length && list && <p className="mt-6 px-1 text-sm text-muted-foreground">Sur le PC, dans Dualo › Commandes, tu peux ajouter tes propres touches : un site, une app, un script.</p>}
      </div>

      <Dialog open={sheet === "link"} onClose={() => setSheet(null)} title="Ouvrir un lien sur le PC">
        <OpenLink />
      </Dialog>
      <Dialog open={sheet === "dictate"} onClose={() => setSheet(null)} title="Dicter sur le PC">
        <Dictate />
      </Dialog>

      <ConfirmDialog
        open={!!asking}
        title={asking ? `${asking.label} ?` : ""}
        confirm={asking?.label ?? "OK"}
        onClose={() => setAsking(null)}
        onConfirm={async () => {
          if (asking) await run(asking);
          setAsking(null);
        }}
      >
        <p>{asking?.kind === "shutdown" || asking?.kind === "restart" ? "Le PC s'arrête dans 5 secondes. Les documents non enregistrés seront perdus." : "Le PC va exécuter cette action."}</p>
      </ConfirmDialog>

      <Dialog open={editing} onClose={() => setEditing(false)} title="Nouvelle touche">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              setList(await api.saveAction(form));
              setForm({ label: "", kind: "open", value: "", confirm: false });
              setEditing(false);
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <label className="block text-sm">
            <span className="text-muted-foreground">Nom de la touche</span>
            <input
              required
              maxLength={40}
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="Ex. : Ouvrir YouTube"
              className="mt-1 h-10 w-full rounded-xl border border-line bg-card px-3 text-base outline-none focus-visible:border-brand md:text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {(["open", "command"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setForm({ ...form, kind: k })}
                className={`rounded-xl border px-3 py-2 ${form.kind === k ? "border-brand bg-brand/10 text-brand" : "border-line"}`}
              >
                {k === "open" ? "Ouvrir (site, fichier, app)" : words().shell}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            <span className="text-muted-foreground">{form.kind === "open" ? "Adresse, fichier ou programme" : "Commande"}</span>
            <input
              required
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
              placeholder={form.kind === "open" ? `https://youtube.com  ou  ${words().app}` : words().example}
              className="mt-1 h-10 w-full rounded-xl border border-line bg-card px-3 font-mono text-base outline-none focus-visible:border-brand md:text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.checked })} />
            Demander une confirmation avant
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" onClick={() => setEditing(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Enregistrer
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
