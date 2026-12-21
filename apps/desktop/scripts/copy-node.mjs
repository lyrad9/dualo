// Copies the Node.js runtime next to the Tauri app so the installed app does not
// depend on Node being installed on the PC.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const target = join(dirname(fileURLToPath(import.meta.url)), "..", "src-tauri", "node", "node.exe");
mkdirSync(dirname(target), { recursive: true });
if (!existsSync(target) || statSync(target).size !== statSync(process.execPath).size) {
  copyFileSync(process.execPath, target);
  console.log(`Node ${process.version} copié dans ${target}`);
} else console.log("Node déjà en place");
