/* Ce qu'un navigateur sait montrer, et les aperçus en petit que l'appareil qui partage dessine lui-même. */
export type Kind = "image" | "video" | "audio" | "pdf" | "text";
const KINDS: [Kind, RegExp][] = [
  ["image", /\.(jpe?g|png|gif|webp|avif|bmp|heic|heif)$/i],
  ["video", /\.(mp4|m4v|webm|mov|ogv|mkv)$/i],
  ["audio", /\.(mp3|m4a|wav|ogg|oga|opus|flac|aac)$/i],
  ["pdf", /\.pdf$/i],
  ["text", /\.(txt|md|csv|tsv|log|json|xml|ya?ml|ini|conf|toml|srt|vtt|html?|svg|css|scss|jsx?|tsx?|mjs|cjs|py|java|kt|c|h|cpp|hpp|cs|go|rs|rb|php|sql|sh|bat|ps1|tex)$/i],
];
export const kindOf = (name: string): Kind | null => KINDS.find(([, r]) => r.test(name))?.[0] ?? null;
export const hasThumb = (name: string) => { const k = kindOf(name); return !!k && k !== "audio"; };

const SIDE = 240;
const MAX_THUMB = 50_000; // un message ne doit pas dépasser 64 Ko

function board() {
  const c = document.createElement("canvas");
  c.width = c.height = SIDE;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; // une image transparente deviendrait noire en JPEG
  g.fillRect(0, 0, SIDE, SIDE);
  g.imageSmoothingQuality = "high";
  return { c, g };
}
/** Remplit le carré. Une page se lit par le haut, une photo se cadre au centre. */
function cover(src: CanvasImageSource, w: number, h: number, top = false) {
  const { c, g } = board(), side = Math.min(w, h);
  g.drawImage(src, (w - side) / 2, top ? 0 : (h - side) / 2, side, side, 0, 0, SIDE, SIDE);
  return c;
}
function encode(c: HTMLCanvasElement) {
  for (const q of [0.78, 0.55, 0.3]) {
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < MAX_THUMB) return url;
  }
  return "";
}

async function image(file: File) {
  const pic = await createImageBitmap(file);
  try { return cover(pic, pic.width, pic.height); } finally { pic.close(); }
}

async function video(file: File) {
  const v = document.createElement("video"), url = URL.createObjectURL(file);
  try {
    v.muted = true;
    v.preload = "auto";
    v.src = url;
    const on = (name: string) => new Promise<void>((ok, no) => { v.addEventListener(name, () => ok(), { once: true }); v.addEventListener("error", () => no(new Error("vidéo")), { once: true }); setTimeout(() => no(new Error("délai")), 6000); });
    await on("loadeddata");
    const seeked = on("seeked");
    v.currentTime = Number.isFinite(v.duration) ? Math.min(1, v.duration / 3) : 0.1;
    await seeked;
    return cover(v, v.videoWidth, v.videoHeight);
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

async function pdf(file: File) {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc ||= new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = lib.getDocument({ data: await file.arrayBuffer() });
  try {
    const page = await (await task.promise).getPage(1);
    const one = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: SIDE / Math.min(one.width, one.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    // « print » : le dessin normal attend l'affichage, qui s'arrête quand l'onglet est caché
    await page.render({ canvas, viewport, intent: "print" }).promise;
    return cover(canvas, canvas.width, canvas.height, true);
  } finally { void task.destroy(); }
}

async function text(file: File) {
  const { c, g } = board();
  g.fillStyle = "#0b1020";
  g.font = "13px ui-monospace, Consolas, monospace";
  const lines = (await file.slice(0, 3000).text()).split(/\r?\n/);
  lines.slice(0, 13).forEach((l, i) => g.fillText(l.replace(/\t/g, "  ").slice(0, 40), 16, 30 + i * 17));
  return c;
}

/** Un aperçu carré de quelques Ko : le fichier entier ne part que si on l'ouvre ou le télécharge. */
export async function thumbnail(file: File): Promise<string> {
  const kind = kindOf(file.name);
  if (!kind || kind === "audio" || !file.size || (kind !== "video" && kind !== "text" && file.size > 60_000_000)) return "";
  const late = new Promise<never>((_, no) => setTimeout(() => no(new Error("délai")), 15_000));
  return encode(await Promise.race([{ image, video, pdf, text }[kind](file), late]));
}
