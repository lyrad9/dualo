import { Battery, BatteryCharging, BatteryLow, BatteryMedium, BatteryFull } from "lucide-react";
import type { Battery as B } from "./api";

/** The iPhone's battery, as a small icon + percentage. */
export function BatteryBadge({ battery, className = "" }: { battery?: B; className?: string }) {
  if (!battery) return null;
  const { level, charging, lowPower } = battery;
  const Icon = charging ? BatteryCharging : level <= 15 ? BatteryLow : level < 50 ? BatteryMedium : level < 90 ? Battery : BatteryFull;
  const tone = charging ? "text-emerald-600 dark:text-emerald-400" : level <= 15 ? "text-red-600 dark:text-red-400" : lowPower ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground";
  return (
    <span className={`inline-flex items-center gap-1 text-xs tabular-nums ${tone} ${className}`} title={`${level} %${charging ? " · en charge" : ""}${lowPower ? " · mode économie d'énergie" : ""}`}>
      <Icon className="size-4" />
      {level} %
    </span>
  );
}
