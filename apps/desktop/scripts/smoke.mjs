// Checks a packaged Dualo without its window: starts the agent of the given resources folder with
// throwaway settings, then uses it the way a phone does (live screen, mouse, clipboard).
//   node scripts/smoke.mjs <resources folder>
// DUALO_SMOKE_SCREEN=0 skips the live screen (CI Macs have not granted the permission).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

const root = resolve(process.argv[2]);
const WIN = process.platform === "win32";
const exe = WIN ? ".exe" : "";
const PORT = 4799;
const home = mkdtempSync(join(tmpdir(), "dualo-smoke-"));
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok    " : "ÉCHEC "} ${name}${detail ? ` : ${detail}` : ""}`);
};
const run = (file, args, input) =>
  new Promise((done) => {
    const p = spawn(file, args, { windowsHide: true });
    const timer = setTimeout(() => p.kill(), 20_000);
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", (e) => done({ code: -1, out: e.message }));
    p.on("close", (code) => (clearTimeout(timer), done({ code, out })));
    p.stdin.on("error", () => {});
    p.stdin.end(input);
  });

// ---------- the programs shipped ----------
async function programs(dir) {
const ffmpeg = join(dir, "ffmpeg", `ffmpeg${exe}`);
const enc = await run(ffmpeg, ["-hide_banner", "-encoders"]);
check("ffmpeg embarqué", enc.out.includes("libx264"), enc.code ? enc.out.slice(0, 200) : "");
check("ffprobe embarqué", (await run(join(dir, "ffmpeg", `ffprobe${exe}`), ["-version"])).code === 0);
check("cloudflared embarqué", (await run(join(dir, "cloudflared", `cloudflared${exe}`), ["--version"])).code === 0);
if (!WIN) {
  const adb = await run(join(dir, "scrcpy", "adb"), ["version"]);
  check("adb embarqué (écran Android)", adb.code === 0 && existsSync(join(dir, "scrcpy", "scrcpy-server")), adb.code ? adb.out.slice(0, 200) : "");
  const air = await run(join(dir, "uxplay", "bin", "uxplay"), ["-h"]);
  check("UxPlay embarqué (écran de l'iPhone)", air.out.includes("-vrtp"), air.out.includes("-vrtp") ? "" : `code ${air.code} ${air.out.slice(0, 400)}`);
}
}
// Windows: they are compressed, and unpacked by the agent further down.
if (!WIN) await programs(root);

if (!WIN) {
  const text = "Dualo é 🙂";
  const b64 = (s, e = "utf8") => Buffer.from(s, e).toString("base64");
  const r = await run(join(root, "helper", "dualo-helper"), ["input"], `screens\nperm\nabsv 120 90\npos\nclipset ${b64(text)}\nclipread ${b64(home)}\n`);
  check("programme natif", /^ready/m.test(r.out) && /^screens \[\{/m.test(r.out), r.out.split("\n").slice(0, 6).join(" | "));
  check("presse-papiers", r.out.includes("clipset ok") && r.out.includes(b64(text)));
  if (process.platform === "linux") check("souris", /^pos 120 90 /m.test(r.out));
}

// ---------- the agent ----------
const agent = spawn(join(root, "node", `node${exe}`), [join(root, "agent", "dist", "agent.mjs"), "--no-tray", "--no-open", "--no-metro", "--no-autostart"], {
  windowsHide: true,
  cwd: join(root, "agent", "dist"),
  env: {
    ...process.env,
    DUALO_PORT: String(PORT), DUALO_ALLOW_LOCAL_REMOTE: "1",
    // A PC without ffmpeg, cloudflared or UxPlay: only Windows' own programs.
    ...(WIN ? { Path: undefined, PATH: [join(process.env.SystemRoot, "System32"), process.env.SystemRoot, join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0")].join(delimiter) } : {}),
    APPDATA: join(home, "roaming"), LOCALAPPDATA: join(home, "local"),
    ...(process.platform === "win32" ? {} : { HOME: home, XDG_CONFIG_HOME: join(home, "config"), XDG_CACHE_HOME: join(home, "cache") }),
  },
});
process.on("exit", () => agent.kill()); // never left behind, or the next run would talk to it
let log = "";
agent.stdout.on("data", (d) => (log += d));
agent.stderr.on("data", (d) => (log += d));
let status = null;
for (let i = 0; i < 60 && !status; i++) {
  await new Promise((r) => setTimeout(r, 250));
  status = await fetch(`http://127.0.0.1:${PORT}/api/status`).then((r) => r.json()).catch(() => null);
}
check("agent démarré", status?.app === "dualo", status ? `${status.os}, pilotage ${status.features.remote ? "oui" : `non (${status.features.remoteReason})`}` : log.slice(-600));
if (status && WIN) {
  // "Prépare ton PC": the three parts that need no administrator.
  // A busy PC can close a kept connection just as it is reused: ask again once.
  const get = async (path) => {
    const ask = () => fetch(`http://127.0.0.1:${PORT}${path}`).then((r) => r.json());
    return ask().catch(ask);
  };
  const post = (path, body) => fetch(`http://127.0.0.1:${PORT}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  const states = async () => Object.fromEntries((await get("/api/components")).components.map((c) => [c.id, c.state]));
  const finished = async () => {
    for (let i = 0; i < 240; i++) {
      const j = await get("/api/components/job");
      if (!j.running) return Object.entries(j.results).filter(([, e]) => e).map((e) => e.join(" : ")).join(" ; ");
      await new Promise((r) => setTimeout(r, 500));
    }
    return "délai dépassé";
  };
  const three = ["ffmpeg", "uxplay", "cloudflared"];
  check("écran « Prépare ton PC » demandé", status.setup === true);
  const before = await states();
  check("composants proposés", status.ffmpeg === false && before.ffmpeg === "absent" && before.cloudflared === "absent", JSON.stringify(before));
  const start = Date.now();
  await post("/api/components/install", { ids: three });
  const problem = await finished();
  const after = await states();
  check("composants installés", !problem && three.every((id) => after[id] === "installed"), problem || `${Math.round((Date.now() - start) / 1000)} s`);
  await programs(join(root, "components"));
  await post("/api/components/remove", { id: "cloudflared" });
  check("composant retiré", !(await finished()) && (await states()).cloudflared === "absent");
  status = await get("/api/status");
  check("écran « Prépare ton PC » terminé", !status.setup);
}
if (status) {
  check("ffmpeg vu par l'agent", status.ffmpeg === true);
  const page = await fetch(`http://127.0.0.1:${PORT}/`).then((r) => r.text());
  check("interface servie", page.includes("<div id=\"root\""));
  if (!WIN) {
    const get = (path) => fetch(`http://127.0.0.1:${PORT}${path}`).then((r) => r.json());
    const wait = async (test, seconds) => {
      for (let i = 0; i < seconds * 2; i++) {
        const v = await test();
        if (v) return v;
        await new Promise((r) => setTimeout(r, 500));
      }
      return null;
    };
    check("écran Android prêt", (await get("/api/android")).installed === true);
    // It starts 3 s after the agent; still there 5 s later means that it has all it needs.
    await wait(async () => (await get("/api/airplay/status")).running, 15);
    await new Promise((r) => setTimeout(r, 5000));
    const air = await get("/api/airplay/status");
    const airLog = ["cache/dualo", "Library/Caches/Dualo", "cache/Dualo"].map((d) => join(home, d, "uxplay.log")).find((f) => existsSync(f));
    check("récepteur de l'iPhone en marche", air.running && !air.missing, air.running && !air.missing ? "" : `${JSON.stringify(air)} ${airLog ? readFileSync(airLog, "utf8").slice(-800) : log.slice(-400)}`);
    if (process.env.DUALO_SMOKE_NOTIFY === "1") {
      await run("notify-send", ["-a", "Essai", "Titre d'essai", "Texte"]);
      const seen = await wait(async () => (await get("/api/winnotify/apps")).find((a) => a.id === "Essai"), 8);
      check("notifications de Linux lues", !!seen, seen ? "" : log.slice(-300));
    }
    if (process.env.DUALO_SMOKE_WEBCAM === "1") {
      const cam = await wait(async () => ((c) => c.webcam.state === "on" && c.webcam)(await get("/api/camera")), 15);
      const shot = join(home, "webcam.jpg");
      const r = await run(join(root, "ffmpeg", "ffmpeg"), ["-hide_banner", "-loglevel", "error", "-f", "v4l2", "-i", "/dev/video42", "-frames:v", "1", "-y", shot]);
      check("webcam « Dualo » lisible par une autre app", !!cam && existsSync(shot), `${JSON.stringify((await get("/api/camera")).webcam)} ${r.out.slice(0, 300)}`);
    }
  }
  if (process.env.DUALO_SMOKE_SCREEN !== "0") {
    // Wait for the first H.264 pictures, as the phone would.
    const got = await new Promise((done) => {
      const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws/remote`);
      ws.binaryType = "arraybuffer";
      const seen = { frames: 0, bytes: 0, texts: [], start: Date.now(), first: 0 };
      const end = (why) => (ws.close(), done({ ...seen, why }));
      const timer = setTimeout(() => end("délai dépassé"), 20_000);
      ws.onopen = () => ws.send(JSON.stringify({ t: "hello", codec: "h264", quality: "medium", screen: 0 }));
      ws.onerror = () => (clearTimeout(timer), done({ ...seen, why: "connexion refusée" }));
      ws.onmessage = (e) => {
        if (typeof e.data === "string") return void seen.texts.push(e.data.slice(0, 160));
        seen.first ||= Date.now() - seen.start;
        seen.bytes += e.data.byteLength;
        if (++seen.frames >= 45) (clearTimeout(timer), end(""));
      };
    });
    check("écran en direct", got.frames >= 45, `${got.frames} images, ${got.bytes} octets, première en ${got.first} ms ${got.why}${got.frames < 45 ? ` ${got.texts.join(" ")} ${log.slice(-600)}` : ""}`);
  }
  await fetch(`http://127.0.0.1:${PORT}/api/quit`, { method: "POST" }).catch(() => {});
}
const gone = await Promise.race([new Promise((r) => (agent.exitCode !== null ? r(true) : agent.on("exit", () => r(true)))), new Promise((r) => setTimeout(() => r(false), 5000))]);
check("agent arrêté proprement", gone);
if (!gone) agent.kill();
// 400 MB of unpacked programs: only the settings and logs are kept.
if (gone) rmSync(join(home, "local", "Dualo", "components"), { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
if (existsSync(home)) console.log(`(réglages d'essai : ${home})`);
process.exit(failed ? 1 : 0);
