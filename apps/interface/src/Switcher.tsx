import { AppWindow, Check, ChevronDown, Globe, Settings as Gear } from "lucide-react";
import type { Device, DeviceLink, PhoneStatus } from "./api";
import { BatteryBadge } from "./BatteryBadge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** What the PC shows when a device reached by its browser is picked: it is here, but the app is not answering. */
export function browserStatus(d: Device, link: DeviceLink): PhoneStatus {
  return { connected: false, browser: true, name: d.name, model: d.model, deviceId: link.id };
}

/** The device picked, else the phone connected first, else a browser that is here. */
export function pick(devices: Device[], phone: PhoneStatus, picked: string | null): PhoneStatus {
  const phones = phone.phones ?? [];
  const app = phones.find((p) => p.deviceId === picked);
  const here = devices.flatMap((d) => d.links.filter((l) => l.browser && l.live).map((l) => ({ d, l })));
  const web = app ? undefined : here.find((x) => x.l.id === picked);
  if (web) return browserStatus(web.d, web.l);
  const p = app ?? [...phones].sort((a, b) => a.connectedAt - b.connectedAt)[0];
  if (p) return { ...phone, name: p.name, model: p.model, deviceId: p.deviceId, battery: p.battery };
  return here[0] ? browserStatus(here[0].d, here[0].l) : phone;
}

/** PC, top bar: every device that is here, by its app or its browser, and the way from one to another. */
export function Switcher({ phone, devices, onPick }: { phone: PhoneStatus; devices: Device[]; onPick: (id: string) => void }) {
  const phones = phone.phones ?? [];
  const here = devices.filter((d) => d.links.some((l) => l.live));
  const away = devices.filter((d) => !here.includes(d));
  if (!devices.length) return null;
  const on = phone.connected || phone.browser;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="dock flex h-10 min-w-0 items-center gap-2 rounded-2xl pr-2.5 pl-3.5 text-sm font-semibold" aria-label={`Appareil affiché : ${on ? phone.name : "aucun"}. En choisir un autre`}>
        <span className={`size-2 shrink-0 rounded-full ${on ? "bg-emerald-500" : "bg-faint/60"}`} aria-hidden="true" />
        <span className="max-w-44 truncate">{on ? phone.name ?? "Téléphone" : "Aucun appareil connecté"}</span>
        {phone.browser ? <Globe className="size-4 text-muted-foreground" aria-label="par le navigateur" /> : <BatteryBadge battery={phone.battery} className="text-fg/80" />}
        <ChevronDown className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 rounded-xl">
        {here.map((d, i) => (
          <div key={d.id}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="truncate">{d.name}</DropdownMenuLabel>
            {d.links.filter((l) => l.live).map((l) => {
              const I = l.browser ? Globe : AppWindow;
              return (
                <DropdownMenuItem key={l.id} onSelect={() => onPick(l.id)} className="h-10 rounded-lg">
                  <I className="size-4" />
                  <span className="min-w-0 flex-1">{l.browser ? "Navigateur" : "App Dualo"}</span>
                  {!l.browser && <BatteryBadge battery={phones.find((p) => p.deviceId === l.id)?.battery} />}
                  <Check className={on && l.id === phone.deviceId ? "size-4 text-brand" : "size-4 opacity-0"} aria-hidden={l.id !== phone.deviceId} />
                </DropdownMenuItem>
              );
            })}
          </div>
        ))}
        {away.length > 0 && (
          <>
            {here.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs text-muted-foreground">Pas connectés</DropdownMenuLabel>
            {away.map((d) => (
              <DropdownMenuItem key={d.id} disabled className="rounded-lg"><span className="truncate">{d.name}</span></DropdownMenuItem>
            ))}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => (location.hash = "#/settings/appareils")} className="h-10 rounded-lg">
          <Gear className="size-4" /> Gérer les appareils
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
