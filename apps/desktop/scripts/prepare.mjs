// Puts next to the Tauri app the programs it ships with, so that nothing else has to be
// installed: Node.js, ffmpeg and ffprobe, cloudflared, and dualo-helper on macOS and Linux.
// Every download is checked against the SHA-256 written here before being used.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { constants, createZstdCompress, gunzipSync } from "node:zlib";

const TAURI = join(dirname(fileURLToPath(import.meta.url)), "..", "src-tauri");
const WIN = process.platform === "win32";
const MAC = process.platform === "darwin";
const EXE = WIN ? ".exe" : "";
const target = `${process.platform}-${process.arch}`;

const FFMPEG = "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1";
const CLOUDFLARED = "https://github.com/cloudflare/cloudflared/releases/download/2026.12.2";
// macOS: ffmpeg is built from source (scripts/ffmpeg-macos.sh): the ready-made builds for Apple
// chips contain non-free code, which may not be redistributed.
const DOWNLOADS = {
  "win32-x64": [
    ["ffmpeg/ffmpeg.exe", `${FFMPEG}/ffmpeg-win32-x64.gz`, "8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77"],
    ["ffmpeg/ffprobe.exe", `${FFMPEG}/ffprobe-win32-x64.gz`, "f309e6223ad89d2fe54bccd420a7709b66fd27540674e92309578ed491a43c8d"],
    // Android screens. The version is also written in agent/src/android.ts (VERSION).
    ["scrcpy/scrcpy-server", "https://github.com/Genymobile/scrcpy/releases/download/v5.2/scrcpy-win64-v5.2.zip", "f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa"],
  ],
  "linux-x64": [
    ["ffmpeg/ffmpeg", `${FFMPEG}/ffmpeg-linux-x64.gz`, "bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa"],
    ["ffmpeg/ffprobe", `${FFMPEG}/ffprobe-linux-x64.gz`, "25d9b6ccb05e3d9de9e04e31e2506d8dd7f9f0418981965ac6df12e8d3afd067"],
    ["scrcpy/scrcpy-server", "https://github.com/Genymobile/scrcpy/releases/download/v5.2/scrcpy-linux-x86_64-v5.2.tar.gz", "b5a13b73dd82d39dd2816b68e28c2f1ef8944d116b29b21b7f0ffd4cda174a9d"],
    ["cloudflared/cloudflared", `${CLOUDFLARED}/cloudflared-linux-amd64`, "758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2"],
  ],
  "darwin-arm64": [
    ["scrcpy/scrcpy-server", "https://github.com/Genymobile/scrcpy/releases/download/v5.2/scrcpy-macos-aarch64-v5.2.tar.gz", "d17e8898825532316eb8b15fb1cd2a2c23059d621b1d5ff5918469c7b2ecf454"],
    ["cloudflared/cloudflared", `${CLOUDFLARED}/cloudflared-darwin-arm64.tgz`, "9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3"],
  ],
  "darwin-x64": [
    ["scrcpy/scrcpy-server", "https://github.com/Genymobile/scrcpy/releases/download/v5.2/scrcpy-macos-x86_64-v5.2.tar.gz", "52abe47b42f851d0514c123fee6973e7973603a4f9fa61edadc77aac710daecc"],
    ["cloudflared/cloudflared", `${CLOUDFLARED}/cloudflared-darwin-amd64.tgz`, "f64432dc7b116f78f70853900cc2bb2fd8bc2d9b38acd704b23dcdce2cacfa97"],
  ],
}[target];
if (!DOWNLOADS) throw new Error(`Aucun paquet prévu pour ${target}`);

const SCRCPY = "scrcpy 5.2 (https://github.com/Genymobile/scrcpy), sous licence Apache-2.0 : programme envoyé sur le téléphone pour filmer son écran.\nadb (https://developer.android.com/tools/adb), Android Open Source Project, sous licence Apache-2.0.\nProgrammes séparés lancés par Dualo.\n";

const at = (path) => {
  const p = join(TAURI, path);
  mkdirSync(dirname(p), { recursive: true });
  return p;
};

const node = at(`node/node${EXE}`);
if (!existsSync(node) || statSync(node).size !== statSync(process.execPath).size) {
  copyFileSync(process.execPath, node);
  console.log(`Node ${process.version} copié`);
}

for (const [path, url, sha256] of DOWNLOADS) {
  const file = at(path);
  // The hash of the archive this file came from: a new version above replaces the old file.
  const stamp = join(TAURI, "target", "downloads", `${path.replace("/", "-")}.sha256`);
  if (existsSync(file) && existsSync(stamp) && readFileSync(stamp, "utf8") === sha256) continue;
  console.log(`Téléchargement de ${path}…`);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
  const data = Buffer.from(await r.arrayBuffer());
  const got = createHash("sha256").update(data).digest("hex");
  if (got !== sha256) throw new Error(`${url} : empreinte ${got}, attendue ${sha256}`);
  if (url.endsWith(".tgz")) execFileSync("tar", ["-xzf", "-", "-C", dirname(file)], { input: data });
  else if (url.endsWith(".tar.gz")) {
    // Only what Dualo runs: adb and the program it puts on the phone.
    const top = basename(url, ".tar.gz");
    execFileSync("tar", ["-xzf", "-", "--strip-components=1", "-C", dirname(file), `${top}/adb`, `${top}/scrcpy-server`], { input: data });
    chmodSync(join(dirname(file), "adb"), 0o755);
    writeFileSync(join(dirname(file), "README.txt"), SCRCPY);
  } else if (url.endsWith(".zip")) {
    // Only what Dualo runs: adb and the program it puts on the phone, not scrcpy's own window.
    const zip = join(TAURI, "target", "downloads", "archive.zip");
    mkdirSync(dirname(zip), { recursive: true });
    writeFileSync(zip, data);
    const wanted = ["adb.exe", "AdbWinApi.dll", "AdbWinUsbApi.dll", "scrcpy-server"].map((f) => `*/${f}`);
    execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", zip, "--strip-components=1", "-C", dirname(file), ...wanted]);
    writeFileSync(join(dirname(file), "README.txt"), SCRCPY);
  } else {
    writeFileSync(`${file}.tmp`, url.endsWith(".gz") ? gunzipSync(data) : data);
    renameSync(`${file}.tmp`, file);
  }
  chmodSync(file, 0o755);
  mkdirSync(dirname(stamp), { recursive: true });
  writeFileSync(stamp, sha256);
}

if (MAC && !existsSync(at("ffmpeg/ffmpeg"))) execFileSync("bash", [join(TAURI, "..", "scripts", "ffmpeg-macos.sh")], { stdio: "inherit" });

if (!WIN && !existsSync(at("uxplay/bin/uxplay"))) execFileSync("bash", [join(TAURI, "..", "scripts", "uxplay-unix.sh")], { stdio: "inherit" });

if (!WIN) {
  const helper = join(TAURI, "..", "..", "helper");
  execFileSync("cargo", ["build", "--release", "--locked"], { cwd: helper, stdio: "inherit" });
  copyFileSync(join(helper, "target", "release", "dualo-helper"), at("helper/dualo-helper"));
}

writeFileSync(
  at("ffmpeg/README.txt"),
  MAC
    ? "FFmpeg 7.1.1 (https://ffmpeg.org) avec x264 (https://www.videolan.org/developers/x264.html), sous licence GPL-2.0 ou ultérieure.\nCompilé depuis les sources par apps/desktop/scripts/ffmpeg-macos.sh (https://github.com/lyrad9/dualo), qui donne les adresses et les versions exactes.\n"
    : "FFmpeg 6.1 (https://ffmpeg.org), sous licence GPL-3.0. Programme séparé lancé par Dualo.\nBinaires : https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1 (cette page donne l'origine de chaque version et ses sources).\n",
);
// Windows: these four are shipped compressed, and unpacked only if the user ticks them
// ("Prépare ton PC", agent/src/components.ts).
if (WIN) {
  const list = (dir) =>
    readdirSync(join(TAURI, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`])).sort();
  const manifestFile = at("packages/components.json");
  const old = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : {};
  const pack = async (name) => {
    if (!existsSync(join(TAURI, name))) throw new Error(`src-tauri/${name} manque : voir README.md`);
    // The hash of the files themselves: the archive's own bytes change with the dates.
    const hash = createHash("sha256");
    let size = 0;
    for (const file of list(name)) {
      const data = readFileSync(join(TAURI, file));
      size += data.length;
      hash.update(`${file}\0${data.length}\0`).update(data);
    }
    const sha256 = hash.digest("hex");
    const out = at(`packages/${name}.tar.zst`);
    if (old[name]?.sha256 !== sha256 || !existsSync(out)) {
      const tar = spawn(join(process.env.SystemRoot, "System32", "tar.exe"), ["-cf", "-", "-C", join(TAURI, name), "."], { stdio: ["ignore", "pipe", "inherit"] });
      const ended = new Promise((done) => tar.on("close", done));
      const params = { [constants.ZSTD_c_compressionLevel]: 12 };
      await pipeline(tar.stdout, createZstdCompress({ params }), createWriteStream(`${out}.tmp`));
      if ((await ended) !== 0) throw new Error(`tar : ${name}`);
      renameSync(`${out}.tmp`, out);
      console.log(`${name} : ${Math.round(size / 1e6)} Mo -> ${Math.round(statSync(out).size / 1e6)} Mo`);
    }
    return [name, { sha256, size }];
  };
  writeFileSync(manifestFile, JSON.stringify(Object.fromEntries(await Promise.all(["ffmpeg", "uxplay", "scrcpy", "cloudflared"].map(pack))), null, 2));
}
// What the heavy files are: a light update (scripts/release.mjs) only replaces an app that has the same.
if (WIN) {
  const id = createHash("sha256").update(readFileSync(node)).update(readFileSync(at("packages/components.json")));
  const vdd = join(TAURI, "..", "..", "..", "tools", "windows", "virtual-display");
  for (const f of ["MttVDD.dll", "MttVDD.inf", "mttvdd.cat", "vdd_settings.xml"]) id.update(readFileSync(join(vdd, f)));
  const file = at("base-id.txt");
  const value = id.digest("hex").slice(0, 12);
  if (!existsSync(file) || readFileSync(file, "utf8") !== value) writeFileSync(file, value);
}
console.log("Programmes embarqués prêts");
