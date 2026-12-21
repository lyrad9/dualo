import * as Battery from "expo-battery";

/**
 * The iPhone's battery, sent to the PC (shown in Dualo, with an alert when it gets low).
 * iOS only tells an app while it is open, like the rest of the connection.
 */

type Send = (msg: unknown) => void;
let sub: { remove(): void }[] = [];

export async function startBattery(send: Send): Promise<void> {
  stopBattery();
  const push = async () => {
    try {
      const [level, state, low] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync(), Battery.isLowPowerModeEnabledAsync()]);
      if (level < 0) return; // simulator / unknown
      send({
        type: "battery",
        level: Math.round(level * 100),
        charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
        lowPower: low,
      });
    } catch {
      /* not available */
    }
  };
  await push();
  sub = [
    Battery.addBatteryLevelListener(() => void push()),
    Battery.addBatteryStateListener(() => void push()),
    Battery.addLowPowerModeListener(() => void push()),
  ];
}

export function stopBattery(): void {
  sub.forEach((s) => s.remove());
  sub = [];
}
