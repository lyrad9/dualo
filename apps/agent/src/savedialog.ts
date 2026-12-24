/**
 * "Enregistrer sous": the system's own window, opened by the agent because the video is a file on this PC.
 * Windows: SaveFileDialog (PowerShell). macOS: choose file name. Linux: zenity, or kdialog.
 */
import { execFile } from "node:child_process";
import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { IS_MAC, IS_WIN, onPath } from "./platform.ts";

// The owner window is on top of the others: without it, the dialog would open behind Dualo.
// It also takes the "hidden" start state that Windows gives to the first window of a hidden program.
const WINDOWS = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$o = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; FormBorderStyle = 'None'; Opacity = 0; StartPosition = 'CenterScreen'; Size = '1,1' }
$o.Show(); $o.Hide(); $o.Show(); $o.Activate()
$d = New-Object System.Windows.Forms.SaveFileDialog -Property @{ Title = $env:DUALO_TITLE; FileName = $env:DUALO_NAME; InitialDirectory = $env:DUALO_DIR; Filter = $env:DUALO_FILTER; AddExtension = $true; OverwritePrompt = $true; RestoreDirectory = $true }
$r = $d.ShowDialog($o)
$o.Close()
if ($r -eq 'OK') { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($d.FileName)) }
`;

function ask(file: string, args: string[], env: Record<string, string> = {}): Promise<string> {
  return new Promise((done) =>
    execFile(file, args, { windowsHide: true, env: { ...process.env, ...env } }, (err, out) => done(err ? "" : out.replace(/\r?\n$/, ""))),
  );
}

/** Where the user wants the file, or null (closed, or no such window on this system). */
async function choose(dir: string, name: string): Promise<string | null> {
  const title = "Enregistrer la vidéo";
  const ext = extname(name);
  let to = "";
  if (IS_WIN) {
    const out = await ask("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-Command", WINDOWS], {
      DUALO_TITLE: title, DUALO_NAME: name, DUALO_DIR: dir, DUALO_FILTER: `Vidéo (*${ext})|*${ext}`,
    });
    to = Buffer.from(out, "base64").toString("utf8");
  } else if (IS_MAC) {
    to = await ask("osascript", [
      "-e", "on run a",
      "-e", "activate",
      "-e", "POSIX path of (choose file name with prompt (item 1 of a) default name (item 2 of a) default location (POSIX file (item 3 of a)))",
      "-e", "end run",
      title, name, dir,
    ]);
  } else if (onPath("zenity")) {
    to = await ask("zenity", ["--file-selection", "--save", "--confirm-overwrite", `--title=${title}`, `--filename=${join(dir, name)}`]);
  } else if (onPath("kdialog")) {
    to = await ask("kdialog", ["--title", title, "--getsavefilename", join(dir, name)]);
  }
  if (!to) return null;
  return extname(to).toLowerCase() === ext ? to : to + ext;
}

async function move(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to).catch(async () => {
    // Another drive.
    await copyFile(from, to);
    await rm(from, { force: true });
  });
}

/**
 * Asks where to put a finished video, and puts it there. Closing the window loses nothing:
 * the video then goes to `fallback`, and so it does when the chosen place refuses it.
 */
export async function saveAs(file: string, dir: string, fallback: string): Promise<{ path: string; chosen: boolean; error?: string }> {
  const to = await choose(dir, basename(file));
  let error: string | undefined;
  if (to) {
    try {
      await move(file, to);
      return { path: to, chosen: true };
    } catch (e) {
      error = (e as NodeJS.ErrnoException).code === "ENOSPC" ? "Plus assez de place à cet endroit" : "Cet endroit a refusé la vidéo";
    }
  }
  const path = join(fallback, basename(file));
  await move(file, path);
  return { path, chosen: false, ...(error ? { error } : {}) };
}
