import type { ReactNode } from "react";
import { ArrowDownAZ, ArrowDownWideNarrow, ArrowUpNarrowWide, Check, LayoutGrid, List } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TypeIcon, type TypeIconName } from "./TypeIcon";

export type SortKey = "name" | "date" | "size";
export type SortDir = "asc" | "desc";
export type Sort = { key: SortKey; dir: SortDir };

const SORT_LABEL: Record<SortKey, string> = { name: "Nom", date: "Date", size: "Taille" };

/** "Trier par" menu: key + direction (A→Z, recent first, biggest first…). */
export function SortMenu({ value, onChange, keys = ["name", "date", "size"] }: { value: Sort; onChange: (s: Sort) => void; keys?: SortKey[] }) {
  const dirLabel = (k: SortKey, d: SortDir) =>
    k === "name" ? (d === "asc" ? "A → Z" : "Z → A") : k === "date" ? (d === "desc" ? "Plus récent d'abord" : "Plus ancien d'abord") : d === "desc" ? "Plus gros d'abord" : "Plus petit d'abord";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-1.5 rounded-xl px-2.5 text-muted-foreground hover:text-foreground" aria-label="Trier">
          {value.key === "name" ? <ArrowDownAZ /> : value.dir === "desc" ? <ArrowDownWideNarrow /> : <ArrowUpNarrowWide />}
          <span className="hidden sm:inline">{SORT_LABEL[value.key]}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-xl">
        <DropdownMenuLabel>Trier par</DropdownMenuLabel>
        {keys.map((k) => (
          <DropdownMenuItem
            key={k}
            onSelect={() => onChange({ key: k, dir: k === value.key ? value.dir : k === "name" ? "asc" : "desc" })}
            className="rounded-lg"
          >
            <Check className={cn("size-4", value.key === k ? "opacity-100" : "opacity-0")} />
            {SORT_LABEL[k]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Ordre</DropdownMenuLabel>
        {(["asc", "desc"] as const)
          .slice()
          .sort((a) => ((value.key === "name" ? a === "asc" : a === "desc") ? -1 : 1))
          .map((d) => (
            <DropdownMenuItem key={d} onSelect={() => onChange({ ...value, dir: d })} className="rounded-lg">
              <Check className={cn("size-4", value.dir === d ? "opacity-100" : "opacity-0")} />
              {dirLabel(value.key, d)}
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Grid / list switch. */
export function ViewToggle({ value, onChange }: { value: "grid" | "list"; onChange: (v: "grid" | "list") => void }) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as "grid" | "list")}
      variant="outline"
      className="rounded-xl bg-card"
      aria-label="Affichage"
    >
      <ToggleGroupItem value="grid" aria-label="Vue en grille" className="size-9 rounded-l-xl data-[state=on]:bg-accent data-[state=on]:text-accent-foreground">
        <LayoutGrid className="size-4" />
      </ToggleGroupItem>
      <ToggleGroupItem value="list" aria-label="Vue en liste" className="size-9 rounded-r-xl data-[state=on]:bg-accent data-[state=on]:text-accent-foreground">
        <List className="size-4" />
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

/** Pill-shaped filter chips (single choice). */
export function Segmented<T extends string>({
  value, onChange, options, label, className,
}: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; count?: number; icon?: TypeIconName }[]; label: string; className?: string }) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={label}
      spacing={2}
      className={cn("flex-wrap", className)}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className={cn(
            "h-10 gap-2 rounded-full bg-card px-4 text-sm font-medium text-foreground shadow-[0_1px_3px_rgb(11_16_32/0.1)] transition-colors hover:bg-hover hover:text-foreground",
            "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
            o.icon && "pl-1.5",
          )}
        >
          {o.icon && (
            <span className="flex size-7 items-center justify-center rounded-full bg-sunken in-data-[state=on]:bg-white">
              <TypeIcon name={o.icon} className="size-[18px]" />
            </span>
          )}
          {o.label}
          {o.count !== undefined && <span className="text-[13px] font-normal tabular-nums opacity-65">{o.count}</span>}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** Generic comparator for the sort menu. */
export function compareBy<T extends { name: string; mtime: number; size?: number; kind?: string }>(sort: Sort) {
  const f = sort.dir === "asc" ? 1 : -1;
  return (a: T, b: T) => {
    // Folders first, whatever the order.
    if ((a.kind === "folder") !== (b.kind === "folder")) return a.kind === "folder" ? -1 : 1;
    const v =
      sort.key === "name"
        ? a.name.localeCompare(b.name, "fr", { numeric: true, sensitivity: "base" })
        : sort.key === "date"
          ? a.mtime - b.mtime
          : (a.size ?? 0) - (b.size ?? 0);
    return v * f || a.name.localeCompare(b.name, "fr", { numeric: true });
  };
}

/** File-type filter shared by the PC explorer and the iPhone pages. */
export type KindFilter = "all" | "folder" | "image" | "video" | "audio" | "document" | "other";
export const KIND_FILTERS: { value: KindFilter; label: string; icon: TypeIconName }[] = [
  { value: "all", label: "Tout", icon: "all" },
  { value: "folder", label: "Dossiers", icon: "folder" },
  { value: "image", label: "Images", icon: "image" },
  { value: "video", label: "Vidéos", icon: "video" },
  { value: "audio", label: "Audio", icon: "audio" },
  { value: "document", label: "Documents", icon: "document" },
  { value: "other", label: "Autres", icon: "other" },
];
export function matchesKind(k: string, f: KindFilter): boolean {
  if (f === "all") return true;
  if (f === "other") return k === "archive" || k === "code" || k === "other";
  return k === f;
}
