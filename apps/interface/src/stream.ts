import { YuvRenderer } from "./yuv";

/**
 * Receives the PC's screen from /ws/remote and draws it on a canvas.
 * H.264 decoded by WebCodecs (secure pages), by the in-page WebAssembly decoder
 * (http://IP-of-the-PC on phones and TVs), or JPEG images as a last resort.
 */

export type Codec = "h264" | "h264b" | "mjpeg";
export type Quality = "low" | "medium" | "high";
export type ScreenInfo = { list: { i: number; w: number; h: number; primary: boolean; virtual?: boolean; name: string }[]; current: number; w: number; h: number };

export function pickCodec(): Codec {
  if (window.isSecureContext && "VideoDecoder" in window && "EncodedVideoChunk" in window) return "h264";
  if (typeof WebAssembly === "object" && "Worker" in window) return "h264b";
  return "mjpeg";
}

type Handlers = {
  onLive: () => void;
  onSize: (w: number, h: number) => void;
  onScreens: (s: ScreenInfo) => void;
  onCursor?: (x: number, y: number, kind: string) => void;
  onClose: (refused: boolean) => void;
  onCodecFailed: () => void;
  onFrame?: () => void;
  /** Any other message from the agent (e.g. "extend" answers). */
  onMessage?: (m: { t: string; [k: string]: unknown }) => void;
};

export function openStream(
  canvas: HTMLCanvasElement,
  opts: { codec: Codec; quality: Quality; role: "pilot" | "display"; screen?: number },
  h: Handlers,
): { send: (m: object) => void; close: () => void } {
  let closedByUs = false;
  let opened = false;
  let decoder: VideoDecoder | null = null;
  let worker: Worker | null = null;
  let yuv: YuvRenderer | null = null;
  let workerReady = false;
  let inFlight = 0;
  let waitKey = true;
  let size = { w: 0, h: 0 };

  const sized = (w: number, hh: number) => {
    if (w !== size.w || hh !== size.h) {
      size = { w, h: hh };
      h.onSize(w, hh);
    }
  };
  const draw2d = (img: CanvasImageSource, w: number, hh: number) => {
    if (canvas.width !== w || canvas.height !== hh) {
      canvas.width = w;
      canvas.height = hh;
    }
    canvas.getContext("2d")!.drawImage(img, 0, 0, w, hh);
    sized(w, hh);
    h.onFrame?.();
    h.onLive();
  };

  if (opts.codec === "h264b") {
    try {
      yuv = new YuvRenderer(canvas);
      worker = new Worker(new URL("./h264.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === "decoderReady") workerReady = true;
        else if (m.type === "pictureReady") {
          inFlight = Math.max(0, inFlight - 1);
          yuv!.draw(new Uint8Array(m.data), m.width, m.height);
          sized(m.width, m.height);
          h.onFrame?.();
          h.onLive();
        }
      };
      worker.onerror = () => h.onCodecFailed();
    } catch {
      h.onCodecFailed();
    }
  }

  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/remote?role=${opts.role}`);
  ws.binaryType = "arraybuffer";
  ws.onopen = () => {
    opened = true;
    ws.send(JSON.stringify({ t: "hello", codec: opts.codec, q: opts.quality }));
    if (opts.screen !== undefined) ws.send(JSON.stringify({ t: "screen", screen: opts.screen }));
  };
  ws.onmessage = async (e) => {
    if (typeof e.data === "string") {
      const m = JSON.parse(e.data);
      if (m.t === "screens") h.onScreens(m);
      else if (m.t === "cursor") h.onCursor?.(m.x, m.y, m.k);
      else if (m.t !== "config") h.onMessage?.(m);
      else if (m.t === "config" && opts.codec === "h264") {
        try {
          decoder?.close();
        } catch {
          /* closed */
        }
        decoder = new VideoDecoder({
          output: (frame) => {
            draw2d(frame, frame.displayWidth, frame.displayHeight);
            frame.close();
          },
          error: () => h.onCodecFailed(),
        });
        decoder.configure({ codec: m.codec, optimizeForLatency: true, hardwareAcceleration: "prefer-hardware" });
      }
      return;
    }
    const buf = new Uint8Array(e.data as ArrayBuffer);
    const key = buf[0] === 1;
    if (opts.codec === "h264b") {
      if (!worker || !workerReady) return;
      if (inFlight > 3 && !key) waitKey = true;
      if (waitKey && !key) return;
      waitKey = false;
      inFlight++;
      worker.postMessage({ type: "decode", renderStateId: 1, data: buf.buffer, offset: 1, length: buf.length - 1 }, [buf.buffer]);
    } else if (opts.codec === "h264") {
      if (!decoder || decoder.state !== "configured") return;
      if (decoder.decodeQueueSize > 4 && !key) return;
      decoder.decode(new EncodedVideoChunk({ type: key ? "key" : "delta", timestamp: performance.now() * 1000, data: buf.subarray(1) }));
    } else {
      try {
        const img = await createImageBitmap(new Blob([buf], { type: "image/jpeg" }));
        draw2d(img, img.width, img.height);
        img.close();
      } finally {
        ws.send('{"t":"ack"}');
      }
    }
  };
  ws.onclose = (e) => {
    if (!closedByUs) h.onClose(!opened && e.code === 1006);
  };

  return {
    send: (m) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m)),
    close: () => {
      closedByUs = true;
      ws.close();
      try {
        decoder?.close();
      } catch {
        /* closed */
      }
      worker?.terminate();
    },
  };
}
