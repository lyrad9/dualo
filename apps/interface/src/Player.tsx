import { ChevronLeft, ChevronRight, Monitor, Play, Square, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "./api";
import { Key } from "./Key";
import { LaserPad } from "./LaserPad";
import { can } from "./os";

/** The phone as a slideshow clicker (PowerPoint, PDF, Google Slides…). */
export function Slides() {
  const act = (action: string) => api.playerAction(action).catch((e) => toast.error((e as Error).message));
  return (
    <div className="mx-auto max-w-xl px-4 pt-2 md:pt-6 animate-rise">
      <h1 className="display mb-3 hidden text-4xl md:block">Présentation</h1>
      <p className="mb-5 text-[15px] text-muted-foreground">Ouvre ta présentation sur le PC et garde sa fenêtre au premier plan.</p>
      <div className="grid grid-cols-2 gap-2.5">
        <Key icon={ChevronLeft} iconSize={56} label="Diapo précédente" bare className="h-52" onClick={() => act("slide-prev")} />
        <Key icon={ChevronRight} iconSize={56} label="Diapo suivante" bare tone="aqua" className="h-52" onClick={() => act("slide-next")} />
      </div>
      <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Key icon={Play} label="Démarrer" tone="blue" className="h-28" onClick={() => act("slide-start")} />
        <Key icon={Monitor} label="Depuis cette diapo" className="h-28" onClick={() => act("slide-here")} />
        <Key icon={Square} label="Écran noir" tone="ink" className="h-28" onClick={() => act("slide-black")} />
        <Key icon={X} label="Quitter" className="h-28" onClick={() => act("slide-end")} />
      </div>
      {can().laser && <LaserPad />}
    </div>
  );
}
