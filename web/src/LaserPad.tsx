import { useEffect, useRef, useState } from "react";
import { Crosshair } from "lucide-react";

/**
 * Laser pointer pad: slide a finger, the red dot moves on the PC's screen (like a trackpad).
 * Lifting the finger hides the dot after a moment.
 */
export function LaserPad() {
  const ws = useRef<WebSocket | null>(null);
  const pos = useRef({ x: 0.5, y: 0.5 });
  const last = useRef<{ x: number; y: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [active, setActive] = useState(false);

  const socket = () => {
    if (ws.current && ws.current.readyState <= 1) return ws.current;
    ws.current = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/laser`);
    return ws.current;
  };
  const send = (msg: string) => {
    const s = socket();
    if (s.readyState === 1) s.send(msg);
    else s.addEventListener("open", () => s.send(msg), { once: true });
  };
  useEffect(() => () => ws.current?.close(), []);

  return (
    <div
      className={`relative mt-3 flex h-56 touch-none select-none flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-sm transition ${
        active ? "border-red-500 bg-red-500/10 text-red-600 dark:text-red-400" : "border-line bg-panel text-muted-foreground"
      }`}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        if (hideTimer.current) clearTimeout(hideTimer.current);
        last.current = { x: e.clientX, y: e.clientY };
        setActive(true);
        send(`${pos.current.x} ${pos.current.y}`);
      }}
      onPointerMove={(e) => {
        if (!last.current) return;
        const r = e.currentTarget.getBoundingClientRect();
        // The pad maps to about half the screen: two strokes cross it, precise enough to point.
        const dx = ((e.clientX - last.current.x) / r.width) * 0.55;
        const dy = ((e.clientY - last.current.y) / r.height) * 0.55;
        last.current = { x: e.clientX, y: e.clientY };
        pos.current = { x: Math.min(1, Math.max(0, pos.current.x + dx)), y: Math.min(1, Math.max(0, pos.current.y + dy)) };
        send(`${pos.current.x.toFixed(4)} ${pos.current.y.toFixed(4)}`);
      }}
      onPointerUp={() => {
        last.current = null;
        setActive(false);
        hideTimer.current = setTimeout(() => send("hide"), 1500);
      }}
      onPointerCancel={() => {
        last.current = null;
        setActive(false);
        send("hide");
      }}
    >
      <Crosshair className="size-7" />
      <span className="font-medium">{active ? "Pointeur actif" : "Pointeur laser"}</span>
      <span className="px-6 text-center text-xs">Pose le doigt et fais-le glisser : un point rouge suit sur l'écran du PC.</span>
    </div>
  );
}
