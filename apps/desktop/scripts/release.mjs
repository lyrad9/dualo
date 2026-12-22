// Makes the files of a Windows release from what `npm run build` made: the full installer, the light
// update (the app only) and latest.json, which the installed apps read. Nothing is published here:
// put the three files on the GitHub release `v<version>`.
//
//   npm run release -- "Ce qui change, en une ou deux phrases"
//
// The key that signs updates is outside the repository: ~/.tauri/dualo.key (or DUALO_KEY). Without
// it, no update can reach the apps already installed: keep a copy somewhere safe.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DESKTOP = join(dirname(fileURLToPath(import.meta.url)), "..");
const TAURI = join(DESKTOP, "src-tauri");
const version = process.env.DUALO_RELEASE_VERSION ?? JSON.parse(readFileSync(join(DESKTOP, "package.json"), "utf8")).version;
const key = process.env.DUALO_KEY ?? join(homedir(), ".tauri", "dualo.key");
const notes = process.argv[2] ?? "";
// Tests: another address for the files, and more configuration.
const from = process.env.DUALO_RELEASE_URL ?? `https://github.com/lyrad9/dualo/releases/download/v${version}`;
const extra = process.env.DUALO_RELEASE_CONFIG ? ["--config", process.env.DUALO_RELEASE_CONFIG] : [];
const name = process.env.DUALO_RELEASE_NAME ?? "Dualo";
if (!existsSync(key)) throw new Error(`Clé de signature absente : ${key}`);

const tauri = (...args) => execFileSync(process.execPath, [join(DESKTOP, "node_modules", "@tauri-apps", "cli", "tauri.js"), ...args], { cwd: DESKTOP, stdio: ["ignore", "inherit", "inherit"] });
const made = join(TAURI, "target", "release", "bundle", "nsis", `${name}_${version}_x64-setup.exe`);
const out = join(TAURI, "target", "release", "publier");
mkdirSync(out, { recursive: true });
const full = join(out, `${name}_${version}_x64-setup.exe`);
const light = join(out, `${name}_${version}_x64-maj.exe`);

copyFileSync(made, full);
tauri("bundle", "--bundles", "nsis", ...extra, "--config", join(TAURI, "tauri.light.conf.json"));
renameSync(made, light);
copyFileSync(full, made);

const entry = (file) => {
  tauri("signer", "sign", "-f", key, "-p", process.env.DUALO_KEY_PASSWORD ?? "", file);
  return { signature: readFileSync(`${file}.sig`, "utf8").trim(), url: `${from}/${file.split(/[\\/]/).pop()}`, size: statSync(file).size };
};
const base = readFileSync(join(TAURI, "base-id.txt"), "utf8").trim();
const platforms = { "windows-x86_64": entry(full), [`windows-x86_64-${base}`]: entry(light) };
writeFileSync(join(out, "latest.json"), JSON.stringify({ version, notes, pub_date: new Date().toISOString(), platforms }, null, 2));
for (const p of Object.values(platforms)) console.log(`${(p.size / 1e6).toFixed(1)} Mo  ${p.url}`);
