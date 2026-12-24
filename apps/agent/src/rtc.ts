import { spawn, type ChildProcess } from "node:child_process";
import type { RTCPeerConnection, RtpPacket } from "werift";
import { lanAddresses } from "./auth.ts";
import { FFMPEG } from "./platform.ts";

/**
 * The phone's camera, straight over the Wi-Fi (WebRTC). The browser on the phone compresses the
 * video, follows what the network can carry, and sends it to this PC without going through the
 * Internet. ffmpeg turns it into the JPEG pictures that the "Dualo" webcam and the page read.
 * One question and one answer are enough to connect: see POST /api/camera/offer.
 */

const START = Buffer.from([0, 0, 0, 1]);
/** An empty "next picture starts here" mark: ffmpeg then gives the picture out without waiting for the next one. */
const END = Buffer.from([0, 0, 0, 1, 9, 0xf0]);

type Picture = { data: Buffer; key: boolean };

/**
 * RTP packets (RFC 6184) put back in order and glued into H.264 pictures. A missing packet is
 * asked again by the library; if it is still missing after WAIT_MS, everything up to the next
 * complete picture is dropped (it would be drawn with smears) and `onLost` asks for one.
 */
export class PictureBuilder {
  #next = -1;
  #firstAt = 0;
  #held = new Map<number, RtpPacket>();
  #gapAt = 0;
  #parts: Buffer[] = [];
  #piece: Buffer[] | null = null;
  #time = -1;
  #key = false;
  #waitKey = true;
  #onPicture: (p: Picture) => void;
  #onLost: () => void;
  static WAIT_MS = 120;

  constructor(onPicture: (p: Picture) => void, onLost: () => void) {
    this.#onPicture = onPicture;
    this.#onLost = onLost;
  }

  push(p: RtpPacket, now = Date.now()): void {
    const seq = p.header.sequenceNumber;
    if (this.#next === -1) {
      // The very first packets may come out of order too: look at a few before choosing where to start.
      this.#firstAt ||= now;
      this.#held.set(seq, p);
      if (now - this.#firstAt < 40 && this.#held.size < 30) return;
      const back = Math.max(...[...this.#held.keys()].map((s) => (seq - s) & 0xffff).filter((d) => d < 0x8000));
      this.#next = (seq - back) & 0xffff;
    }
    const ahead = (seq - this.#next) & 0xffff;
    if (ahead > 0x8000) return; // too late, or twice
    this.#held.set(seq, p);
    for (;;) {
      const packet = this.#held.get(this.#next);
      if (packet) {
        this.#held.delete(this.#next);
        this.#next = (this.#next + 1) & 0xffff;
        this.#gapAt = 0;
        this.#take(packet);
        continue;
      }
      if (!this.#held.size) return;
      this.#gapAt ||= now;
      if (now - this.#gapAt < PictureBuilder.WAIT_MS && this.#held.size < 400) return;
      // Give up on what is missing, and go on from the oldest packet that is here.
      let nearest = 0x10000;
      for (const s of this.#held.keys()) nearest = Math.min(nearest, (s - this.#next) & 0xffff);
      this.#next = (this.#next + nearest) & 0xffff;
      this.#gapAt = 0;
      this.#parts = [];
      this.#piece = null;
      this.#waitKey = true;
      this.#onLost();
    }
  }

  #take(p: RtpPacket): void {
    const b = p.payload;
    if (!b.length) return; // padding
    if (this.#time !== p.header.timestamp) {
      this.#finish();
      this.#time = p.header.timestamp;
    }
    const type = b[0] & 31;
    if (type === 24) {
      for (let i = 1; i + 2 <= b.length; ) {
        const n = b.readUInt16BE(i);
        this.#unit(b.subarray(i + 2, i + 2 + n));
        i += 2 + n;
      }
    } else if (type === 28 && b.length > 2) {
      if (b[1] & 0x80) this.#piece = [Buffer.from([(b[0] & 0xe0) | (b[1] & 31)])];
      this.#piece?.push(b.subarray(2));
      if (b[1] & 0x40 && this.#piece) {
        this.#unit(Buffer.concat(this.#piece));
        this.#piece = null;
      }
    } else if (type > 0 && type < 24) this.#unit(b);
    if (p.header.marker) this.#finish();
  }

  #unit(u: Buffer): void {
    if (!u.length) return;
    if ((u[0] & 31) === 5) this.#key = true;
    this.#parts.push(START, u);
  }

  #finish(): void {
    const parts = this.#parts;
    const key = this.#key;
    this.#parts = [];
    this.#key = false;
    if (!parts.length) return;
    // Without its settings (SPS), a complete picture cannot be drawn by a decoder that starts.
    if (this.#waitKey && !(key && parts.some((x) => x !== START && (x[0] & 31) === 7))) {
      // Settings (SPS, PPS) sent just before the complete picture belong to it.
      if (parts.every((x) => x === START || [6, 7, 8, 9].includes(x[0] & 31))) this.#parts = parts;
      else this.#onLost();
      return;
    }
    this.#waitKey = false;
    this.#onPicture({ data: Buffer.concat(parts), key });
  }

  /** The decoder fell behind: skip to the next complete picture. */
  skip(): void {
    this.#waitKey = true;
  }
}

/** H.264 in, JPEG out: always 1280×720 (black bars when the phone is upright), as the webcam shows it. */
export class Decoder {
  #p: ChildProcess;
  #buf: Buffer = Buffer.alloc(0);
  /** Pictures given and not drawn yet, and when the last one came out. */
  #waiting = 0;
  #outAt = 0;
  closed = false;

  constructor(onJpeg: (jpeg: Buffer) => void, onExit: () => void) {
    this.#p = spawn(
      FFMPEG,
      [
        "-hide_banner", "-loglevel", "error", "-threads", "1", "-flags", "low_delay", "-probesize", "4096", "-analyzeduration", "0",
        "-f", "h264", "-i", "pipe:0",
        "-vf", "scale=1280:720:force_original_aspect_ratio=decrease:flags=bilinear:out_range=pc,pad=1280:720:-1:-1,format=yuvj420p",
        "-fps_mode", "passthrough", "-c:v", "mjpeg", "-q:v", "4", "-threads", "2", "-flush_packets", "1", "-f", "image2pipe", "pipe:1",
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
    );
    this.#p.stdin!.on("error", () => {});
    this.#p.stderr!.on("data", () => {}); // a damaged picture now and then is normal
    this.#p.stdout!.on("data", (d: Buffer) => {
      this.#buf = this.#buf.length ? Buffer.concat([this.#buf, d]) : d;
      for (let end; (end = this.#buf.indexOf("\xff\xd9", 0, "latin1")) !== -1; ) {
        this.#waiting = Math.max(0, this.#waiting - 1);
        this.#outAt = Date.now();
        onJpeg(Buffer.from(this.#buf.subarray(0, end + 2)));
        this.#buf = this.#buf.subarray(end + 2);
      }
    });
    const gone = () => {
      if (this.closed) return;
      this.closed = true;
      onExit();
    };
    this.#p.on("error", gone);
    this.#p.on("exit", gone);
  }
  /**
   * More than a quarter of a second waits to be drawn (ffmpeg starting, busy PC): whoever feeds it must
   * skip to a new complete picture, or the delay would stay until the end.
   */
  get behind(): boolean {
    // Silent although it had started: what was counted never comes out (damaged pictures).
    if (this.#outAt && Date.now() - this.#outAt > 1000) this.#waiting = 0;
    return this.#waiting > 8;
  }
  write(data: Buffer): void {
    if (this.closed) return;
    if (!this.#waiting && this.#outAt) this.#outAt = Date.now();
    this.#waiting++;
    this.#p.stdin!.write(Buffer.concat([data, END]));
  }
  close(): void {
    this.closed = true;
    this.#p.kill();
  }
}

/** Whether a picture is complete by itself: it carries its settings (SPS) or a full image (IDR). */
export function isKeyPicture(data: Buffer): boolean {
  for (let i = data.indexOf("\0\0\x01", 0, "latin1"), n = 0; i !== -1 && n < 6; i = data.indexOf("\0\0\x01", i + 3, "latin1"), n++) {
    const type = data[i + 3] & 31;
    if (type === 7 || type === 5) return true;
    if (type === 1) return false;
  }
  return false;
}

export type CameraLink = { close: () => void };

/** Answers a phone's offer. `onEnd` is called once, when the link is over for good. */
export async function answerCamera(sdp: string, onJpeg: (jpeg: Buffer) => void, onEnd: () => void, away = false): Promise<{ sdp: string; link: CameraLink }> {
  // Loaded only when a phone films: it would weigh on the memory otherwise.
  const { RTCPeerConnection: Peer, useH264, useNACK, usePLI, useTWCC, useREMB, useTransportWideCC, useAbsSendTime } = await import("werift");
  const own = lanAddresses();
  const pc: RTCPeerConnection = new Peer({
    // On the same Wi-Fi no outside server is asked, so it also works without Internet. From outside
    // home, both sides ask Cloudflare (which already carries the tunnel) how the Internet sees them.
    iceServers: away ? [{ urls: "stun:stun.cloudflare.com:3478" }] : [],
    iceUseDefaultStunServer: false,
    iceUseIpv6: false,
    ...(own.length ? { iceInterfaceAddresses: { udp4: own[0] } } : {}),
    codecs: { audio: [], video: [useH264({ rtcpFeedback: [useNACK(), usePLI(), useTWCC(), useREMB()] })] },
    headerExtensions: { audio: [], video: [useTransportWideCC(), useAbsSendTime()] },
  });

  let ended = false;
  let decoder: Decoder | null = null;
  let quiet: NodeJS.Timeout | null = null;
  let drawn = false;
  const timers: NodeJS.Timeout[] = [];
  const end = () => {
    if (ended) return;
    ended = true;
    for (const t of timers) clearInterval(t);
    if (quiet) clearTimeout(quiet);
    decoder?.close();
    void pc.close().catch(() => {});
    onEnd();
  };

  const open = (onExit: () => void) =>
    new Decoder((jpeg) => {
      drawn = true;
      onJpeg(jpeg);
    }, onExit);
  // ffmpeg can take seconds to start on a busy PC: do it while the link is being made.
  decoder = open(() => {});

  pc.onTrack.subscribe((track) => {
    let asked = 0;
    let last = Date.now();
    const receiver = pc.getTransceivers().find((t) => t.receiver.tracks.includes(track))?.receiver;
    const askPicture = () => {
      if (!track.ssrc || Date.now() - asked < 500) return;
      asked = Date.now();
      void receiver?.sendRtcpPLI(track.ssrc).catch(() => {});
    };
    const builder = new PictureBuilder((p) => {
      last = Date.now();
      if (!decoder || decoder.closed) {
        if (!p.key) return askPicture();
        decoder = open(askPicture);
      }
      if (decoder.behind) {
        builder.skip();
        return askPicture();
      }
      decoder.write(p.data);
    }, askPicture);
    track.onReceiveRtp.subscribe((packet) => builder.push(packet));
    // Pictures stopped although the phone still sends: ask for a complete one.
    timers.push(setInterval(() => Date.now() - last > 1000 && askPicture(), 500));
  });

  pc.connectionStateChange.subscribe((s) => {
    if (s === "failed" || s === "closed") return end();
    if (s === "disconnected") quiet ??= setTimeout(end, 8000); // a Wi-Fi hiccup may come back
    // Linked from afar but nothing to show: give up, the phone then goes through the tunnel (cam.html).
    if (s === "connected" && away) timers.push(setTimeout(() => !drawn && end(), 8000));
    if (s === "connected" && quiet) {
      clearTimeout(quiet);
      quiet = null;
    }
  });

  try {
    await pc.setRemoteDescription({ type: "offer", sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    for (let i = 0; i < 20 && pc.iceGatheringState !== "complete"; i++) await new Promise((r) => setTimeout(r, 100));
    timers.push(setTimeout(() => pc.connectionState !== "connected" && end(), 15_000) as unknown as NodeJS.Timeout);
    return { sdp: pc.localDescription!.sdp, link: { close: end } };
  } catch (e) {
    end();
    throw e;
  }
}
