"use client";

import { useState } from "react";
import type { WebText } from "@/content/web";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const systems = ["iphone", "android", "windows"] as const;
const here = () => (/iPhone|iPad/.test(navigator.userAgent) ? "iphone" : /Windows/.test(navigator.userAgent) ? "windows" : "android");

/** Un site ne peut pas créer un réseau lui-même : on montre comment le faire avec un téléphone ou un PC. */
export function NetworkHelp({ t, button = false }: { t: WebText; button?: boolean }) {
  const [tab, setTab] = useState<string>("iphone");
  const [win, setWin] = useState(false);
  const n = t.net;
  return (
    <Dialog onOpenChange={(open) => { if (open) { setTab(here()); setWin(here() === "windows"); } }}>
      {button ? (
        <DialogTrigger className="btn-secondary h-12 px-5 text-[15px] font-semibold">{n.create}</DialogTrigger>
      ) : (
        <p className="mt-8 text-[15px] text-muted">
          {n.ask}{" "}
          <DialogTrigger className="rounded font-semibold text-brand underline-offset-4 hover:underline">{n.create}</DialogTrigger>
        </p>
      )}
      <DialogContent closeLabel={n.close} className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto rounded-[24px] border-0 bg-white p-7 sm:max-w-[480px]">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-[24px] leading-tight tracking-[-0.02em]">{n.title}</DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed text-muted">{n.lead}</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab} className="gap-5">
          <TabsList className="!h-12 w-full rounded-[14px] bg-sunken p-1">
            {systems.map((s) => <TabsTrigger key={s} value={s} className="rounded-[11px] text-[14px] font-semibold data-[state=active]:bg-white">{n[s].name}</TabsTrigger>)}
          </TabsList>
          {systems.map((s) => (
            <TabsContent key={s} value={s}>
              <ol className="grid gap-3">
                {[...n[s].steps, n.last].map((step, i) => (
                  <li key={step} className="flex gap-3 text-[15px] leading-relaxed">
                    <span aria-hidden="true" className="mt-px flex size-6 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[13px] font-bold text-brand">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              {s === "windows" && win && <a href="ms-settings:network-mobilehotspot" className="btn-primary mt-5 inline-flex h-12 items-center px-5 text-[15px] font-semibold">{n.open}</a>}
            </TabsContent>
          ))}
        </Tabs>
        <p className="text-[14px] leading-relaxed text-muted">{n.note}</p>
      </DialogContent>
    </Dialog>
  );
}
