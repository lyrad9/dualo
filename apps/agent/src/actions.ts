import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { rename, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Root } from "./config.ts";
import { safePath } from "./files.ts";
import { HttpError } from "./http.ts";
import { IS_WIN } from "./platform.ts";
import { trash } from "./unix.ts";
import { cleanName } from "./upload.ts";

/**
 * File actions on the PC's shared folders: rename, and delete through the system's trash
 * (nothing is ever deleted for good).
 */

export async function renameEntry(root: Root, rel: string, newName: string): Promise<string> {
  const abs = safePath(root, rel);
  if (abs === root.path) throw new HttpError(400, "Impossible de renommer le dossier partagé lui-même");
  if (!existsSync(abs)) throw new HttpError(404, "Élément introuvable");
  const name = cleanName(newName);
  const target = join(dirname(abs), name);
  if (target === abs) return name;
  // Same name with another case is allowed (Windows doesn't tell them apart).
  if (existsSync(target) && target.toLowerCase() !== abs.toLowerCase()) throw new HttpError(409, "Un élément porte déjà ce nom");
  try {
    await rename(abs, target);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "EBUSY" || code === "EPERM") throw new HttpError(423, "Fichier utilisé par un autre programme");
    throw e;
  }
  return name;
}

/** Send files and folders to the Recycle Bin. Returns how many went, and the paths that failed. */
export async function recycle(root: Root, rels: string[]): Promise<{ done: number; failed: string[] }> {
  if (!rels.length) return { done: 0, failed: [] };
  const targets: { abs: string; dir: boolean }[] = [];
  for (const rel of rels) {
    const abs = safePath(root, rel);
    if (abs === root.path) throw new HttpError(400, "Impossible de supprimer le dossier partagé lui-même");
    const s = await stat(abs).catch(() => null);
    if (s) targets.push({ abs, dir: s.isDirectory() });
  }
  if (!IS_WIN) {
    const failed = await trash(targets.map((t) => t.abs)).catch(() => {
      throw new HttpError(500, "La corbeille a refusé la suppression");
    });
    return { done: targets.length - failed.length, failed };
  }
  // Paths go through an environment variable: no quoting problem with spaces or accents.
  const script = [
    "Add-Type -AssemblyName Microsoft.VisualBasic",
    "$failed = @()",
    'foreach ($line in ($env:DUALO_TARGETS -split "`n")) {',
    "  if (-not $line) { continue }",
    "  $kind = $line.Substring(0, 1); $p = $line.Substring(2)",
    "  try {",
    "    if ($kind -eq 'd') { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin') }",
    "    else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin') }",
    "  } catch { $failed += $p }",
    "}",
    '$failed -join "`n"',
  ].join("\n");
  const list = targets.map((t) => `${t.dir ? "d" : "f"} ${t.abs}`).join("\n");
  const out = await new Promise<string>((done, fail) =>
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { windowsHide: true, timeout: 120_000, env: { ...process.env, DUALO_TARGETS: list } },
      (err, stdout) => (err ? fail(new HttpError(500, "La corbeille de Windows a refusé la suppression")) : done(stdout)),
    ),
  );
  const failed = out.split(/\r?\n/).filter(Boolean);
  return { done: targets.length - failed.length, failed };
}
