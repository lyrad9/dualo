import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChevronDown, ChevronLeft, Hand, Keyboard, KeyboardOff, Monitor, MonitorSmartphone, MousePointer2, Settings2, X, ZoomOut,
} from "lucide-react";
import { Spinner } from "./ui";
import { YuvRenderer } from "./yuv";

/**
 * Piloter le PC depuis l'iPhone.
 * - Vidéo H.264 décodée par WebCodecs (repli : images JPEG).
 * - Curseur dessiné ici, il suit le doigt sans attendre l'image du PC.
 * - Gestes façon « Bureau à distance » : un doigt = souris (accélération), toucher = clic,
 *   appui long = clic droit, toucher puis glisser = glisser-déposer, pincer = zoom,
 *   deux doigts = défiler (ou se déplacer dans l'image zoomée), toucher à deux doigts = clic droit.
 */

type Mode = "trackpad" | "touch";
type Quality = "low" | "medium" | "high";
type Conn = "connecting" | "live" | "closed" | "refused";
type ScreenInfo = { list: { i: number; w: number; h: number; primary: boolean; name: string }[]; current: number; w: number; h: number };
type Mod = 0 | 1 | 2; // off, once, locked

/** Talks to the iPhone app around the WebView (no-op in Safari). */
const toApp = (m: object) => (window as unknown as { ReactNativeWebView?: { postMessage: (s: string) => void } }).ReactNativeWebView?.postMessage(JSON.stringify(m));

const pref = <T extends string>(k: string, d: T): T => {
  try {
    return (localStorage.getItem(k) as T) || d;
  } catch {
    return d;
  }
};
const store = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

const MODS = [
  { id: "ctrl", label: "Ctrl", vk: 17 },
  { id: "alt", label: "Alt", vk: 18 },
  { id: "shift", label: "Maj", vk: 16 },
  { id: "win", label: "⊞", vk: 91, ext: true },
] as const;
type ModId = (typeof MODS)[number]["id"];

type Key = { label: string; vk: number; ext?: boolean; with?: ModId[]; wide?: boolean };
const PAGE1: Key[] = [
  { label: "Échap", vk: 27 },
  { label: "Tab", vk: 9 },
  { label: "⌫", vk: 8 },
  { label: "Suppr", vk: 46, ext: true },
  { label: "Entrée", vk: 13, wide: true },
  { label: "←", vk: 37, ext: true },
  { label: "↑", vk: 38, ext: true },
  { label: "↓", vk: 40, ext: true },
  { label: "→", vk: 39, ext: true },
  { label: "Début", vk: 36, ext: true },
  { label: "Fin", vk: 35, ext: true },
  { label: "Pg↑", vk: 33, ext: true },
  { label: "Pg↓", vk: 34, ext: true },
];
const PAGE2: Key[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ label: `F${i + 1}`, vk: 112 + i })),
  { label: "Alt+Tab", vk: 9, with: ["alt"] },
  { label: "Bureau", vk: 68, with: ["win"] },
  { label: "Verrouiller", vk: 76, with: ["win"] },
  { label: "Fenêtres", vk: 9, with: ["win"] },
  { label: "Copier", vk: 67, with: ["ctrl"] },
  { label: "Coller", vk: 86, with: ["ctrl"] },
  { label: "Couper", vk: 88, with: ["ctrl"] },
  { label: "Annuler", vk: 90, with: ["ctrl"] },
  { label: "Tout", vk: 65, with: ["ctrl"] },
  { label: "Enregistrer", vk: 83, with: ["ctrl"] },
  { label: "Capture", vk: 83, with: ["win", "shift"] },
  { label: "Alt+F4", vk: 115, with: ["alt"] },
];

/** Hardware / special keys from a physical keyboard paired with the iPhone. */
const KEY_NAMES: Record<string, [number, boolean?]> = {
  Escape: [27], Tab: [9], Enter: [13], Backspace: [8], Delete: [46, true], ArrowLeft: [37, true], ArrowUp: [38, true],
  ArrowRight: [39, true], ArrowDown: [40, true], Home: [36, true], End: [35, true], PageUp: [33, true], PageDown: [34, true],
};

type Codec = "h264" | "h264b" | "mjpeg";

/**
 * WebCodecs only exists on secure pages (https, localhost). On the iPhone the page is
 * http://IP-of-the-PC, so we decode with WebAssembly instead; JPEG images as a last resort.
 */
function pickCodec(): Codec {
  if (window.isSecureContext && "VideoDecoder" in window && "EncodedVideoChunk" in window) return "h264";
  if (typeof WebAssembly === "object" && "Worker" in window) return "h264b";
  return "mjpeg";
}

export function Remote({ onExit }: { onExit: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cursorEl = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [conn, setConn] = useState<Conn>("connecting");
  const [codec, setCodec] = useState<Codec>(pickCodec);
  const [mode, setMode] = useState<Mode>(() => pref("dualo.remote.mode", "trackpad"));
  const [quality, setQuality] = useState<Quality>(() => pref("dualo.remote.quality", "medium"));
  const [screens, setScreens] = useState<ScreenInfo | null>(null);
  const [video, setVideo] = useState({ w: 16, h: 9 });
  const [stageSize, setStageSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [zoom, setZoom] = useState({ z: 1, ox: 0, oy: 0 });
  const [bars, setBars] = useState(true);
  const [settings, setSettings] = useState(false);
  const [page, setPage] = useState<1 | 2>(1);
  const [mods, setMods] = useState<Record<ModId, Mod>>({ ctrl: 0, alt: 0, shift: 0, win: 0 });
  const [kbdOpen, setKbdOpen] = useState(false);
  const [kbOffset, setKbOffset] = useState(0);
  const [landscape, setLandscape] = useState(() => matchMedia("(orientation: landscape)").matches);
  const [fps, setFps] = useState(0);
  const [retry, setRetry] = useState(0);
  const kbd = useRef<HTMLInputElement>(null);
  const wantKbd = useRef(false);
  const sizeRef = useRef({ w: 0, h: 0 });

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const modsRef = useRef(mods);
  modsRef.current = mods;

  const send = useCallback((m: object) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);

  // ---------- layout: where the PC screen sits on the phone ----------
  useLayoutEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setStageSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const mq = matchMedia("(orientation: landscape)");
    const on = () => setLandscape(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // In the iPhone app: hide the tab bar and status bar while piloting.
  useEffect(() => {
    toApp({ type: "remote", active: true, immersive: landscape });
  }, [landscape]);
  useEffect(() => () => toApp({ type: "remote", active: false, immersive: false }), []);

  const base = (() => {
    const ar = video.w / video.h;
    const sw = stageSize.w;
    const sh = stageSize.h;
    const bw = sw / sh > ar ? sh * ar : sw;
    const bh = bw / ar;
    return { bx: (sw - bw) / 2, by: (sh - bh) / 2, bw, bh };
  })();
  const baseRef = useRef(base);
  baseRef.current = base;

  /** Keep the zoomed picture covering the visible area. */
  const clampView = (z: number, ox: number, oy: number) => {
    const b = baseRef.current;
    z = Math.min(6, Math.max(1, z));
    if (z === 1) return { z, ox: 0, oy: 0 };
    const w = b.bw * z;
    const h = b.bh * z;
    const sw = stageSize.w;
    const sh = stageSize.h;
    const fit = (o: number, size: number, start: number, view: number) => {
      // content edges in stage coords: start + o .. start + o + size
      if (size <= view) return (view - size) / 2 - start;
      return Math.min(-start, Math.max(view - size - start, o));
    };
    return { z, ox: fit(ox, w, b.bx, sw), oy: fit(oy, h, b.by, sh) };
  };

  /** Stage point → PC screen (0..1). */
  const toScreen = (x: number, y: number) => {
    const b = baseRef.current;
    const v = zoomRef.current;
    const r = stage.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (x - r.left - b.bx - v.ox) / (b.bw * v.z))),
      y: Math.min(1, Math.max(0, (y - r.top - b.by - v.oy) / (b.bh * v.z))),
    };
  };

  // ---------- cursor (drawn locally) ----------
  const cursor = useRef({ x: 0.5, y: 0.5, k: "arrow", localUntil: 0 });
  const drawCursor = useCallback(() => {
    const el = cursorEl.current;
    if (!el) return;
    const b = baseRef.current;
    const v = zoomRef.current;
    const c = cursor.current;
    el.style.transform = `translate(${b.bx + v.ox + c.x * b.bw * v.z}px, ${b.by + v.oy + c.y * b.bh * v.z}px)`;
    el.dataset.kind = c.k;
    el.style.display = c.k === "none" ? "none" : "block";
  }, []);
  useLayoutEffect(drawCursor, [zoom, base.bw, base.bh, base.bx, base.by, drawCursor]);

  // Coalesce moves: at most one "abs" per animation frame.
  const pendingMove = useRef(0);
  const flushMove = useCallback(() => {
    pendingMove.current = 0;
    send({ t: "abs", x: cursor.current.x, y: cursor.current.y });
  }, [send]);
  const queueMove = useCallback(() => {
    drawCursor();
    if (!pendingMove.current) pendingMove.current = requestAnimationFrame(flushMove);
  }, [drawCursor, flushMove]);

  /** When zoomed, follow the cursor so it never leaves the visible area. */
  const followCursor = () => {
    const v = zoomRef.current;
    if (v.z <= 1) return;
    const b = baseRef.current;
    const c = cursor.current;
    const cx = b.bx + v.ox + c.x * b.bw * v.z;
    const cy = b.by + v.oy + c.y * b.bh * v.z;
    const m = 48;
    let { ox, oy } = v;
    if (cx < m) ox += m - cx;
    if (cx > stageSize.w - m) ox -= cx - (stageSize.w - m);
    if (cy < m) oy += m - cy;
    if (cy > stageSize.h - m) oy -= cy - (stageSize.h - m);
    if (ox !== v.ox || oy !== v.oy) setZoom(clampView(v.z, ox, oy));
  };

  // ---------- video ----------
  useEffect(() => {
    let frames = 0;
    let closedByUs = false;
    let decoder: VideoDecoder | null = null;
    let worker: Worker | null = null;
    let yuv: YuvRenderer | null = null;
    let workerReady = false;
    let inFlight = 0;
    let waitKey = true;
    if (codec === "h264b") {
      try {
        yuv = new YuvRenderer(canvas.current!);
        worker = new Worker(new URL("./h264.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = (e) => {
          const m = e.data;
          if (m.type === "decoderReady") workerReady = true;
          else if (m.type === "pictureReady") {
            inFlight = Math.max(0, inFlight - 1);
            yuv!.draw(new Uint8Array(m.data), m.width, m.height);
            if (m.width !== sizeRef.current.w || m.height !== sizeRef.current.h) {
              sizeRef.current = { w: m.width, h: m.height };
              setVideo({ w: m.width, h: m.height });
            }
            frames++;
            setConn("live");
          }
        };
        worker.onerror = () => setCodec("mjpeg");
      } catch {
        setCodec("mjpeg");
        return;
      }
    }
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/remote`);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;
    setConn("connecting");

    const draw = (img: CanvasImageSource, w: number, h: number) => {
      const c = canvas.current;
      if (!c) return;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
        setVideo({ w, h });
      }
      c.getContext("2d")!.drawImage(img, 0, 0, w, h);
      frames++;
      setConn("live");
    };

    ws.onopen = () => ws.send(JSON.stringify({ t: "hello", codec, q: quality }));
    ws.onmessage = async (e) => {
      if (typeof e.data === "string") {
        const m = JSON.parse(e.data);
        if (m.t === "screens") setScreens(m);
        else if (m.t === "cursor") {
          // Our own prediction wins while the finger is moving.
          if (performance.now() > cursor.current.localUntil) {
            cursor.current.x = m.x;
            cursor.current.y = m.y;
          }
          cursor.current.k = m.k;
          drawCursor();
        } else if (m.t === "config" && codec === "h264") {
          try {
            decoder?.close();
          } catch {
            /* already closed */
          }
          decoder = new VideoDecoder({
            output: (frame) => {
              draw(frame, frame.displayWidth, frame.displayHeight);
              frame.close();
            },
            error: () => {
              // Unsupported on this device: fall back to JPEG images.
              setCodec("mjpeg");
            },
          });
          decoder.configure({ codec: m.codec, optimizeForLatency: true, hardwareAcceleration: "prefer-hardware" });
        }
        return;
      }
      const buf = new Uint8Array(e.data as ArrayBuffer);
      if (codec === "h264b") {
        if (!worker || !workerReady) return;
        const key = buf[0] === 1;
        // The phone can't keep up: skip to the next keyframe instead of lagging.
        if (inFlight > 3 && !key) waitKey = true;
        if (waitKey && !key) return;
        waitKey = false;
        inFlight++;
        worker.postMessage({ type: "decode", renderStateId: 1, data: buf.buffer, offset: 1, length: buf.length - 1 }, [buf.buffer]);
      } else if (codec === "h264") {
        if (!decoder || decoder.state !== "configured") return;
        // Too far behind (slow phone): drop deltas until the next keyframe.
        if (decoder.decodeQueueSize > 4 && buf[0] !== 1) return;
        decoder.decode(new EncodedVideoChunk({ type: buf[0] === 1 ? "key" : "delta", timestamp: performance.now() * 1000, data: buf.subarray(1) }));
      } else {
        try {
          const img = await createImageBitmap(new Blob([buf], { type: "image/jpeg" }));
          draw(img, img.width, img.height);
          img.close();
        } finally {
          ws.send('{"t":"ack"}');
        }
      }
    };
    ws.onclose = (e) => {
      if (closedByUs) return;
      setConn((c) => (c === "connecting" && e.code === 1006 ? "refused" : "closed"));
    };
    const t = setInterval(() => {
      setFps(frames);
      frames = 0;
    }, 1000);
    return () => {
      closedByUs = true;
      clearInterval(t);
      ws.close();
      try {
        decoder?.close();
      } catch {
        /* closed */
      }
      worker?.terminate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry, codec]);

  useEffect(() => {
    send({ t: "quality", q: quality });
    store("dualo.remote.quality", quality);
  }, [quality, send]);
  useEffect(() => store("dualo.remote.mode", mode), [mode]);

  // ---------- bars: always visible in portrait, on demand in landscape ----------
  const barTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showBars = useCallback(() => {
    setBars(true);
    clearTimeout(barTimer.current);
    if (matchMedia("(orientation: landscape)").matches) barTimer.current = setTimeout(() => setBars(false), 4000);
  }, []);
  useEffect(() => {
    if (landscape) showBars();
    else setBars(true);
  }, [landscape, showBars]);
  const barsVisible = !landscape || bars || settings || kbdOpen;

  // ---------- keyboard position (keys bar sits right above the iPhone keyboard) ----------
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setKbOffset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    vv.addEventListener("resize", on);
    vv.addEventListener("scroll", on);
    return () => {
      vv.removeEventListener("resize", on);
      vv.removeEventListener("scroll", on);
    };
  }, []);

  // ---------- keys ----------
  const pressCombo = useCallback(
    (vk: number, ext = false, extra: ModId[] = []) => {
      const m = modsRef.current;
      const active = MODS.filter((x) => m[x.id] > 0 || extra.includes(x.id));
      active.forEach((x) => send({ t: "key", vk: x.vk, mode: "down", ext: "ext" in x }));
      send({ t: "key", vk, mode: "tap", ext });
      active.slice().reverse().forEach((x) => send({ t: "key", vk: x.vk, mode: "up", ext: "ext" in x }));
      // One-shot modifiers are used up.
      if (MODS.some((x) => m[x.id] === 1)) {
        setMods((cur) => {
          const next = { ...cur };
          for (const x of MODS) if (next[x.id] === 1) next[x.id] = 0;
          return next;
        });
      }
      navigator.vibrate?.(6);
    },
    [send],
  );
  const anyMod = () => MODS.some((x) => modsRef.current[x.id] > 0);

  const typeText = useCallback(
    (text: string) => {
      if (!text) return;
      // With Ctrl/Alt/Win held, a letter is a shortcut, not text.
      if (anyMod() && text.length === 1 && /[a-z0-9]/i.test(text)) {
        pressCombo(text.toUpperCase().charCodeAt(0));
        return;
      }
      send({ t: "text", text });
    },
    [pressCombo, send],
  );

  // Native listeners: React's onBeforeInput doesn't expose iOS input types.
  useEffect(() => {
    const el = kbd.current!;
    const SENTINEL = "§";
    const reset = () => {
      el.value = SENTINEL;
      el.setSelectionRange(1, 1);
    };
    reset();
    let composing = false;
    const onInput = (e: Event) => {
      const ev = e as InputEvent;
      if (composing || ev.isComposing) return;
      const type = ev.inputType ?? "";
      if (type.startsWith("delete")) {
        pressCombo(type === "deleteContentForward" ? 46 : 8, type === "deleteContentForward");
      } else if (type === "insertLineBreak" || type === "insertParagraph") {
        pressCombo(13);
      } else {
        const v = el.value;
        const text = ev.data ?? (v.startsWith(SENTINEL) ? v.slice(1) : v);
        typeText(text);
      }
      reset();
    };
    const onCompEnd = (e: CompositionEvent) => {
      composing = false;
      typeText(e.data);
      reset();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const k = KEY_NAMES[e.key];
      if (!k || e.key === "Backspace") return; // Backspace comes through "input"
      e.preventDefault();
      pressCombo(k[0], k[1] ?? false);
    };
    const onFocus = () => setKbdOpen(true);
    const onBlur = () => setKbdOpen(false);
    el.addEventListener("input", onInput);
    el.addEventListener("compositionstart", () => (composing = true));
    el.addEventListener("compositionend", onCompEnd);
    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("focus", onFocus);
    el.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("input", onInput);
      el.removeEventListener("compositionend", onCompEnd);
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("focus", onFocus);
      el.removeEventListener("blur", onBlur);
    };
  }, [pressCombo, typeText]);

  const toggleKeyboard = () => {
    if (kbdOpen) {
      wantKbd.current = false;
      kbd.current?.blur();
    } else {
      wantKbd.current = true;
      kbd.current?.focus({ preventScroll: true });
    }
  };
  /** Taps on the screen would close the keyboard: bring it back. */
  const keepKeyboard = () => {
    if (wantKbd.current) kbd.current?.focus({ preventScroll: true });
  };

  const tapMod = (id: ModId) => {
    setMods((cur) => ({ ...cur, [id]: cur[id] === 0 ? 1 : cur[id] === 1 ? 2 : 0 }));
    navigator.vibrate?.(6);
  };

  // ---------- gestures ----------
  type Ptr = { x: number; y: number; sx: number; sy: number; t: number; lt: number };
  const pointers = useRef(new Map<number, Ptr>());
  const g = useRef({
    moved: false, multi: false, kind: "" as "" | "pinch" | "pan" | "scroll",
    lastTapEnd: 0, lastTapX: 0, lastTapY: 0, dragging: false, longPress: 0 as number | undefined, rightDone: false,
    d0: 0, m0: { x: 0, y: 0 }, z0: 1, o0: { x: 0, y: 0 }, lastMid: { x: 0, y: 0 }, wheel: 0, wheelRaf: 0, maxPointers: 0,
  });

  const flushWheel = () => {
    const s = g.current;
    s.wheelRaf = 0;
    if (Math.abs(s.wheel) >= 1) send({ t: "wheel", dy: Math.round(s.wheel) });
    s.wheel = 0;
  };
  const queueWheel = (dy: number) => {
    g.current.wheel += dy;
    if (!g.current.wheelRaf) g.current.wheelRaf = requestAnimationFrame(flushWheel);
  };

  const click = (b: "left" | "right") => {
    send({ t: "down", b });
    send({ t: "up", b });
  };

  const mid = () => {
    const ps = [...pointers.current.values()];
    return { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2, d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) };
  };

  const onDown = (e: React.PointerEvent) => {
    try {
      (e.target as Element).setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    const s = g.current;
    const now = performance.now();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: now, lt: now });
    s.maxPointers = Math.max(s.maxPointers, pointers.current.size);

    if (e.pointerType === "mouse") {
      cursor.current = { ...cursor.current, ...toScreen(e.clientX, e.clientY), localUntil: now + 400 };
      queueMove();
      send({ t: "down", b: e.button === 2 ? "right" : e.button === 1 ? "middle" : "left" });
      return;
    }
    if (pointers.current.size === 2) {
      // Second finger: pinch, pan or scroll — decided once it moves.
      s.multi = true;
      clearTimeout(s.longPress);
      if (s.dragging) {
        send({ t: "up", b: "left" });
        s.dragging = false;
      }
      const m = mid();
      s.d0 = m.d;
      s.m0 = { x: m.x, y: m.y };
      s.lastMid = { x: m.x, y: m.y };
      s.z0 = zoomRef.current.z;
      s.o0 = { x: zoomRef.current.ox, y: zoomRef.current.oy };
      s.kind = "";
      return;
    }
    if (pointers.current.size > 2) return;

    s.moved = false;
    s.multi = false;
    s.rightDone = false;
    s.maxPointers = 1;
    if (mode === "touch") {
      cursor.current = { ...cursor.current, ...toScreen(e.clientX, e.clientY), localUntil: now + 400 };
      queueMove();
    } else if (now - s.lastTapEnd < 320 && Math.hypot(e.clientX - s.lastTapX, e.clientY - s.lastTapY) < 60) {
      // Tap, then touch again and slide: drag (select text, move a window).
      s.dragging = true;
      send({ t: "down", b: "left" });
    }
    s.longPress = window.setTimeout(() => {
      if (!s.moved && !s.multi && !s.dragging) {
        s.rightDone = true;
        click("right");
        navigator.vibrate?.(15);
      }
    }, 520);
  };

  const onMove = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) {
      if (e.pointerType === "mouse") {
        cursor.current = { ...cursor.current, ...toScreen(e.clientX, e.clientY), localUntil: performance.now() + 400 };
        queueMove();
      }
      return;
    }
    const s = g.current;
    const now = performance.now();
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    const dt = Math.max(1, now - p.lt);
    p.x = e.clientX;
    p.y = e.clientY;
    p.lt = now;
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 7) {
      s.moved = true;
      clearTimeout(s.longPress);
    }

    if (pointers.current.size >= 2) {
      const m = mid();
      if (!s.kind) {
        if (Math.abs(m.d / s.d0 - 1) > 0.07) s.kind = "pinch";
        else if (Math.hypot(m.x - s.m0.x, m.y - s.m0.y) > 10) s.kind = zoomRef.current.z > 1.02 ? "pan" : "scroll";
        else return;
      }
      const r = stage.current!.getBoundingClientRect();
      if (s.kind === "pinch") {
        const b = baseRef.current;
        const z = Math.min(6, Math.max(1, (s.z0 * m.d) / s.d0));
        // Keep the point that was under the fingers under the fingers.
        const px = (s.m0.x - r.left - b.bx - s.o0.x) / s.z0;
        const py = (s.m0.y - r.top - b.by - s.o0.y) / s.z0;
        setZoom(clampView(z, m.x - r.left - b.bx - px * z, m.y - r.top - b.by - py * z));
      } else if (s.kind === "pan") {
        setZoom(clampView(s.z0, s.o0.x + (m.x - s.m0.x), s.o0.y + (m.y - s.m0.y)));
      } else {
        queueWheel((m.y - s.lastMid.y) * 4);
      }
      s.lastMid = { x: m.x, y: m.y };
      return;
    }

    if (e.pointerType === "mouse" || mode === "touch") {
      if (!s.moved && e.pointerType !== "mouse") return;
      cursor.current = { ...cursor.current, ...toScreen(e.clientX, e.clientY), localUntil: now + 400 };
      queueMove();
      if (mode === "touch" && !s.dragging && !s.rightDone && e.pointerType !== "mouse") {
        s.dragging = true;
        send({ t: "down", b: "left" });
      }
      return;
    }

    // Trackpad: slow = precise, fast = covers the screen (pointer acceleration).
    const speed = Math.hypot(dx, dy) / dt; // px per ms
    const gain = Math.min(5, 0.85 + 2.1 * Math.pow(speed, 1.25));
    const b = baseRef.current;
    const z = zoomRef.current.z;
    const c = cursor.current;
    c.x = Math.min(0.9999, Math.max(0, c.x + (dx * gain) / (b.bw * z)));
    c.y = Math.min(0.9999, Math.max(0, c.y + (dy * gain) / (b.bh * z)));
    c.localUntil = now + 400;
    queueMove();
    followCursor();
  };

  const onUp = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    const s = g.current;
    clearTimeout(s.longPress);
    if (e.pointerType === "mouse") {
      send({ t: "up", b: e.button === 2 ? "right" : e.button === 1 ? "middle" : "left" });
      return;
    }
    if (pointers.current.size > 0) return; // wait for the last finger
    const quick = p && performance.now() - p.t < 300;
    if (s.multi) {
      if (!s.kind && quick && s.maxPointers === 2) {
        click("right");
        navigator.vibrate?.(10);
      }
    } else if (s.dragging) {
      send({ t: "up", b: "left" });
    } else if (!s.moved && !s.rightDone && quick) {
      click("left");
      s.lastTapEnd = performance.now();
      s.lastTapX = e.clientX;
      s.lastTapY = e.clientY;
    }
    s.dragging = false;
    s.multi = false;
    s.kind = "";
    keepKeyboard();
  };

  // Scroll strip on the right edge.
  const strip = useRef<{ y: number } | null>(null);

  const exit = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    toApp({ type: "remote", active: false, immersive: false });
    onExit();
  };

  const screenCount = screens?.list.length ?? 1;
  const zoomed = zoom.z > 1.02;
  const keys = page === 1 ? PAGE1 : PAGE2;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* toolbar */}
      <div
        className={`pt-safe z-20 shrink-0 transition-all duration-300 ${landscape ? "absolute inset-x-0 top-0" : ""} ${barsVisible ? "translate-y-0 opacity-100" : "-translate-y-6 pointer-events-none opacity-0"}`}
      >
        <div className="mx-2 mt-1 mb-1 flex items-center gap-1 rounded-2xl bg-neutral-900/90 p-1 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl">
          <ToolButton label="Quitter le pilotage" onClick={exit}>
            <ChevronLeft className="size-5" />
          </ToolButton>
          <div className="mx-0.5 h-6 w-px bg-white/15" />
          <ToolButton label={mode === "trackpad" ? "Mode pavé tactile" : "Mode toucher direct"} active onClick={() => setMode(mode === "trackpad" ? "touch" : "trackpad")} wide>
            {mode === "trackpad" ? <MousePointer2 className="size-4.5" /> : <Hand className="size-4.5" />}
            <span className="text-xs">{mode === "trackpad" ? "Pavé" : "Toucher"}</span>
          </ToolButton>
          <ToolButton label={kbdOpen ? "Fermer le clavier" : "Clavier"} active={kbdOpen} onClick={toggleKeyboard}>
            {kbdOpen ? <KeyboardOff className="size-4.5" /> : <Keyboard className="size-4.5" />}
          </ToolButton>
          {zoomed && (
            <ToolButton label="Revenir à 100 %" onClick={() => setZoom({ z: 1, ox: 0, oy: 0 })} wide>
              <ZoomOut className="size-4.5" />
              <span className="text-xs tabular-nums">×{zoom.z.toFixed(1)}</span>
            </ToolButton>
          )}
          {screenCount > 1 && screens && (
            <ToolButton label="Changer d'écran" onClick={() => send({ t: "screen", screen: (screens.current + 1) % screenCount })} wide>
              <Monitor className="size-4.5" />
              <span className="text-xs">{screens.current + 1}/{screenCount}</span>
            </ToolButton>
          )}
          <div className="flex-1" />
          <span className="px-1 text-[11px] tabular-nums text-white/45">{fps} i/s</span>
          <ToolButton label="Réglages du pilotage" active={settings} onClick={() => setSettings((v) => !v)}>
            <Settings2 className="size-4.5" />
          </ToolButton>
        </div>
      </div>

      {/* screen of the PC */}
      <div ref={stage} className="relative min-h-0 flex-1 overflow-hidden select-none" style={{ touchAction: "none", WebkitUserSelect: "none" }}>
        <canvas
          key={codec /* a canvas keeps its first context type (2D or WebGL) */}
          ref={canvas}
          className="absolute top-0 left-0 origin-top-left"
          style={{ left: base.bx + zoom.ox, top: base.by + zoom.oy, width: base.bw * zoom.z, height: base.bh * zoom.z }}
        />
        <div ref={cursorEl} className="dualo-cursor pointer-events-none absolute top-0 left-0" aria-hidden="true">
          <CursorGlyph />
        </div>

        {/* gesture surface */}
        <div
          className="absolute inset-0"
          onPointerDown={(e) => {
            onDown(e);
            if (landscape) showBars();
          }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onWheel={(e) => {
            send({ t: "wheel", dy: Math.round(-e.deltaY) });
            if (e.deltaX) send({ t: "hwheel", dx: Math.round(e.deltaX) });
          }}
          onContextMenu={(e) => e.preventDefault()}
          style={{ touchAction: "none" }}
        />

        {/* scroll strip */}
        <div
          className="absolute top-1/2 right-0 flex h-40 w-9 -translate-y-1/2 items-center justify-center"
          style={{ touchAction: "none" }}
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture(e.pointerId);
            strip.current = { y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!strip.current) return;
            queueWheel(-(e.clientY - strip.current.y) * 5);
            strip.current.y = e.clientY;
          }}
          onPointerUp={() => (strip.current = null)}
          onPointerCancel={() => (strip.current = null)}
          aria-label="Faire défiler"
        >
          <span className="h-24 w-1.5 rounded-full bg-white/25 ring-1 ring-black/30" />
        </div>

        {landscape && !barsVisible && conn === "live" && (
          <button onClick={showBars} className="absolute top-0 left-1/2 -translate-x-1/2 rounded-b-xl bg-white/10 px-4 py-1 text-white/70 backdrop-blur" aria-label="Afficher les outils">
            <ChevronDown className="size-4" />
          </button>
        )}

        {conn !== "live" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/85 px-8 text-center">
            {conn === "connecting" ? (
              <>
                <Spinner className="size-7 text-white/70" />
                <p className="text-sm text-white/70">Connexion à l'écran du PC…</p>
              </>
            ) : (
              <>
                <MonitorSmartphone className="size-10 text-white/60" />
                <p className="max-w-sm text-sm text-white/80">
                  {conn === "refused"
                    ? "Le PC refuse le pilotage. Active « Piloter ce PC depuis l'iPhone » dans les réglages de Dualo sur le PC."
                    : "La connexion avec l'écran du PC s'est interrompue."}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setRetry((r) => r + 1)} className="h-10 rounded-xl bg-brand px-4 text-sm font-medium">Réessayer</button>
                  <button onClick={exit} className="h-10 rounded-xl bg-white/10 px-4 text-sm font-medium">Fermer</button>
                </div>
              </>
            )}
          </div>
        )}

        {settings && (
          <div className="absolute top-2 right-2 z-30 w-72 rounded-2xl bg-neutral-900/95 p-3 text-sm shadow-2xl ring-1 ring-white/10 backdrop-blur-xl animate-rise">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold">Pilotage</p>
              <button onClick={() => setSettings(false)} aria-label="Fermer" className="text-white/60">
                <X className="size-4" />
              </button>
            </div>
            <p className="mb-1 text-xs text-white/50">Qualité de l'image</p>
            {(
              [
                ["low", "Économe", "Wi-Fi faible"],
                ["medium", "Équilibrée", "Recommandé"],
                ["high", "Nette", "Très bon Wi-Fi"],
              ] as const
            ).map(([q, name, hint]) => (
              <button
                key={q}
                onClick={() => setQuality(q)}
                className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2 text-left ${quality === q ? "bg-brand/30 ring-1 ring-brand" : "hover:bg-white/5"}`}
              >
                <span>{name}</span>
                <span className="text-xs text-white/50">{hint}</span>
              </button>
            ))}
            <p className="mt-3 text-xs leading-relaxed text-white/55">
              {mode === "trackpad"
                ? "Un doigt : bouger la souris (lent = précis, rapide = loin). Toucher : clic. Toucher puis glisser : sélectionner ou déplacer. Appui long ou toucher à deux doigts : clic droit. Pincer : zoomer. Deux doigts : défiler, ou se déplacer quand c'est zoomé."
                : "Toucher : clic à cet endroit. Glisser : faire glisser. Appui long : clic droit. Pincer : zoomer. Deux doigts : défiler."}
            </p>
            <p className="mt-2 text-[11px] text-white/35">Vidéo : {codec === "h264" ? "H.264 matériel" : codec === "h264b" ? "H.264 (décodeur intégré)" : "images JPEG (compatibilité)"}</p>
          </div>
        )}
      </div>

      {/* keys bar: fixed, above the iPhone keyboard when it is open */}
      <div
        className={`z-20 shrink-0 transition-opacity ${landscape ? "absolute inset-x-0" : ""} ${barsVisible ? "opacity-100" : "pointer-events-none opacity-0"} ${kbdOpen ? "" : "pb-safe"}`}
        style={landscape || kbdOpen ? { position: "absolute", left: 0, right: 0, bottom: kbOffset } : undefined}
      >
        <div className="mx-2 mb-1.5 mt-1 flex items-center gap-1.5 rounded-2xl bg-neutral-900/92 p-1.5 ring-1 ring-white/10 backdrop-blur-xl">
          <div className="flex shrink-0 gap-1">
            {MODS.map((m) => (
              <button
                key={m.id}
                onClick={() => tapMod(m.id)}
                aria-pressed={mods[m.id] > 0}
                aria-label={`${m.label}${mods[m.id] === 2 ? " verrouillé" : ""}`}
                className={`relative h-10 min-w-10 rounded-xl px-2 text-sm font-semibold transition-colors ${
                  mods[m.id] === 2 ? "bg-aqua text-ink" : mods[m.id] === 1 ? "bg-brand text-white" : "bg-white/10 text-white/85"
                }`}
              >
                {m.label}
                {mods[m.id] === 2 && <span className="absolute inset-x-2 bottom-1 h-0.5 rounded bg-ink/60" />}
              </button>
            ))}
          </div>
          <div className="h-7 w-px shrink-0 bg-white/15" />
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto scrollbar-thin" style={{ touchAction: "pan-x" }}>
            {keys.map((k) => (
              <button
                key={k.label}
                onClick={() => pressCombo(k.vk, k.ext, k.with)}
                className={`h-10 shrink-0 rounded-xl bg-white/10 text-sm font-medium active:bg-brand ${k.wide ? "px-4" : "min-w-10 px-2.5"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setPage(page === 1 ? 2 : 1)}
            className="h-10 shrink-0 rounded-xl bg-white/15 px-2.5 text-xs font-semibold"
            aria-label={page === 1 ? "Touches F1 à F12 et raccourcis" : "Touches de base"}
          >
            {page === 1 ? "F1…" : "abc"}
          </button>
        </div>
      </div>

      {/* invisible field that brings up the iPhone keyboard (must stay inside the viewport, 16px font) */}
      <input
        ref={kbd}
        aria-label="Taper sur le PC"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="send"
        className="fixed bottom-0 left-0 h-px w-px border-0 bg-transparent p-0 text-transparent caret-transparent opacity-[0.01] outline-none"
        style={{ fontSize: 16, WebkitUserSelect: "text", userSelect: "text" }}
      />
    </div>
  );
}

function CursorGlyph() {
  return (
    <>
      <svg className="cursor-arrow -translate-x-[2px] -translate-y-[1px] drop-shadow" width="20" height="22" viewBox="0 0 20 22" aria-hidden="true">
        <path d="M2 1.5 L2 17.5 L6.3 13.6 L9.1 20 L12 18.8 L9.3 12.6 L15 12.4 Z" fill="#fff" stroke="#000" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      <svg className="cursor-ibeam -translate-x-1/2 -translate-y-1/2 drop-shadow" width="12" height="22" viewBox="0 0 12 22" aria-hidden="true">
        <path d="M2 2 H10 M6 2 V20 M2 20 H10" stroke="#000" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M2 2 H10 M6 2 V20 M2 20 H10" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <svg className="cursor-hand -translate-x-[6px] -translate-y-[1px] drop-shadow" width="20" height="22" viewBox="0 0 20 22" aria-hidden="true">
        <path d="M7 2.5 a1.6 1.6 0 0 1 3.2 0 V9 l1-.2 a1.5 1.5 0 0 1 1.7 1 l1.4-.1 a1.5 1.5 0 0 1 1.7 1.1 l.9 0 a1.5 1.5 0 0 1 1.6 1.5 V15 c0 3-2.2 5.5-5.2 5.5 H10 c-1.9 0-3-.8-4.1-2.4 L2.6 13 a1.6 1.6 0 0 1 2.5-2 L7 13 Z" fill="#fff" stroke="#000" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    </>
  );
}

function ToolButton({
  label, onClick, children, active = false, wide = false,
}: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; wide?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl ${wide ? "px-3" : "w-10"} ${active ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10"}`}
    >
      {children}
    </button>
  );
}
