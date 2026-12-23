import type { CSSProperties, ReactNode } from "react";

/**
 * A drawn phone around the mirrored screen: metal edge, black bezel, side buttons, and the top
 * cut-out of the model (notch, Dynamic Island, or the older home-button design).
 * Sizes are in `cqmin` (the frame's short side), so the drawing scales with the window.
 */

export type PhoneStyle = "notch" | "island" | "home" | "android";

/** From the model id UxPlay reports (iPhone11,8 = XR). Unknown → notch, the most common look. */
export function phoneStyle(model?: string | null): PhoneStyle {
  if (model === "android") return "android";
  const m = /^iPhone(\d+),(\d+)$/.exec(model ?? "");
  if (!m) return "notch";
  const [major, minor] = [Number(m[1]), Number(m[2])];
  // SE (2nd gen iPhone12,8, 3rd gen iPhone14,6) and anything before the X: home button.
  if (major < 10 || (major === 10 && ![3, 6].includes(minor)) || (major === 12 && minor === 8) || (major === 14 && minor === 6)) return "home";
  // 14 Pro / Pro Max (iPhone15,2-3) and every model after: Dynamic Island.
  if (major >= 16 || (major === 15 && minor >= 2)) return "island";
  return "notch";
}

const GEO: Record<PhoneStyle, { side: number; end: number; outer: number; screen: number }> = {
  // bezel on the long sides, bezel at the two ends, outer and screen corner radius (all × short side)
  notch: { side: 0.045, end: 0.045, outer: 0.15, screen: 0.11 },
  island: { side: 0.035, end: 0.035, outer: 0.16, screen: 0.13 },
  home: { side: 0.06, end: 0.2, outer: 0.15, screen: 0.0 },
  android: { side: 0.03, end: 0.035, outer: 0.12, screen: 0.09 },
};

type Props = { width: number; height: number; style?: PhoneStyle; fit: CSSProperties; children: ReactNode };

export function PhoneFrame({ width, height, style = "notch", fit, children }: Props) {
  const g = GEO[style];
  const portrait = height >= width;
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  // Frame size in "short side" units.
  const frameShort = 1;
  const screenShort = frameShort - 2 * g.side;
  const frameLong = (screenShort * long) / short + 2 * g.end;
  const aspect = portrait ? `${frameShort} / ${frameLong}` : `${frameLong} / ${frameShort}`;
  const u = (x: number) => `${(x * 100).toFixed(2)}cqmin`;

  // Side buttons, as positions along the long edge (fractions of the frame's long side).
  const buttons: { edge: "a" | "b"; from: number; len: number }[] =
    style === "android"
      ? [
          { edge: "b", from: 0.2, len: 0.13 }, // volume
          { edge: "b", from: 0.37, len: 0.07 }, // power
        ]
      : [
          { edge: "a", from: 0.17, len: 0.04 }, // silent switch
          { edge: "a", from: 0.25, len: 0.085 }, // volume up
          { edge: "a", from: 0.355, len: 0.085 }, // volume down
          { edge: "b", from: 0.27, len: 0.13 }, // side button
        ];
  // In landscape the phone is turned to the left: its top (cut-out) is on the left,
  // its left edge (volume) at the bottom, its right edge (side button) on top.
  const buttonStyle = (b: (typeof buttons)[number]): CSSProperties => {
    const along = `${(b.from * 100).toFixed(1)}%`;
    const size = `${(b.len * 100).toFixed(1)}%`;
    const thick = u(0.012);
    const out = u(-0.011);
    if (portrait) return { top: along, height: size, width: thick, [b.edge === "a" ? "left" : "right"]: out };
    return { left: along, width: size, height: thick, [b.edge === "a" ? "bottom" : "top"]: out };
  };

  const cutout = (): CSSProperties | null => {
    // The camera hole is not in the same place on every Android phone: none is drawn over the picture.
    if (style === "home" || style === "android") return null;
    if (style === "notch") {
      const w = 0.5, h = 0.075;
      return portrait
        ? { top: u(g.end), left: "50%", width: u(w), height: u(h), transform: "translateX(-50%)", borderRadius: `0 0 ${u(0.045)} ${u(0.045)}` }
        : { left: u(g.end), top: "50%", height: u(w), width: u(h), transform: "translateY(-50%)", borderRadius: `0 ${u(0.045)} ${u(0.045)} 0` };
    }
    const w = 0.32, h = 0.095, gap = 0.028;
    return portrait
      ? { top: u(g.end + gap), left: "50%", width: u(w), height: u(h), transform: "translateX(-50%)", borderRadius: u(h / 2) }
      : { left: u(g.end + gap), top: "50%", height: u(w), width: u(h), transform: "translateY(-50%)", borderRadius: u(h / 2) };
  };
  const cut = cutout();

  return (
    <div className="relative" style={{ ...fit, aspectRatio: aspect, containerType: "size" }}>
      {/* metal edge */}
      <div
        className="absolute inset-0 shadow-[0_34px_44px_-18px_rgb(11_16_32/0.5)]"
        style={{
          borderRadius: u(g.outer),
          background: "linear-gradient(135deg, #e3e5ea 0%, #8d9098 20%, #cfd2d8 48%, #7c7f87 78%, #d9dbe0 100%)",
        }}
      />
      {/* side buttons */}
      {buttons.map((b, i) => (
        <div
          key={i}
          className="absolute rounded-sm"
          style={{ ...buttonStyle(b), background: "linear-gradient(90deg, #7c7f87, #c4c7ce, #7c7f87)" }}
        />
      ))}
      {/* black bezel */}
      <div className="absolute bg-black" style={{ inset: u(0.009), borderRadius: u(g.outer - 0.009) }} />
      {/* screen */}
      <div
        className="absolute overflow-hidden bg-black"
        style={
          portrait
            ? { left: u(g.side), right: u(g.side), top: u(g.end), bottom: u(g.end), borderRadius: u(g.screen) }
            : { top: u(g.side), bottom: u(g.side), left: u(g.end), right: u(g.end), borderRadius: u(g.screen) }
        }
      >
        {children}
      </div>
      {cut && <div className="absolute bg-black" style={cut} />}
      {/* home button (SE and older) */}
      {style === "home" && (
        <div
          className="absolute rounded-full ring-2 ring-neutral-700"
          style={
            portrait
              ? { bottom: u(g.end / 2), left: "50%", width: u(0.13), height: u(0.13), transform: "translate(-50%, 50%)" }
              : { right: u(g.end / 2), top: "50%", width: u(0.13), height: u(0.13), transform: "translate(50%, -50%)" }
          }
        />
      )}
      {/* speaker slit (home-button models) */}
      {style === "home" && (
        <div
          className="absolute rounded-full bg-neutral-800"
          style={
            portrait
              ? { top: u(g.end / 2), left: "50%", width: u(0.16), height: u(0.018), transform: "translate(-50%, -50%)" }
              : { left: u(g.end / 2), top: "50%", height: u(0.16), width: u(0.018), transform: "translate(-50%, -50%)" }
          }
        />
      )}
    </div>
  );
}
