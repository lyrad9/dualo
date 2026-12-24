/**
 * The phone's screen, received once for the whole page and shown wherever it is asked for.
 * An iPhone sends one complete picture when it starts, then only the changes: opening a new
 * connection at each page would mean waiting, or a damaged picture.
 */
export type PhoneDevice = { name: string; model: string };
export type Viewer = {
  picture: (frame: VideoFrame) => void;
  ended: () => void;
  device: (d: PhoneDevice) => void;
};

const viewers = new Set<Viewer>();
let ws: WebSocket | null = null;
let decoder: VideoDecoder | null = null;
let last: VideoFrame | null = null;
let needKey = true;
let wait = 1000;
let retry: ReturnType<typeof setTimeout> | undefined;
let linger: ReturnType<typeof setTimeout> | undefined;

function dropDecoder(): void {
  const d = decoder;
  decoder = null;
  needKey = true;
  try {
    d?.close();
  } catch {
    /* closed by its error */
  }
}

function forget(): void {
  dropDecoder();
  last?.close();
  last = null;
}

/** The picture broke or the connection fell: start again, the PC kept what is needed. */
function restart(): void {
  dropDecoder();
  const old = ws;
  ws = null;
  old?.close();
  clearTimeout(retry);
  if (viewers.size || linger) retry = setTimeout(open, wait);
  wait = Math.min(8000, wait * 2);
}

function configure(codec: string): void {
  dropDecoder();
  const mine = new VideoDecoder({
    output: (f) => {
      // Opened on the way: what happened before goes by quickly, without being shown.
      if (mine !== decoder || mine.decodeQueueSize > 8) return f.close();
      wait = 1000;
      last?.close();
      last = f;
      for (const v of viewers) v.picture(f);
    },
    error: () => mine === decoder && restart(),
  });
  mine.configure({ codec, optimizeForLatency: true });
  decoder = mine;
}

function open(): void {
  if (ws) return;
  const mine = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/airplay`);
  mine.binaryType = "arraybuffer";
  ws = mine;
  mine.onmessage = (e) => {
    if (mine !== ws) return;
    try {
      if (typeof e.data === "string") {
        const m = JSON.parse(e.data);
        if (m.t === "config") {
          if (m.device) for (const v of viewers) v.device(m.device);
          configure(m.codec);
        } else if (m.t === "end") {
          forget();
          for (const v of viewers) v.ended();
        }
        return;
      }
      const buf = new Uint8Array(e.data as ArrayBuffer);
      const key = buf[0] === 1;
      if (!decoder || (needKey && !key)) return;
      needKey = false;
      decoder.decode(new EncodedVideoChunk({ type: key ? "key" : "delta", timestamp: performance.now() * 1000, data: buf.subarray(1) }));
    } catch {
      restart();
    }
  };
  mine.onclose = () => mine === ws && restart();
}

export function watchPhone(v: Viewer): () => void {
  clearTimeout(linger);
  linger = undefined;
  viewers.add(v);
  if (last) v.picture(last);
  if (!ws) {
    clearTimeout(retry);
    open();
  }
  return () => {
    viewers.delete(v);
    if (viewers.size) return;
    // From one page to another, or back in a moment: keep receiving.
    linger = setTimeout(() => {
      linger = undefined;
      clearTimeout(retry);
      const old = ws;
      ws = null;
      old?.close();
      forget();
    }, 120_000);
  };
}
