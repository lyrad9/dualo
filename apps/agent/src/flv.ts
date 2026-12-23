import type { Writable } from "node:stream";

/**
 * H.264 pictures written with their own time, in FLV: the simplest container ffmpeg can turn into
 * an MP4 without touching the picture. Used when pictures don't come at a steady pace.
 */

/** The NAL units of an Annex B picture (start codes of 3 or 4 bytes). */
export function nalUnits(data: Buffer): Buffer[] {
  const units: Buffer[] = [];
  let from = -1;
  for (let i = data.indexOf("\0\0\x01", 0, "latin1"); i !== -1; i = data.indexOf("\0\0\x01", i + 3, "latin1")) {
    if (from !== -1) units.push(data.subarray(from, i > 0 && data[i - 1] === 0 ? i - 1 : i));
    from = i + 3;
  }
  if (from !== -1) units.push(data.subarray(from));
  return units.filter((u) => u.length);
}

export class FlvWriter {
  #out: Writable;
  #start = -1;
  #header = "";
  #size: [number, number] | null = null;
  /** The first picture size, once another one came after it (the phone was turned). */
  turned: [number, number] | null = null;
  #sizeOf: (sps: Buffer) => [number, number] | null;

  constructor(out: Writable, sizeOf: (sps: Buffer) => [number, number] | null) {
    this.#out = out;
    this.#sizeOf = sizeOf;
    out.write(Buffer.from([0x46, 0x4c, 0x56, 1, 1, 0, 0, 0, 9, 0, 0, 0, 0]));
  }

  write(picture: Buffer, key: boolean, ms: number): void {
    const units = nalUnits(picture);
    const sps = units.find((u) => (u[0] & 0x1f) === 7);
    const pps = units.find((u) => (u[0] & 0x1f) === 8);
    if (this.#start < 0) {
      if (!key || !sps || !pps) return; // starts on a complete picture
      this.#start = ms;
    }
    const time = Math.max(0, Math.round(ms - this.#start));
    if (sps && pps) {
      const id = `${sps.toString("base64")} ${pps.toString("base64")}`;
      if (id !== this.#header) {
        this.#header = id;
        const now = this.#sizeOf(sps);
        if (now && this.#size && (now[0] !== this.#size[0] || now[1] !== this.#size[1])) this.turned = [this.#size[0] & ~1, this.#size[1] & ~1];
        else this.#size ??= now;
        const size = (b: Buffer) => Buffer.from([b.length >> 8, b.length & 255]);
        this.#tag(0x17, 0, time, [Buffer.from([1, sps[1], sps[2], sps[3], 0xff, 0xe1]), size(sps), sps, Buffer.from([1]), size(pps), pps]);
      }
    }
    const body = units
      // SPS and PPS also stay in the picture: decoders then follow a change of size.
      .filter((u) => (u[0] & 0x1f) !== 9)
      .flatMap((u) => {
        const n = Buffer.alloc(4);
        n.writeUInt32BE(u.length);
        return [n, u];
      });
    if (body.length) this.#tag(key ? 0x17 : 0x27, 1, time, body);
  }

  #tag(kind: number, type: number, time: number, body: Buffer[]): void {
    const size = 5 + body.reduce((n, b) => n + b.length, 0);
    const head = Buffer.alloc(16);
    head[0] = 9; // video
    head.writeUIntBE(size, 1, 3);
    head.writeUIntBE(time & 0xffffff, 4, 3);
    head[7] = (time >> 24) & 255;
    head[11] = kind;
    head[12] = type;
    const end = Buffer.alloc(4);
    end.writeUInt32BE(size + 11);
    this.#out.write(Buffer.concat([head, ...body, end]));
  }
}
