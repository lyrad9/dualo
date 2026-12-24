import { useEffect, useState } from "react";

/**
 * Hash routes:
 *   #/                     home (PC: face to face with the phone; phone: the PC's screen and a trackpad)
 *   #/files                every folder, of the PC and of the phone
 *   #/share                phone in a browser: what it can give to the PC
 *   #/pc/<rootId>/<path>   explorer
 *   #/pair                 connect an iPhone (PC only)
 *   #/settings/<tab>       settings (PC only); #/devices opens its "Appareils" tab
 *   #/unpaired             phone not paired
 */
export type Route =
  | { name: "home" }
  | { name: "files" }
  | { name: "share" }
  | { name: "pc"; root: string; path: string }
  | { name: "phone" }
  | { name: "phonefiles"; path: string }
  | { name: "remote" }
  | { name: "screen" }
  | { name: "iphone" }
  | { name: "pair" }
  | { name: "settings"; tab?: string }
  | { name: "notifications" }
  | { name: "clipboard" }
  | { name: "player" }
  | { name: "history" }
  | { name: "actions" }
  | { name: "camera" }
  | { name: "webcam" }
  | { name: "join"; code: string }
  | { name: "unpaired" };

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/");
  switch (parts[0]) {
    case "pc":
      return parts[1]
        ? { name: "pc", root: parts[1], path: parts.slice(2).map(decodeURIComponent).join("/") }
        : { name: "home" };
    case "phone":
      return parts[1] === "files"
        ? { name: "phonefiles", path: parts.slice(2).map(decodeURIComponent).join("/") }
        : { name: "phone" };
    case "files":
      return { name: "files" };
    case "share":
      return { name: "share" };
    case "remote":
      return { name: "remote" };
    case "screen":
      return { name: "screen" };
    case "iphone":
      return { name: "iphone" };
    case "pair":
      return { name: "pair" };
    case "settings":
      return { name: "settings", ...(parts[1] ? { tab: parts[1] } : {}) };
    case "devices":
      return { name: "settings", tab: "appareils" };
    case "camera":
      return { name: "camera" };
    case "webcam":
      return { name: "webcam" };
    case "actions":
      return { name: "actions" };
    case "history":
      return { name: "history" };
    case "player":
      return { name: "player" };
    case "clipboard":
      return { name: "clipboard" };
    case "notifications":
      return { name: "notifications" };
    case "join":
      return { name: "join", code: (parts[1] ?? "").replace(/\D/g, "").slice(0, 6) };
    case "unpaired":
      return { name: "unpaired" };
    default:
      return { name: "home" };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case "pc":
      return `#/pc/${r.root}${r.path ? "/" + r.path.split("/").map(encodeURIComponent).join("/") : ""}`;
    case "home":
      return "#/";
    case "join":
      return `#/join/${r.code}`;
    case "settings":
      return r.tab ? `#/settings/${r.tab}` : "#/settings";
    case "phonefiles":
      return `#/phone/files${r.path ? "/" + r.path.split("/").map(encodeURIComponent).join("/") : ""}`;
    default:
      return `#/${r.name}`;
  }
}

export function go(r: Route): void {
  location.hash = href(r);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => setRoute(parse(location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
