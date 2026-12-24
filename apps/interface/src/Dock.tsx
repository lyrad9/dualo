import { toast } from "sonner";
import { api, type PhoneStatus } from "./api";
import { DockIcon, type DockIconName } from "./DockIcon";
import type { Route } from "./router";

type Item = { icon: DockIconName; label: string; to?: string; routes?: Route["name"][]; run?: () => void; off?: boolean; badge?: number };

/** The bar at the bottom: on the PC, what can be done with the phone; on the phone, what can be done with the PC. */
export function Dock({ route, local, phone, unread }: { route: Route; local: boolean; phone: PhoneStatus; unread: number }) {
  const ring = () =>
    api
      .ringPhone(phone.deviceId)
      .then(() => toast.success(`${phone.name ?? "Le téléphone"} sonne`))
      .catch((e) => toast.error((e as Error).message));

  const items: Item[] = local
    ? [
        { icon: "screen", label: "Écran", to: "#/", routes: ["home", "iphone"] },
        { icon: "photos", label: "Photos", to: "#/phone", routes: ["phone"] },
        { icon: "files", label: "Fichiers", to: "#/files", routes: ["files", "pc", "phonefiles", "history"] },
        { icon: "webcam", label: "Webcam", to: "#/webcam", routes: ["webcam"] },
        { icon: "actions", label: "Commandes", to: "#/actions", routes: ["actions", "player", "clipboard"] },
        { icon: "notifs", label: "Notifs", to: "#/notifications", routes: ["notifications"], badge: unread },
        { icon: "ring", label: "Sonner", run: ring, off: !phone.connected },
        { icon: "settings", label: "Réglages", to: "#/settings", routes: ["settings", "devices"] },
      ]
    : [
        { icon: "pilot", label: "Piloter", to: "#/", routes: ["home", "remote"] },
        { icon: "files", label: "Fichiers", to: "#/files", routes: ["files", "pc", "phone", "phonefiles", "history"] },
        { icon: "actions", label: "Commandes", to: "#/actions", routes: ["actions", "player"] },
        { icon: "share", label: "Partager", to: "#/share", routes: ["share", "clipboard", "camera"] },
      ];

  return (
    <nav
      aria-label="Navigation"
      className={`dock ${local ? "" : "solid"} fixed z-40 flex gap-1 rounded-[26px] p-2 ${
        local
          ? "inset-x-2 bottom-2 md:inset-x-auto md:bottom-5 md:left-1/2 md:-translate-x-1/2"
          : "inset-x-2.5 bottom-[max(10px,var(--safe-b))] md:inset-x-auto md:left-1/2 md:w-[440px] md:-translate-x-1/2"
      }`}
    >
      {items.map((i) => {
        const on = !!i.routes?.includes(route.name);
        const cls = `relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[18px] text-[11.5px] font-semibold transition-colors active:scale-[0.97] md:h-16 ${
          local ? "md:w-[86px] md:flex-none md:text-xs" : ""
        } ${on ? "bg-brand text-white" : "text-fg/80 hover:bg-fg/[0.06] hover:text-fg"} disabled:pointer-events-none disabled:opacity-40`;
        const inside = (
          <>
            <DockIcon name={i.icon} on={on} className="size-[25px] md:size-7" />
            <span className={local ? "hidden max-w-full truncate sm:block" : "max-w-full truncate"}>{i.label}</span>
            {!!i.badge && (
              <span className={`absolute top-1.5 left-1/2 ml-1.5 min-w-[18px] rounded-full px-1 text-center text-[11px] leading-[18px] tabular-nums ${on ? "bg-white text-brand" : "bg-brand text-white"}`}>
                {i.badge > 9 ? "9+" : i.badge}
              </span>
            )}
          </>
        );
        return i.to ? (
          <a key={i.label} href={i.to} aria-current={on ? "page" : undefined} aria-label={i.badge ? `${i.label}, ${i.badge} non lues` : i.label} className={cls}>
            {inside}
          </a>
        ) : (
          <button key={i.label} onClick={i.run} disabled={i.off} aria-label={i.label} className={cls}>
            {inside}
          </button>
        );
      })}
    </nav>
  );
}
