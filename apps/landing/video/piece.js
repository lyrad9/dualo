/* « Comment ça marche ? » : une seule caméra, un PC, un téléphone. 28 s (Android) ou 34 s (iPhone), 120 BPM.
 * Tout est une fonction de t. Les écrans sont de vraies captures de Dualo (img/).
 * PHONE = "android" (l'app) ou "iphone" (appareil photo, Safari, écran d'accueil). */
const { ease, spring, range, lerp, clamp, hash, text, roundRect, TAU } = Motion;
const IOS = PHONE === "iphone";
const W = 1920, H = 1080, C = { blue: "#2E5BFF", aqua: "#14D9C4", ink: "#0B1020" };
const FONT = '"Segoe UI Variable Text", "Segoe UI", -apple-system, sans-serif';
const io = ease.inOutCubic, move = (t, a, b, f = io) => f(range(t, a, b));
/** Pose rapide avec un léger dépassement (Pixa : 0,2 à 0,4 s). */
const pop = (t, at) => spring(t - at, 1.9, 0.62);

/* ---------- le monde : PC à gauche, téléphone à droite ---------- */
const LAP = { x: 180, y: 118, w: 1240, h: 1240 * 1429 / 2200 };
const SCR = { x: LAP.x + LAP.w * 0.09294, y: LAP.y + LAP.h * 0.09478, k: LAP.w * 0.81356 / 1440 }; // écran de 1440 × 932
const inPC = (x, y) => [SCR.x + x * SCR.k, SCR.y + y * SCR.k];
/** Un point de la page de Dualo (1368 × 857), placée dans sa fenêtre sur le bureau. */
const PG = 1140 / 1368, onPage = (x, y) => [150 + x * PG, 92 + y * PG];

/* ---------- les instants ---------- */
const T = {
  qr: 0.25, phoneIn: 2.0, aim: 3.5, lock: 4.5, tapLink: 5.35, dot: IOS ? 6.45 : 6.35, wait: IOS ? 6.0 : 4.95,
  leave: IOS ? 5.75 : 5.35, dialog: 7.1, click: 9.15, linked: 9.75, tour: IOS ? 20.3 : 14.3,
  // le pilotage est désactivé par défaut : le téléphone demande, la fenêtre s'ouvre sur le PC, on clique, l'écran arrive
  ask: IOS ? 17.15 : 10.95, pilot: IOS ? 17.7 : 11.5, yes: IOS ? 18.95 : 12.75, live: IOS ? 19.1 : 12.9,
};
if (IOS) Object.assign(T, { remote: 10.95, toPhone: 11.3, share: 12.45, add: 13.75, close: 14.35, drop: 14.95, open: 16.0, back: 16.25 });
else Object.assign(T, { remote: 9.95 });
/** La visite de l'app : un onglet sur le PC, un onglet sur le téléphone, chacun son tour. x = centre de l'onglet. */
const STEP = 1.65; // la durée totale doit tomber sur un nombre pair de secondes
const TOUR = [["pc", "tphotos", 459], ["ph", "pfiles", 155], ["pc", "twebcam", 639], ["ph", "pactions", 247], ["pc", "tfiles", 549], ["ph", "pshare", 340], ["pc", "tactions", 729]]
  .map(([side, page, x], i) => ({ side, page, x, at: T.tour + i * STEP }));
const Z = T.tour + TOUR.length * STEP - 17.85; // décalage de la fin (logo et boucle) par rapport au premier montage
const END = 20 + Z; T.out = 17.85 + Z;

/* ---------- caméra : [instant, centre x, centre y, zoom], chaque trajet entre deux poses ---------- */
const QR = inPC(...onPage(684, 346)), DLG = inPC(...onPage(684, 430));
const SHOTS = [
  [0, 800, 520, 1.22], [2.1, 800, 520, 1.22],
  [3.3, 800, 535, 1.27], [T.leave, 806, 537, 1.31],
  [7.2, DLG[0], DLG[1] - 4, 2.5], [9.45, DLG[0] + 12, DLG[1] + 4, 2.62],
  [10.8, 985, 552, 1.1],
  ...(IOS
    ? [[11.4, 985, 552, 1.1], [12.2, 1400, 610, 1.5], [15.9, 1402, 604, 1.54], [17.1, 985, 552, 1.1]]
    : [[11.1, 985, 552, 1.1]]),
  [T.ask + 0.25, 985, 552, 1.1], [T.pilot + 0.45, DLG[0], DLG[1], 2.1], [T.yes + 0.2, DLG[0] + 6, DLG[1], 2.17],
  // pendant la visite, la caméra se penche vers l'appareil qui change d'onglet
  ...TOUR.flatMap(({ side, at }, i) => i === 0 ? [[at - 0.2, 915, 541, 1.18]] : (side === "pc" ? [[at - 0.6, 0], [at + 0.15, 915, 541, 1.18]] : [[at - 0.6, 0], [at + 0.15, 1085, 562, 1.27]])),
  [T.out, 0], [18.8 + Z, 960, 540, 1], [19.0 + Z, 960, 540, 1], [19.4 + Z, 800, 520, 1.2], [END, 800, 520, 1.22],
];
SHOTS.forEach((s, i) => { if (s.length === 2) s.splice(1, 1, ...SHOTS[i - 1].slice(1)); }); // [t, 0] : on garde la pose d'avant
function camera(t) {
  let i = SHOTS.findIndex((s) => s[0] > t);
  if (i < 0) i = SHOTS.length - 1;
  const a = SHOTS[Math.max(0, i - 1)], b = SHOTS[i];
  // un vrai trajet accélère et freine ; une dérive de pose (peu d'écart) reste à vitesse constante
  const drift = Math.abs(a[3] - b[3]) < 0.13 && Math.hypot(a[1] - b[1], a[2] - b[2]) < 30;
  const k = drift ? range(t, a[0], b[0]) : ease.inOutCubic(range(t, a[0], b[0]));
  return { x: lerp(a[1], b[1], k), y: lerp(a[2], b[2], k), z: Math.exp(lerp(Math.log(a[3]), Math.log(b[3]), k)) };
}

/* ---------- la souris du PC (dans le bureau de 1440 × 932) ---------- */
const BTN = onPage(844, 547), YES = onPage(816, 502), TAB = (x) => onPage(x, 799);
const away = (x) => onPage(x + 70, 610);
const PATH = [[7.9, 1010, 800], [8.85, ...BTN], [9.6, ...BTN], [T.pilot + 0.1, 1010, 760], [T.yes - 0.2, ...YES],
  ...TOUR.filter((s) => s.side === "pc").flatMap(({ at, x }, i, all) => {
    const [a, b] = TAB(x), first = i === 0, last = i === all.length - 1;
    // la main descend sur l'onglet, clique, puis dégage la barre avant que ce soit au tour du téléphone
    return [first ? [T.yes + 0.45, ...YES] : [at - 0.75, ...away(all[i - 1].x)], [at - 0.13, a, b], [at + 0.3, a, b], [at + 0.95, ...away(x)], ...(last ? [[END, ...away(x)]] : [])];
  })];
function mouse(t) {
  let i = PATH.findIndex((p) => p[0] > t);
  if (i < 0) return PATH.at(-1).slice(1);
  if (i === 0) return PATH[0].slice(1);
  const a = PATH[i - 1], b = PATH[i], k = ease.inOutCubic(range(t, a[0], b[0])), d = Math.hypot(b[1] - a[1], b[2] - a[2]);
  const nx = -(b[2] - a[2]) / (d || 1), ny = (b[1] - a[1]) / (d || 1), bow = Math.sin(k * Math.PI) * d * 0.09; // la main fait un arc
  return [lerp(a[1], b[1], k) + nx * bow, lerp(a[2], b[2], k) + ny * bow];
}
const CLICKS = [T.click, T.yes, ...TOUR.filter((s) => s.side === "pc").map((s) => s.at)];
const press = (t) => Math.max(0, ...CLICKS.map((c) => (t < c ? range(t, c - 0.09, c) : 1 - range(t, c + 0.04, c + 0.2))));

/* ---------- l'écran du PC, dessiné une fois par image puis repris partout ---------- */
const SS = 1.9, pcCanvas = document.createElement("canvas");
pcCanvas.width = 1440 * SS; pcCanvas.height = 932 * SS;
const pcx = pcCanvas.getContext("2d");
function crop(c, img, x, y, w, h) { const k = img.width / 1368; c.drawImage(img, x * k, y * k, w * k, h * k, x, y, w, h); }

function paintPC(t, img, cursor) {
  const c = pcx;
  c.setTransform(SS, 0, 0, SS, 0, 0);
  c.drawImage(img.desktop, 0, 0, 1440, 932);
  c.save();
  c.beginPath(); c.moveTo(150, 92); c.lineTo(1290, 92); c.lineTo(1290, 794); c.arcTo(1290, 806, 1278, 806, 12); c.lineTo(162, 806); c.arcTo(150, 806, 150, 794, 12); c.closePath(); c.clip();
  c.translate(150, 92); c.scale(PG, PG);
  const linked = move(t, T.linked, T.linked + 0.7, ease.inOutCubic), again = t > 19 + Z ? 1 : 0;
  /** La nouvelle page s'ouvre en rond depuis l'endroit du clic : jamais deux pages en transparence. */
  const iris = (im, k, x, y) => { if (k <= 0) return; c.save(); c.beginPath(); c.arc(x, y, 1500 * k, 0, TAU); c.clip(); c.drawImage(im, 0, 0, 1368, 857); c.restore(); if (k < 1) { c.save(); c.globalAlpha = 0.55 * (1 - k); c.strokeStyle = "#fff"; c.lineWidth = 10; c.beginPath(); c.arc(x, y, 1500 * k, 0, TAU); c.stroke(); c.restore(); } };
  const page = (im, a, dy = 0) => { if (a <= 0) return; c.globalAlpha = a; c.drawImage(im, 0, dy, 1368, 857); c.globalAlpha = 1; };
  if (linked < 1 || again > 0) {
    page(img.alone, 1);
    // le code se dessine, carré par carré, du centre vers les bords
    c.fillStyle = "#fff"; c.fillRect(550, 212, 268, 268);
    const n = QR_CODE.n, s = 258.9 / n; c.fillStyle = "#000";
    for (let i = 0; i < n * n; i++) {
      if (QR_CODE.d[i] !== "1") continue;
      const cx = i % n, cy = Math.floor(i / n), d = Math.hypot(cx - 14, cy - 14) / 20;
      const k = again > 0 ? 0 : ease.outCubic(range(t, T.qr + d * 0.75 + hash(i) * 0.12, T.qr + d * 0.75 + hash(i) * 0.12 + 0.28));
      if (k <= 0) continue;
      const q = s * k + (k === 1 ? 0.35 : 0);
      c.fillRect(554.5 + cx * s + (s - s * k) / 2, 216.6 + cy * s + (s - s * k) / 2, q, q);
    }
  }
  if (linked > 0 && again < 1) {
    iris(img.home, linked, 844, 538);
    for (const { side, page: im, x, at } of TOUR) if (side === "pc") iris(img[im], move(t, at + 0.05, at + 0.65, ease.inOutCubic), x, 797);
  }
  // les deux fenêtres du PC : « Nouvel appareil », puis « Pilotage »
  popup(c, t, img.ask, T.dialog, T.click, [460.5, 279.5, 447, 298], [801.3, 529, 85.7, 36]);
  popup(c, t, img.pilotage, T.pilot, T.yes, [460.5, 325.5, 447, 206], [745.1, 483, 141.9, 36]);
  c.restore();
  if (cursor) paintCursor(c, t);
}
/** Une fenêtre de Dualo : se pose, son bouton s'enfonce au clic, elle repart. */
function popup(c, t, im, open, click, [x, y, w, h], [bx, by, bw, bh]) {
  const k = pop(t, open), out = move(t, click + 0.16, click + 0.42), mx = x + w / 2, my = y + h / 2;
  if (t <= open || out >= 1) return;
  c.fillStyle = `rgba(10,14,28,${0.46 * clamp(k) * (1 - out)})`; c.fillRect(0, 0, 1368, 857);
  const s = lerp(0.9, 1, k) * lerp(1, 0.96, out);
  c.save(); c.globalAlpha = range(t, open, open + 0.14) * (1 - out); c.translate(mx, my); c.scale(s, s); c.translate(-mx, -my);
  c.save(); c.shadowColor = "rgba(8,12,30,.45)"; c.shadowBlur = 60 * SS; c.shadowOffsetY = 20 * SS; roundRect(c, x, y, w, h, 22); c.fillStyle = "#fff"; c.fill(); c.restore();
  c.save(); roundRect(c, x, y, w, h, 22); c.clip(); crop(c, im, x - 0.5, y - 0.5, w + 1, h + 1); c.restore();
  const p = t < click + 0.3 ? press(t) : 0;
  if (p > 0) { roundRect(c, bx, by, bw, bh, 15); c.fillStyle = `rgba(6,16,80,${0.34 * p})`; c.fill(); }
  c.restore();
}
function paintCursor(c, t) {
  const a = range(t, 7.75, 8.0) * (1 - range(t, 9.75, 10.0)) + range(t, T.pilot + 0.1, T.pilot + 0.35) * (1 - range(t, T.out + 0.05, T.out + 0.3));
  if (a <= 0) return;
  const [x, y] = mouse(t), p = press(t);
  for (const at of CLICKS) {
    const e = t - at; if (e < 0 || e > 0.5) continue;
    c.save(); c.globalAlpha = 1 - ease.outCubic(e / 0.5); c.strokeStyle = C.aqua; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 8 + 40 * ease.outCubic(e / 0.5), 0, TAU); c.stroke(); c.restore();
  }
  // gros curseur nommé (référence Pixa)
  c.save(); c.globalAlpha = clamp(a); c.translate(x, y); c.scale(1.5 * (1 - p * 0.14), 1.5 * (1 - p * 0.14));
  c.shadowColor = "rgba(8,12,30,.35)"; c.shadowBlur = 14; c.shadowOffsetY = 5;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(6.5, 21); c.lineTo(11, 12.2); c.lineTo(20, 8); c.closePath();
  c.lineJoin = "round"; c.lineWidth = 3.4; c.strokeStyle = "#fff"; c.stroke(); c.shadowColor = "transparent"; c.fillStyle = "#0FBFAD"; c.fill(); c.lineWidth = 1.2; c.strokeStyle = "#0FBFAD"; c.stroke();
  roundRect(c, 15, 17, 38, 21, 7); c.fillStyle = "#0FBFAD"; c.fill(); text(c, "Toi", 34, 31.8, { font: `700 13px ${FONT}`, color: "#fff", align: "center" });
  c.restore();
}

/* ---------- l'écran du téléphone (402 × 874) ---------- */
const live = (c, x, y, w) => c.drawImage(pcCanvas, x, y, w, w * 932 / 1440);
function finger(c, x, y, a, p, s = 1) {
  if (a <= 0) return;
  c.save(); c.globalAlpha = a; c.beginPath(); c.arc(x, y, 25 * s * (1 - p * 0.18), 0, TAU); c.fillStyle = `rgba(255,255,255,${0.34 + p * 0.3})`; c.shadowColor = "rgba(8,12,30,.45)"; c.shadowBlur = 18; c.fill(); c.shadowColor = "transparent"; c.lineWidth = 2.6; c.strokeStyle = "rgba(255,255,255,.95)"; c.stroke(); c.restore();
}
const tapAt = (t, at) => (t < at ? range(t, at - 0.12, at) : 1 - range(t, at + 0.05, at + 0.22));
/** Doigt qui arrive, touche, repart. */
const touch = (c, t, at, x, y) => finger(c, x, y + 46 * (1 - ease.outCubic(range(t, at - 0.6, at - 0.15))), range(t, at - 0.6, at - 0.35) * (1 - range(t, at + 0.16, at + 0.36)), tapAt(t, at));

function viewfinder(c, t, img, fx, fy, size) {
  // ce que voit l'appareil photo : l'écran du PC, qui tremble un peu puis se cale sur le code
  const k = ease.inOutCubic(range(t, 2.5, T.aim + 0.55)), steady = 1 - range(t, 3.6, 4.4) * 0.82;
  const q = 258.9 * PG, s = size / q * lerp(0.72, 1, k), [qx, qy] = onPage(684, 346);
  const jx = (Math.sin(t * 3.1) * 7 + Math.sin(t * 5.3 + 1) * 3) * steady, jy = (Math.cos(t * 2.7) * 6 + Math.sin(t * 4.6) * 3) * steady;
  c.save(); c.translate(fx + lerp(78, 0, k) + jx, fy + lerp(-96, 0, k) + jy); c.rotate(lerp(0.075, 0, k) + jx * 0.0009); c.scale(s, s);
  c.drawImage(pcCanvas, -qx, -qy, 1440, 932); c.restore();
}
function spinner(c, t, y) { // le rond de chargement tourne vraiment
  c.fillStyle = C.ink; c.fillRect(176, y - 25, 50, 50); c.lineCap = "round"; c.lineWidth = 4;
  c.strokeStyle = "rgba(20,217,196,.22)"; c.beginPath(); c.arc(201, y, 16, 0, TAU); c.stroke();
  c.strokeStyle = C.aqua; const a = t * 5.2; c.beginPath(); c.arc(201, y, 16, a, a + 1.5); c.stroke();
}
function remotePage(c, t, img) { // le pilotage : l'écran du PC en direct, et le doigt sur le pavé
  // d'abord désactivé : on demande au PC, puis l'écran arrive en rond depuis le bouton
  const on = move(t, T.live, T.live + 0.55, ease.inOutCubic);
  if (on < 1) {
    c.drawImage(t > T.ask + 0.08 ? img.sent : img.off, 0, 0, 402, 874);
    if (t < T.ask + 0.08) { const p = tapAt(t, T.ask); if (p > 0) { roundRect(c, 128.5, 231.7, 145, 44, 12); c.fillStyle = `rgba(6,16,80,${0.4 * p})`; c.fill(); } }
    touch(c, t, T.ask, 222, 258);
  }
  if (on <= 0) return;
  c.save(); c.beginPath(); c.arc(201, 240, 720 * on, 0, TAU); c.clip(); c.drawImage(img.remote, 0, 0, 402, 874); live(c, 0, 114, 402); c.restore();
  const [mx, my] = mouse(t), a = range(t, T.tour - 0.85, T.tour - 0.6) * (1 - range(t, T.tour + 0.3, T.tour + 0.5));
  finger(c, clamp(201 + (mx - 740) * 0.3, 50, 352), clamp(540 + (my - 560) * 0.42, 420, 655), a, tapAt(t, T.tour), 1.15);
  // les autres onglets du téléphone s'ouvrent depuis le doigt, comme sur le PC
  for (const { side, page, x, at } of TOUR) {
    if (side !== "ph") continue;
    const k = move(t, at + 0.05, at + 0.6, ease.inOutCubic);
    if (k > 0) { c.save(); c.beginPath(); c.arc(x, 816, 980 * k, 0, TAU); c.clip(); c.drawImage(img[page], 0, 0, 402, 874); c.restore(); }
    // sur la barre blanche, un doigt bleu se voit ; un doigt blanc non
    const f = range(t, at - 0.6, at - 0.35) * (1 - range(t, at + 0.2, at + 0.45)), y = 820 + 60 * (1 - ease.outCubic(range(t, at - 0.6, at - 0.12))), p = tapAt(t, at);
    if (f > 0) { c.save(); c.globalAlpha = f; c.beginPath(); c.arc(x, y, 30 * (1 - p * 0.2), 0, TAU); c.fillStyle = `rgba(46,91,255,${0.3 + p * 0.3})`; c.shadowColor = "rgba(8,12,30,.4)"; c.shadowBlur = 16; c.fill(); c.shadowColor = "transparent"; c.lineWidth = 3.5; c.strokeStyle = "#fff"; c.stroke(); c.restore(); }
  }
}
const wash = (c, k, color = "#fff") => { if (k > 0) { c.globalAlpha = k; c.fillStyle = color; c.fillRect(0, 0, 402, 874); c.globalAlpha = 1; } };

function phoneAndroid(c, t, img) {
  const w = move(t, T.wait, T.wait + 0.4), r = move(t, T.remote, T.remote + 0.45);
  if (w < 1) {
    const cy = 320;
    viewfinder(c, t, img, 201, cy, 186); wash(c, 0.18, C.ink);
    const seen = pop(t, T.lock), s = lerp(1, 0.86, clamp(seen, 0, 1.1)), h = 125 * s;
    c.save(); c.beginPath(); c.rect(0, 0, 402, 874); roundRect2(c, 201 - h, cy - h, h * 2, h * 2, 40 * s); c.fillStyle = "rgba(11,16,32,.74)"; c.fill("evenodd"); c.restore();
    roundRect(c, 201 - h, cy - h, h * 2, h * 2, 40 * s); c.lineWidth = 5; c.strokeStyle = C.aqua; c.stroke();
    if (t > T.lock) { c.globalAlpha = 0.5 * (1 - range(t, T.lock, T.lock + 0.4)); c.fillStyle = C.aqua; c.fill(); c.globalAlpha = 1; }
    c.drawImage(img.scan, 0, 0, 402, 874);
  }
  if (w > 0 && r < 1) { c.save(); c.globalAlpha = w; c.translate(0, (1 - w) * 40); c.drawImage(img.wait, 0, 0, 402, 874); spinner(c, t, 318); c.restore(); }
  if (r > 0) { c.save(); c.globalAlpha = r; c.translate(0, (1 - r) * 40); remotePage(c, t, img); c.restore(); }
  if (r < 0.6) c.drawImage(img.barw, 0, 0, 402, 874);
}
function roundRect2(c, x, y, w, h, r) { c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

function safari(c, t, img) { // la page de Dualo dans Safari : attente, accord, pilotage
  c.drawImage(img.safari, 0, 0, 402, 874);
  c.save(); c.beginPath(); c.rect(0, 54, 402, 728); c.clip();
  c.drawImage(img.swait, 0, 54, 402, 728);
  const ok = move(t, T.linked, T.linked + 0.3), r = move(t, T.remote, T.remote + 0.4);
  if (ok > 0) { c.globalAlpha = ok; c.drawImage(img.sok, 0, 54, 402, 728); c.globalAlpha = 1; }
  if (r > 0) { c.globalAlpha = r; c.drawImage(img.sremote, 0, 54, 402, 728); c.globalAlpha = 1; }
  c.restore(); c.drawImage(img.barb, 0, 0, 402, 874);
}
const SLOT = [311, 178, 64];
function phoneIphone(c, t, img) {
  const open = ease.inOutCubic(range(t, T.tapLink + 0.1, T.tapLink + 0.8)), leave = ease.inOutCubic(range(t, T.close, T.close + 0.55)), app = ease.inOutCubic(range(t, T.open + 0.06, T.open + 0.62));
  if (open < 1) {
    c.fillStyle = "#000"; c.fillRect(0, 0, 402, 874);
    c.save(); c.beginPath(); c.rect(0, 112, 402, 556); c.clip(); viewfinder(c, t, img, 201, 360, 200); c.restore();
    c.drawImage(img.camera, 0, 0, 402, 874);
    const k = pop(t, T.lock);
    if (t > T.lock) { // iOS cadre le code en jaune et propose le lien
      const h = lerp(136, 112, k); c.strokeStyle = "#FFD60A"; c.lineWidth = 3.5; c.lineCap = "round"; c.globalAlpha = range(t, T.lock, T.lock + 0.12);
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(201 + sx * h, 360 + sy * (h - 26)); c.arcTo(201 + sx * h, 360 + sy * h, 201 + sx * (h - 26), 360 + sy * h, 12); c.lineTo(201 + sx * (h - 26), 360 + sy * h); c.stroke(); }
      const p = pop(t, T.lock + 0.18), q = 1 - tapAt(t, T.tapLink) * 0.07;
      if (t > T.lock + 0.18) { c.save(); c.globalAlpha = range(t, T.lock + 0.18, T.lock + 0.3); c.translate(201, 518); c.scale(p * q, p * q); roundRect(c, -83, -20, 166, 40, 20); c.fillStyle = "#FFD60A"; c.fill(); text(c, "192.168.1.20", 10, 6, { font: `600 17px ${FONT}`, color: "#000", align: "center" }); c.strokeStyle = "#000"; c.lineWidth = 1.9; c.beginPath(); c.arc(-61, 0, 8, 0, TAU); c.moveTo(-69, 0); c.lineTo(-53, 0); c.ellipse(-61, 0, 3.6, 8, 0, 0, TAU); c.stroke(); c.restore(); }
      c.globalAlpha = 1;
    }
    c.drawImage(img.barw, 0, 0, 402, 874); touch(c, t, T.tapLink, 262, 530);
  }
  if (t >= T.close) { // retour à l'accueil : l'icône tombe à sa place
    c.drawImage(img.ioshome, 0, 0, 402, 874); c.drawImage(img.barw, 0, 0, 402, 874);
    if (t > T.drop) {
      const k = pop(t, T.drop), s = lerp(1.9, 1, k) * (1 - tapAt(t, T.open) * 0.1), [x, y, w] = SLOT;
      c.save(); c.globalAlpha = range(t, T.drop, T.drop + 0.12); c.translate(x + w / 2, y + w / 2 - 70 * (1 - k)); c.scale(s, s);
      c.shadowColor = `rgba(11,16,32,${0.25 + 0.3 * (1 - clamp(k))})`; c.shadowBlur = 20; c.shadowOffsetY = 8; roundRect(c, -32, -32, 64, 64, 16); c.fillStyle = "#fff"; c.fill(); c.shadowColor = "transparent"; mark(c, 0, 0, 42, 1); c.restore();
      c.globalAlpha = range(t, T.drop + 0.2, T.drop + 0.45); text(c, "Dualo", x + w / 2, y + 82, { font: `500 12px ${FONT}`, color: "#fff", align: "center" }); c.globalAlpha = 1;
      const e = t - T.drop - 0.16; if (e > 0 && e < 0.6) { c.save(); c.globalAlpha = 0.8 * (1 - e / 0.6); c.strokeStyle = "#fff"; c.lineWidth = 3; const g = 6 + 26 * ease.outCubic(e / 0.6); roundRect(c, x - g, y - g, w + 2 * g, w + 2 * g, 16 + g); c.stroke(); c.restore(); }
    }
    touch(c, t, T.open, SLOT[0] + 34, SLOT[1] + 36);
  }
  if (open > 0 && leave < 1) {
    const dim = move(t, T.share + 0.05, T.share + 0.4) * (1 - move(t, T.add + 0.2, T.add + 0.5));
    c.save();
    if (leave > 0) { const s = lerp(1, 0.34, leave); c.globalAlpha = 1 - range(leave, 0.55, 1); c.translate(201, lerp(437, 330, leave)); c.scale(s, s); c.translate(-201, -437); roundRect(c, 0, 0, 402, 874, lerp(0, 90, leave)); c.clip(); }
    else if (open < 1) { c.translate(0, (1 - open) * 874); roundRect(c, 0, 0, 402, 900, 40); c.clip(); }
    safari(c, t, img); wash(c, 0.34 * dim, C.ink);
    const up = ease.outQuint(range(t, T.share + 0.08, T.share + 0.6)) * (1 - ease.inCubic(range(t, T.add + 0.2, T.add + 0.5)));
    if (up > 0) { c.save(); c.translate(0, (1 - up) * 480); c.drawImage(img.sheet, 0, 0, 402, 874); const h = tapAt(t, T.add); if (h > 0) { c.fillStyle = `rgba(46,91,255,${0.16 * h})`; c.fillRect(18, 624, 366, 58); } c.restore(); }
    c.restore(); touch(c, t, T.share, 360, 822); touch(c, t, T.add, 170, 655);
  }
  if (app > 0) { // l'icône s'ouvre en plein écran
    const [x, y, w] = SLOT, X = lerp(x, 0, app), Y = lerp(y, 0, app), A = lerp(w, 402, app), B = lerp(w, 874, app);
    c.save(); roundRect(c, X, Y, A, B, lerp(16, 0, app)); c.clip(); c.fillStyle = "#fff"; c.fillRect(X, Y, A, B);
    c.globalAlpha = range(app, 0.12, 0.6); c.translate(X, Y); const s = Math.max(A / 402, B / 874); c.scale(s, s); remotePage(c, t, img); c.restore();
  }
}

/* ---------- les appareils ---------- */
const phCanvas = document.createElement("canvas"), PS = 2.1;
phCanvas.width = 402 * PS; phCanvas.height = 874 * PS;
const phx = phCanvas.getContext("2d");
const PW = 300, PH = PW * 874 / 402; // écran du téléphone, dans le monde
/** Le téléphone passe DEVANT l'écran du PC : son viseur se pose exactement sur le code. Puis il s'écarte à droite. */
const AIM = { s: 1.14, y: QR[1] + (437 - (IOS ? 360 : 320)) * PW / 402 * 1.14 };
function phonePose(t) {
  const a = ease.outQuart(range(t, T.phoneIn, T.phoneIn + 1.25)), rest = move(t, T.leave, T.leave + 1.0);
  const hand = (1 - rest) * a * (1 - range(t, 3.6, 4.4) * 0.8); // il est tenu à la main : un léger flottement jusqu'au calage
  return {
    x: lerp(lerp(2050, QR[0], a), 1492, rest) + Math.sin(t * 2.6) * 5 * hand, y: lerp(lerp(700, AIM.y, a), 590, rest) + Math.cos(t * 2.1) * 4 * hand,
    rot: lerp(lerp(0.16, 0, a), 0, rest) + Math.sin(rest * Math.PI) * 0.05, s: lerp(AIM.s, 1, rest), near: 1 - rest, turn: ease.outCubic(range(t, T.phoneIn + 0.1, T.phoneIn + 0.8)),
  };
}
function drawPhone(ctx, t, img) {
  if (t < T.phoneIn || t > 19 + Z) return;
  phx.setTransform(PS, 0, 0, PS, 0, 0); phx.save(); (IOS ? phoneIphone : phoneAndroid)(phx, t, img); phx.restore();
  const p = phonePose(t), sx = lerp(0.06, 1, p.turn); // pivote sur son axe (référence FallahWork)
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(sx * p.s, p.s);
  const x = -PW / 2, y = -PH / 2;
  ctx.save(); ctx.shadowColor = "rgba(11,16,32,.42)"; ctx.shadowBlur = (70 + 40 * p.near) * ctx.getTransform().d; ctx.shadowOffsetY = (34 + 22 * p.near) * ctx.getTransform().d; roundRect(ctx, x - 9, y - 9, PW + 18, PH + 18, 50); ctx.fillStyle = "#0b1020"; ctx.fill(); ctx.restore();
  if (!IOS) {
    ctx.fillStyle = "#7c818c"; roundRect(ctx, x + PW + 9, y + 130, 6, 74, 3); ctx.fill(); roundRect(ctx, x + PW + 9, y + 230, 6, 42, 3); ctx.fill();
    const g = ctx.createLinearGradient(x, y, x + PW, y + PH); [["#d3d7e0", 0], ["#757a86", 0.22], ["#bfc4ce", 0.5], ["#666b77", 0.78], ["#cdd2db", 1]].forEach(([k, o]) => g.addColorStop(o, k));
    roundRect(ctx, x - 12, y - 12, PW + 24, PH + 24, 44); ctx.fillStyle = g; ctx.fill(); roundRect(ctx, x - 9, y - 9, PW + 18, PH + 18, 41); ctx.fillStyle = "#05070d"; ctx.fill();
  }
  ctx.save(); roundRect(ctx, x, y, PW, PH, IOS ? 46 : 33); ctx.clip(); ctx.drawImage(phCanvas, x, y, PW, PH);
  if (p.turn < 1) { ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - p.turn)})`; ctx.fillRect(x, y, PW, PH); } // reflet pendant la rotation
  ctx.restore();
  if (IOS) { const fw = PW / 0.89333, fh = PH / 0.95; ctx.drawImage(img.iphone, -fw / 2, -fh / 2, fw, fh); }
  else { ctx.beginPath(); ctx.arc(0, y + 17, 7.5, 0, TAU); ctx.fillStyle = "#000"; ctx.fill(); }
  ctx.restore();
}
function drawLaptop(ctx, t, img) {
  const back = ease.outCubic(range(t, 19.32 + Z, 19.95 + Z)), gone = move(t, T.out + 0.1, 18.7 + Z, ease.inOutCubic);
  if (gone >= 1 && back <= 0) return;
  const k = t > 19 + Z ? back : 1 - gone, s = t > 19 + Z ? lerp(0.93, 1, back) : lerp(0.62, 1, k);
  ctx.save(); ctx.globalAlpha = t > 19 + Z ? back : clamp(k * 1.8);
  if (t > 19 + Z) { ctx.translate(800, 520); ctx.scale(s, s); ctx.translate(-800, -520); } else { ctx.translate(lerp(960, 800, k), lerp(540, 520, k)); ctx.scale(s, s); ctx.translate(-800, -520); }
  ctx.save(); ctx.translate(LAP.x + LAP.w / 2, LAP.y + LAP.h * 0.965); ctx.scale(1, 0.05); const g = ctx.createRadialGradient(0, 0, 10, 0, 0, LAP.w * 0.56); g.addColorStop(0, "rgba(11,16,32,.5)"); g.addColorStop(1, "rgba(11,16,32,0)"); ctx.fillStyle = g; ctx.fillRect(-LAP.w, -LAP.w, LAP.w * 2, LAP.w * 2); ctx.restore();
  ctx.drawImage(pcCanvas, SCR.x, SCR.y, 1440 * SCR.k, 932 * SCR.k); ctx.drawImage(img.macbook, LAP.x, LAP.y, LAP.w, LAP.h);
  ctx.restore();
}

/* ---------- le logo, en deux moitiés ---------- */
const HALF = [new Path2D("M103 30 H39 C24.7 30 13 41.7 13 56 V200 C13 214.3 24.7 226 39 226 H103 L59 182 V74 Z"), new Path2D("M141 30 H145 A98 98 0 0 1 145 226 H141 L97 182 H145 A52 54 0 0 0 145 74 H97 Z")];
function mark(c, x, y, size, k) { // k : 0 = les deux moitiés écartées, 1 = réunies
  const s = size / 256; c.save(); c.translate(x, y); c.scale(s, s); c.translate(-128, -128);
  c.save(); c.translate(-150 * (1 - k), 0); c.fillStyle = C.aqua; c.fill(HALF[0]); c.restore(); c.save(); c.translate(150 * (1 - k), 0); c.fillStyle = C.blue; c.fill(HALF[1]); c.restore(); c.restore();
}

/* ---------- le point turquoise : la demande part du téléphone et arrive sur le PC (référence « trajet ») ---------- */
function drawDot(ctx, t) {
  const a = T.dot, b = a + 0.72; if (t < a - 0.12 || t > b + 0.55) return;
  const p = phonePose(t), P0 = [p.x, p.y - 20], P2 = DLG, P1 = [(P0[0] + P2[0]) / 2, Math.min(P0[1], P2[1]) - 190];
  const at = (k) => [(1 - k) ** 2 * P0[0] + 2 * k * (1 - k) * P1[0] + k * k * P2[0], (1 - k) ** 2 * P0[1] + 2 * k * (1 - k) * P1[1] + k * k * P2[1]];
  const k = ease.inOutCubic(range(t, a, b)), fade = 1 - range(t, b, b + 0.4);
  ctx.save();
  for (let i = 0; i <= 26; i++) { const q = i / 26; if (q > k - 0.02) break; const [x, y] = at(q); ctx.globalAlpha = 0.85 * fade * (0.35 + 0.65 * q); ctx.fillStyle = C.aqua; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill(); }
  if (t < b) { const [x, y] = at(k), s = ease.outBack(range(t, a - 0.12, a + 0.12)); ctx.globalAlpha = 1; ctx.shadowColor = C.aqua; ctx.shadowBlur = 34; ctx.fillStyle = C.aqua; ctx.beginPath(); ctx.arc(x, y, 12 * s, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 4.6 * s, 0, TAU); ctx.fill(); }
  const e = t - b; if (e > 0) { ctx.globalAlpha = 0.9 * (1 - ease.outCubic(range(e, 0, 0.5))); ctx.strokeStyle = C.aqua; ctx.lineWidth = 7 * (1 - range(e, 0, 0.5)) + 1; ctx.beginPath(); ctx.arc(P2[0], P2[1], 14 + 150 * ease.outCubic(range(e, 0, 0.5)), 0, TAU); ctx.stroke(); }
  ctx.restore();
}

function film(ctx, p, lt, env) {
  const t = lt, img = env.img, cam = camera(t);
  // fond : les rubans de la landing, en léger retard sur la caméra
  const bz = 1.12 + (cam.z - 1) * 0.1; ctx.save(); ctx.translate(W / 2 - (cam.x - 900) * 0.12, H / 2 - (cam.y - 540) * 0.12); ctx.scale(bz, bz); ctx.drawImage(img.bg, -W / 2 - 40, -H / 2 - 40, W + 80, (W + 80) * 1120 / 1920); ctx.restore();
  paintPC(t, img, true);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
  drawLaptop(ctx, t, img);
  const g = move(t, T.out + 0.1, 18.7 + Z);
  ctx.save(); if (g > 0) { const q = phonePose(t); ctx.globalAlpha = clamp((1 - g) * 1.8); ctx.translate(lerp(q.x, 960, g), lerp(q.y, 540, g)); ctx.scale(lerp(1, 0.5, g), lerp(1, 0.5, g)); ctx.translate(-q.x, -q.y); } if (g < 1) drawPhone(ctx, t, img); ctx.restore();
  drawDot(ctx, t);
  ctx.restore();
  // les deux appareils deviennent les deux moitiés du logo
  const inL = range(t, 18.35 + Z, 18.55 + Z), outL = move(t, 19.12 + Z, 19.42 + Z, ease.inCubic);
  if (inL > 0 && outL < 1) { ctx.save(); ctx.globalAlpha = inL * (1 - outL); mark(ctx, W / 2, H / 2, 250 * lerp(1, 0.84, outL), clamp(spring(t - 18.4 - Z, 1.5, 0.72), 0, 1.03)); ctx.restore(); }
}

/** Flou seulement quand quelque chose bouge vite : les poses restent nettes, et le rendu va plus vite. */
const FAST = [[2.0, 3.5], [T.leave, 7.45], [8.0, 8.9], [9.45, 10.8], [T.out, 19.9 + Z], [T.ask + 0.2, T.pilot + 0.55], [T.yes - 0.9, T.yes - 0.1], [T.yes, T.tour], ...TOUR.map(({ at }) => [at - 0.8, at + 1.0]), ...(IOS ? [[5.4, 6.2], [11.4, 12.25], [12.5, 13.1], [13.9, 15.4], [16.0, 17.6]] : [[4.9, 5.4], [11.1, 12.3]])];
const I = (n) => `img/${n}.webp`;
Motion.run({
  w: W, h: H, fps: window.FPS || 60, bpm: 120, bars: END / 2, title: ["DUALO", PHONE], showHud: false, grain: 0.02, vignette: 0.05, shutter: 0.5,
  images: { desktop: I("desktop"), alone: I("pc-alone"), ask: I(`u-ask-${PHONE}`), home: I("t-pc-home"), tphotos: I("t-pc-phone"), twebcam: I("t-pc-webcam"), tfiles: I("t-pc-files"), tactions: I("t-pc-actions"), pfiles: I("t-ph-files"), pactions: I("t-ph-actions"), pshare: I("t-ph-share"), remote: I("ph-remote"), swait: I("saf-wait"), sok: I("saf-ok"), sremote: I("u-saf-off"), off: I("u-ph-off"), sent: I("u-ph-sent"), pilotage: I("u-pilot"), camera: I("ios-camera"), sheet: I("ios-sheet"), scan: I("ios-scan"), wait: I("ios-wait"), safari: I("ios-safari"), ioshome: I("ios-home"), barw: I("ios-bar-w"), barb: I("ios-bar-b"), macbook: "../public/devices/macbook.webp", iphone: "../public/devices/iphone.webp", bg: "../public/bg/hero.webp" },
  scenes: [{ id: "film", label: "Comment ça marche", note: "Scanner, autoriser, faire le tour", bar: 0, bars: END / 2, bg: "#eef1fb", motionBlur: (lt) => (FAST.some(([a, b]) => lt >= a && lt <= b) ? 8 : 1), draw: film }],
});
