export type Point = { b: string; t: string };
export type Tab = { key: string; label: string; caption: string };

export type FeatureId = "pilot" | "files" | "remote" | "screen" | "webcam";

export type Feature = {
  id: FeatureId;
  eyebrow: string;
  title: string;
  lead: string;
  tabs: Tab[];
  points: Point[];
};

export type Dict = {
  lang: "fr" | "en";
  meta: { title: string; description: string };
  nav: { features: string; iphone: string; faq: string; download: string; github: string; githubLabel: string; other: string; otherHref: string; otherLabel: string };
  download: { windows: string; playTop: string; play: string; iphone: string; req: string; reqWebcam: string; get: string; web: string; webNote: string; href: string };
  dl: {
    meta: { title: string; description: string };
    eyebrow: string; title: string; lead: string; soon: string; back: string;
    platforms: { id: "windows" | "macos" | "linux" | "android"; name: string; detail: string; cta: string }[];
    webTitle: string; webLead: string; webCta: string;
    compareTitle: string; colWeb: string; colApp: string; rows: { label: string; web: boolean }[];
  };
  hero: { title: string; lead: string; hintDrag: string; hintTap: string; phoneLabel: string; pcLabel: string };
  demo: {
    pcTitle: string;
    files: { name: string; meta: string }[];
    keys: string[];
    sending: string;
    received: string;
    tv: string;
    second: string;
    mirror: string;
    camera: string;
    callApp: string;
    you: string;
    live: string;
  };
  features: Feature[];
  remoteCards: { icon: string; title: string; text: string; shot: string }[];
  privacy: { title: string; lead: string; localTitle: string; local: Point[]; choiceTitle: string; choice: Point[]; note: string };
  specs: { eyebrow: string; title: string; lead: string; items: { k: string; v: string; art: string; dark?: boolean; wide?: boolean }[] };
  more: { eyebrow: string; title: string; lead: string; battery: { title: string; body: string }; art: { song: string; artist: string; share: string; dictation: string; copied: string; onPc: string; onPhone: string; actions: string[]; paste: string; notifs: string[] }; cards: { icon: string; title: string; text: string; shot?: string; dark?: boolean; wide?: boolean }[] };
  iphone: {
    eyebrow: string;
    title: string;
    lead: string;
    stepsTitle: string;
    steps: Point[];
    plusTitle: string;
    plus: Point[];
    minusTitle: string;
    minus: string;
    shotAlt: string;
  };
  faq: { title: string; lead: string; contact: string; items: { q: string; a: string }[] };
  footer: {
    tagline: string;
    cols: { title: string; links: { label: string; href: string; soon?: boolean }[] }[];
    made: string;
    rights: string;
    lang: string;
  };
  final: { title: string; lead: string };
  shots: {
    desktop: string; mac: string; remote: string; remoteLand: string; slides: string; photos: string; videos: string; gallery: string;
    camera: string; call: string; actions: string; player: string; clipboard: string; notifs: string; pcHome: string; home: string;
  };
};
