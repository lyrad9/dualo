"use client";

import type { Dict, FeatureId } from "@/content/types";
import { AndroidPhone, Cursor, Laptop, Phone, Screen, Toast, Tv } from "./devices";
import { CallScreen, Finger, Tour, VideoPlayer } from "./scenes";
import { KeysDemo } from "./Keys";
import { SlidesDemo } from "./Slides";

type P = [number, number];

/* Vignettes de l'explorateur Dualo sur le bureau macOS (en % de l'écran du MacBook). */
const THUMBS: P[] = [
  [27.8, 39.7],
  [38.8, 39.7],
  [16.8, 61.9],
  [49.7, 39.7],
  [27.8, 61.9],
];
/* Où l'écran du Mac s'affiche dans les captures du pilotage, et sur une TV 16:9 (bandes noires). */
const onPortrait = (pts: P[]): P[] => pts.map(([x, y]) => [x, 13.04 + y * 0.2975]);
const onTv = (pts: P[]): P[] => pts.map(([x, y]) => [6.55 + x * 0.869, y]);
const FINGER_PAD: P[] = [
  [55, 54],
  [68, 57],
  [30, 68],
  [78, 54],
  [42, 68],
];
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

  if (id === "pilot" && tab === "keys") return <KeysDemo d={d} />;

  if (id === "pilot" && tab === "slides") return <SlidesDemo d={d} />;

  if (id === "files" && tab === "browse")
    return (
      <>
        <Laptop className="absolute bottom-[7%] left-[3%] w-[64%]">
          <Screen src="/screens/mac-photos.webp" alt={s.mac} />
        </Laptop>
        <Phone className="absolute bottom-[4%] right-[5%] w-[22%]">
          <Screen src="/screens/p-photos.webp" alt={s.photos} pos="top" />
        </Phone>
      </>
    );

  if (id === "files" && tab === "play")
    return (
      <>
        <Phone className="absolute bottom-[4%] left-[6%] w-[22%]">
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
        <Phone className="absolute bottom-[4%] right-[5%] w-[22%]">
          <Screen src="/screens/p-share.webp" alt={s.share} pos="top" />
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

  if (id === "mirror")
    return (
      <>
        <Laptop className="absolute bottom-[7%] left-[3%] w-[66%]">
          <Screen src={`/screens/mac-mirror-${tab}.webp`} alt={tab === "android" ? s.mirrorAndroid : s.mirrorIphone} />
        </Laptop>
        {tab === "android" ? (
          <AndroidPhone className="absolute bottom-[5%] right-[6%] w-[20%]">
            <Screen src="/screens/tel-android.webp" alt="" />
          </AndroidPhone>
        ) : (
          <Phone className="absolute bottom-[5%] right-[6%] w-[20.5%]">
            <Screen src="/screens/tel-iphone.webp" alt="" />
          </Phone>
        )}
      </>
    );

  // webcam, en visio
  return (
    <>
      <Laptop className="absolute bottom-[7%] left-[3%] w-[64%]">
        <CallScreen title={d.demo.callApp} camera={d.demo.camera} />
      </Laptop>
      <Phone className="absolute bottom-[4%] right-[5%] w-[22%]">
        <Screen src="/screens/p-camera.webp" alt={s.camera} pos="top" />
      </Phone>
    </>
  );
}
