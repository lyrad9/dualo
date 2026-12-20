/// <reference lib="webworker" />
// Décodeur H.264 en WebAssembly (tinyh264), pour les pages non sécurisées (http://IP-du-PC)
// où iOS n'autorise pas WebCodecs. Reçoit des unités d'accès complètes, renvoie du YUV 4:2:0.
// @ts-expect-error: tinyh264 ships without type definitions
import { init } from "tinyh264";

init();
