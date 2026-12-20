import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Download, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Dialog } from "./Dialog";
import { Button } from "./ui";

export type MenuItem = { label: string; icon: ReactNode; onSelect: () => void; danger?: boolean };

export const menuIcons = {
  rename: <Pencil className="size-4" />,
  download: <Download className="size-4" />,
  remove: <Trash2 className="size-4" />,
};

/** "⋯" button with a small popover menu. */
export function ItemMenu({ items, className = "" }: { items: MenuItem[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-label="Actions"
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex size-8 items-center justify-center rounded-lg bg-panel/90 text-muted-foreground shadow-sm ring-1 ring-line backdrop-blur hover:text-fg"
      >
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-9 z-30 w-48 overflow-hidden rounded-xl border border-line bg-raised py-1 shadow-xl animate-rise">
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                it.onSelect();
              }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-hover ${it.danger ? "text-red-600 dark:text-red-400" : "text-fg"}`}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Round checkbox shown on a card's corner. */
export function SelectBox({ checked, onToggle, visible }: { checked: boolean; onToggle: () => void; visible: boolean }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      role="checkbox"
      aria-checked={checked}
      aria-label={checked ? "Désélectionner" : "Sélectionner"}
      className={`inline-flex size-6 items-center justify-center rounded-full border-2 transition-all ${
        checked ? "border-brand bg-brand text-white" : "border-white bg-black/25 text-transparent backdrop-blur"
      } ${visible || checked ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
    >
      <Check className="size-3.5" strokeWidth={3} />
    </button>
  );
}

export function RenameDialog({
  open, initial, onClose, onRename,
}: { open: boolean; initial: string; onClose: () => void; onRename: (name: string) => Promise<void> }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setName(initial);
    setError(null);
    // Select the name without its extension, like Windows does.
    setTimeout(() => {
      const dot = initial.lastIndexOf(".");
      input.current?.setSelectionRange(0, dot > 0 ? dot : initial.length);
    }, 30);
  }, [open, initial]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n || n === initial) return onClose();
    setBusy(true);
    try {
      await onRename(n);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Renommer">
      <form onSubmit={submit} className="space-y-3 pt-1">
        <input
          ref={input}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-10 w-full rounded-xl border border-line bg-panel px-3 text-sm outline-none focus:border-brand"
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" variant="primary" disabled={busy || !name.trim()}>Renommer</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ConfirmDialog({
  open, title, children, confirm, onClose, onConfirm,
}: { open: boolean; title: string; children: ReactNode; confirm: string; onClose: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) setError(null);
  }, [open]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            className="bg-red-600 shadow-red-600/30 hover:bg-red-700"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onConfirm();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "…" : confirm}
          </Button>
        </>
      }
    >
      <div className="space-y-2 text-sm text-muted-foreground">{children}</div>
      {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
    </Dialog>
  );
}

/** Start several downloads one after the other (browsers block a burst of simultaneous ones). */
export function downloadAll(urls: string[]): void {
  urls.forEach((u, i) =>
    setTimeout(() => {
      const a = document.createElement("a");
      a.href = u;
      a.download = "";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, i * 400),
  );
}
