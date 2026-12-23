import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR } from "./config.ts";
import { RECEIVER } from "./airplay.ts";
import { adbProgram } from "./android.ts";
import { IS_WIN } from "./platform.ts";

/**
 * Windows firewall: the iPhone (and other devices) must be able to reach Dualo (its Node:
 * the server, and Metro for Expo Go) and UxPlay (AirPlay), on private AND public networks.
 * Dualo is installed per user, without admin rights, so it can't add the rules by itself:
 * the PC page shows one button that asks Windows once (UAC) and adds them all.
 */

type Need = { name: string; program: string };

function needs(): Need[] {
  const list: Need[] = [{ name: "Dualo (Node)", program: process.execPath }];
  if (existsSync(RECEIVER)) list.push({ name: "Dualo (AirPlay)", program: RECEIVER });
  // adb hears the phone announce itself on the Wi-Fi.
  const adb = adbProgram();
  if (adb) list.push({ name: "Dualo (Android)", program: adb });
  return list;
}

/** Run PowerShell without blocking Dualo (reading firewall rules takes a few seconds). */
function ps(script: string): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true });
    let out = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d: string) => (out += d));
    const timer = setTimeout(() => child.kill(), 60_000);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, out });
    });
    child.on("error", () => resolve({ ok: false, out: "" }));
  });
}

let cache: { at: number; missing: string[] } | null = null;

/** Which of Dualo's rules are missing (an Allow rule for the program, on both Private and Public). */
export async function firewallMissing(force = false): Promise<string[]> {
  // macOS asks by itself; Linux desktops rarely block, and each has its own firewall tool.
  if (!IS_WIN) return [];
  if (!force && cache && Date.now() - cache.at < 60_000) return cache.missing;
  const list = needs();
  // Only the rules of Dualo's programs (reading every rule of the PC takes far too long).
  const script = list
    .map((n) => {
      const prog = n.program.replace(/\//g, "\\").replace(/'/g, "''");
      return `$v = ((Get-NetFirewallApplicationFilter -Program '${prog}' -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' -and $_.Action -eq 'Allow' } | ForEach-Object { [string]$_.Profile }) -join ',')
if (-not (($v -match 'Any') -or ($v -match 'Private' -and $v -match 'Public'))) { '${n.name}' }`;
    })
    .join("\n");
  const r = await ps(script);
  const missing = r.ok ? r.out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : list.map((n) => n.name);
  cache = { at: Date.now(), missing };
  return missing;
}

const LOG = join(CACHE_DIR, "firewall.log").replace(/'/g, "''");

/** The PowerShell lines that add the rules (to run as administrator). */
export function firewallScript(): string {
  // Only this program's rules are replaced (other copies of Dualo keep theirs).
  return needs()
    .map((n) => {
      const prog = n.program.replace(/\//g, "\\").replace(/'/g, "''");
      return `Get-NetFirewallApplicationFilter -Program '${prog}' -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.DisplayName -eq '${n.name}' } | Remove-NetFirewallRule
foreach ($proto in 'TCP','UDP') { New-NetFirewallRule -DisplayName '${n.name}' -Group 'Dualo' -Direction Inbound -Program '${prog}' -Action Allow -Profile Private,Public -Protocol $proto -ErrorAction Stop | Out-Null }
"ajouté : ${n.name} → ${prog}" | Add-Content -LiteralPath '${LOG}' -Encoding UTF8`;
    })
    .join("\n");
}

/** Ask Windows (one UAC prompt) to add every missing rule. Resolves when the prompt is done. */
export function firewallAllow(): Promise<string[]> {
  if (!IS_WIN) return Promise.resolve([]);
  const log = LOG;
  const inner = `try {
"--- $(Get-Date)" | Add-Content -LiteralPath '${log}' -Encoding UTF8
${firewallScript()}
} catch { "ERREUR : $($_.Exception.Message)" | Add-Content -LiteralPath '${log}' -Encoding UTF8; exit 1 }`;
  const encoded = Buffer.from(inner, "utf16le").toString("base64");
  // Elevated PowerShell started by a normal one: -EncodedCommand avoids every quoting trap (spaces, accents).
  const outer = `try { $p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -PassThru -Wait -ArgumentList '-NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}'; exit $p.ExitCode } catch { "UAC : $($_.Exception.Message)" | Add-Content -LiteralPath '${log}' -Encoding UTF8; exit 5 }`;
  return new Promise((resolve) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", outer], { windowsHide: true, stdio: "ignore" });
    child.on("exit", (code) => {
      if (code) console.warn(`[pare-feu] autorisation : code ${code} (voir ${log})`);
      resolve(firewallMissing(true));
    });
    child.on("error", () => resolve(firewallMissing(true)));
  });
}
