"use client";

import type { Dict, FeatureId } from "@/content/types";
import { Cursor, Laptop, Phone, Screen, Toast, Tv } from "./devices";
import { CallScreen, Finger, Laser, Tour, VideoPlayer } from "./scenes";

type P = [number, number];

/* Vignettes de l'explorateur Dualo sur le bureau macOS (en % de l'écran du MacBook). */
const THUMBS: P[] = [
  [51.8, 32],
  [62.4, 32],
  [30.6, 53.3],
  [73, 32],
  [41.3, 53.3],
];
/* Où l'écran du Mac s'affiche dans les captures du pilotage, et sur une TV 16:9 (bandes noires). */
const onPortrait = (pts: P[]): P[] => pts.map(([x, y]) => [x, 34.74 + y * 0.2977]);
const onLandscape = (pts: P[]): P[] => pts.map(([x, y]) => [14.42 + x * 0.7117, y]);
const onTv = (pts: P[]): P[] => pts.map(([x, y]) => [6.55 + x * 0.869, y]);
const FINGER_PAD: P[] = [
  [55, 76],
  [68, 78],
  [30, 86],
  [78, 76],
  [42, 86],
];
/* Pointeur laser sur la diapositive (16:9, centrée en hauteur dans l'écran du Mac). */
const LASER: P[] = (
  [
    [8, 62],
    [21, 62],
    [33, 62],
    [14, 38],
    [70, 45],
  ] as P[]
).map(([x, y]) => [x, (61 + y * 8.1) / 9.32]);

/** Une scène réelle par onglet : vraies captures de Dualo, vrais appareils. */
export function FeatureDemo({ d, id, tab }: { d: Dict; id: FeatureId; tab: string }) {
  const s = d.shots;
  const pcCursor = (pts: P[]) => (
    <Tour points={pts} duration={9000}>
      <Cursor className="!static" />
    </Tour>
  );

  if (id === "pilot" && tab === "pad")
    return (
      <>
        <Laptop className="absolute bottom-[7%] left-[5%] w-[66%]">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} />
          {pcCursor(THUMBS)}
        </Laptop>
        <Phone className="absolute bottom-[5%] right-[9%] w-[17%]">
          <Screen src="/screens/p-remote.webp" alt={s.remote} pos="top" />
          <Tour points={onPortrait(THUMBS)} duration={9000}>
            <Cursor className="!static !w-[5cqw] !min-w-0" />
          </Tour>
          <Tour points={FINGER_PAD} duration={9000}>
            <Finger size="w-[18cqw]" />
          </Tour>
        </Phone>
      </>
    );

  if (id === "pilot" && tab === "keys")
    return (
      <>
        <Laptop className="absolute bottom-[26%] left-[6%] w-[50%] opacity-95">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} />
          {pcCursor(THUMBS)}
        </Laptop>
        <Phone landscape className="absolute bottom-[6%] right-[6%] w-[58%]">
          <Screen src="/screens/p-remote-land.webp" alt={s.remoteLand} />
          <Tour points={onLandscape(THUMBS)} duration={9000}>
            <Cursor className="!static !w-[1.8cqw] !min-w-0" />
          </Tour>
        </Phone>
      </>
    );

  if (id === "pilot" && tab === "slides")
    return (
      <>
        <Laptop className="absolute bottom-[26%] left-[6%] w-[50%]">
          <Screen src="/screens/mac-slides.webp" alt={s.slides} />
          <Tour points={LASER} duration={8000}>
            <Laser />
          </Tour>
        </Laptop>
        <Phone landscape className="absolute bottom-[6%] right-[6%] w-[58%]">
          <Screen src="/screens/p-remote-slides.webp" alt={s.slides} />
          <Tour points={onLandscape(LASER)} duration={8000}>
            <Finger size="w-[6cqw]" />
          </Tour>
        </Phone>
      </>
    );

  if (id === "files" && tab === "browse")
    return (
      <>
        <Laptop className="absolute bottom-[7%] left-[3%] w-[64%]">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} />
        </Laptop>
        <Phone status="light" tabs className="absolute bottom-[4%] right-[5%] w-[22%]">
          <Screen src="/screens/p-photos.webp" alt={s.photos} pos="top" />
        </Phone>
      </>
    );

  if (id === "files" && tab === "play")
    return (
      <>
        <Phone status="light" tabs className="absolute bottom-[4%] left-[6%] w-[22%]">
          <Screen src="/screens/p-videos.webp" alt={s.videos} pos="top" />
        </Phone>
        <Phone landscape className="absolute bottom-[14%] right-[6%] w-[60%]">
          <VideoPlayer src="/photos/stage.jpg" title="Concert du 14 juin.mp4" />
        </Phone>
      </>
    );

  if (id === "files" && tab === "send")
    return (
      <>
        <Laptop className="absolute bottom-[7%] left-[3%] w-[64%]">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} />
          <div className="animate-[toast_6s_var(--ease-out-soft)_infinite]">
            <Toast title={d.demo.received} body="Plage de Grand-Bassam.jpg" img="/photos/beach.jpg" />
          </div>
        </Laptop>
        <Phone status="light" tabs className="absolute bottom-[4%] right-[5%] w-[22%]">
          <Screen src="/screens/p-gallery.webp" alt={s.gallery} pos="top" />
        </Phone>
      </>
    );

  if (id === "screen" && tab === "mirror")
    return (
      <>
        <Laptop className="absolute bottom-[8%] left-[3%] w-[44%]">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} />
          {pcCursor(THUMBS)}
        </Laptop>
        <Tv className="absolute bottom-[8%] right-[3%] w-[50%]">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} className="!object-contain" />
          {pcCursor(onTv(THUMBS))}
        </Tv>
      </>
    );

  if (id === "screen" && tab === "second")
    return (
      <>
        <Laptop className="absolute bottom-[8%] left-[3%] w-[44%]">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} />
        </Laptop>
        <Tv className="absolute bottom-[8%] right-[3%] w-[50%]">
          <Screen src="/screens/desktop-slides.webp" alt={s.slides} />
        </Tv>
      </>
    );

  if (id === "screen" && tab === "tv")
    return (
      <Tv className="absolute bottom-[7%] left-1/2 w-[64%] -translate-x-1/2">
        <Screen src="/screens/tv-join.webp" alt={d.demo.tv} />
      </Tv>
    );

  if (id === "webcam" && tab === "call")
    return (
      <>
        <Laptop className="absolute bottom-[7%] left-[3%] w-[64%]">
          <CallScreen title={d.demo.callApp} camera={d.demo.camera} />
        </Laptop>
        <Phone status="light" tabs className="absolute bottom-[4%] right-[5%] w-[22%]">
          <Screen src="/screens/p-camera.webp" alt={s.camera} pos="top" />
        </Phone>
      </>
    );

  // webcam / phone
  return (
    <>
      <Laptop className="absolute bottom-[20%] left-[4%] w-[52%] opacity-95">
        <CallScreen title={d.demo.callApp} camera={d.demo.camera} />
      </Laptop>
      <Phone status="light" tabs className="absolute bottom-[3%] right-[12%] w-[24%]">
        <Screen src="/screens/p-camera.webp" alt={s.camera} pos="top" />
      </Phone>
    </>
  );
}
