import { useEffect, useState } from "react";
import { BellRing, ExternalLink, Lock, LogOut, Moon, Plus, Power, RotateCcw, Terminal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, type QuickAction } from "./api";
import { ConfirmDialog } from "./Actions";
import { Dictate, OpenLink } from "./LinkAndDictate";
import { Dialog } from "./Dialog";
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

/** Quick commands: one button per action on the PC. The PC itself adds its own commands. */
export function QuickActionsPage({ local }: { local: boolean }) {
  const [list, setList] = useState<QuickAction[] | null>(null);
  const [asking, setAsking] = useState<QuickAction | null>(null);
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

  const Tile = ({ a }: { a: QuickAction }) => {
    const Icon = ICON[a.kind];
    const danger = a.kind === "shutdown" || a.kind === "restart";
    return (
      <div className="relative">
        <button
          onClick={() => (a.confirm ? setAsking(a) : void run(a))}
          className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-5 text-sm font-medium transition active:scale-[0.98] ${
            danger ? "border-red-500/30 bg-red-500/5 text-red-600 dark:text-red-400" : "border-line bg-card hover:bg-accent"
          }`}
        >
          <Icon className="size-6" />
          <span className="text-center leading-tight">{a.label}</span>
        </button>
        {local && !a.builtin && (
          <IconButton
            label={`Supprimer ${a.label}`}
            className="absolute top-1 right-1 size-7 hover:text-red-500"
            onClick={async () => setList(await api.deleteAction(a.id))}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-5">
      {!local && (
        <div className="mb-8 space-y-4">
          <OpenLink />
          <Dictate />
        </div>
      )}
      <p className="mb-4 text-sm text-muted-foreground">Un bouton, une action sur le PC. Éteindre, redémarrer et mettre en veille demandent une confirmation.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {builtin.map((a) => (
          <Tile key={a.id} a={a} />
        ))}
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="font-semibold">Mes commandes</h2>
        {local && (
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing(true)}>
            Ajouter
          </Button>
        )}
      </div>
      {mine.length ? (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {mine.map((a) => (
            <Tile key={a.id} a={a} />
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          {local
            ? "Ajoute tes propres boutons : ouvrir un site ou une app, lancer une commande ou un script."
            : "Aucune pour l'instant : on les ajoute depuis Dualo sur le PC (Commandes › Ajouter)."}
        </p>
      )}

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

      <Dialog open={editing} onClose={() => setEditing(false)} title="Nouvelle commande">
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
            <span className="text-muted-foreground">Nom du bouton</span>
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
                {k === "open" ? "Ouvrir (site, fichier, app)" : "Commande PowerShell"}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            <span className="text-muted-foreground">{form.kind === "open" ? "Adresse, fichier ou programme" : "Commande"}</span>
            <input
              required
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
              placeholder={form.kind === "open" ? "https://youtube.com  ou  C:\\…\\app.exe" : "Start-Process notepad"}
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
