"""Dualo logo kit: parametric master geometry -> SVG masters and lockups."""
BLUE, AQUA, INK, WHITE = "#2E5BFF", "#14D9C4", "#0B1020", "#FFFFFF"

def f(n): return f"{n:g}"

def mark(L, T, B, tv, th, gap, sx, r):
    """Two-piece D. tv/th: vertical/horizontal stroke (th thinner = optical), gap: horizontal slit width,
    sx: slit start (inner edge) relative to L, r: outer corner size."""
    R = (B - T) / 2
    s = L + sx
    cx = s + gap + th + 4
    k = 0.45 * r
    left = (f"M{f(s+th)} {f(T)} H{f(L+r)} C{f(L+k)} {f(T)} {f(L)} {f(T+k)} {f(L)} {f(T+r)} "
            f"V{f(B-r)} C{f(L)} {f(B-k)} {f(L+k)} {f(B)} {f(L+r)} {f(B)} H{f(s+th)} "
            f"L{f(s)} {f(B-th)} H{f(L+tv)} V{f(T+th)} H{f(s)} Z")
    right = (f"M{f(s+gap+th)} {f(T)} H{f(cx)} A{f(R)} {f(R)} 0 0 1 {f(cx)} {f(B)} H{f(s+gap+th)} "
             f"L{f(s+gap)} {f(B-th)} H{f(cx)} A{f(R-tv)} {f(R-th)} 0 0 0 {f(cx)} {f(T+th)} H{f(s+gap)} Z")
    return left, right, cx + R

# master: centred on 256 (L chosen so the bbox is centred)
M = dict(T=36, B=220, tv=34, th=32, gap=24, sx=34, r=22)
_, _, rx = mark(0, **M); L = (256 - rx) / 2
left, right, _ = mark(L, **M)
# small-size cut (16-48 px): heavier strokes, wider slits
S = dict(T=30, B=226, tv=46, th=44, gap=38, sx=46, r=26)
_, _, rx = mark(0, **S); Ls = (256 - rx) / 2
sleft, sright, _ = mark(Ls, **S)

def sym(l, r_, cl=AQUA, cr=BLUE):
    return f'<path fill="{cl}" d="{l}"/><path fill="{cr}" d="{r_}"/>'

# wordmark "dualo" as filled geometry (x-height 120, baseline 200, stroke 26)
def ring(cx): return f"M{cx} 79 A61 61 0 1 1 {cx} 201 A61 61 0 1 1 {cx} 79 Z M{cx} 105 A35 35 0 1 0 {cx} 175 A35 35 0 1 0 {cx} 105 Z"
def bar(x, y1, y2=200): return f"M{x-13} {y1} H{x+13} V{y2} H{x-13} Z"
RINGS = " ".join([ring(61), ring(351), ring(546)])
SOLID = ([bar(108, 40), bar(159, 80, 141), "M146 140 A60 60 0 0 0 266 140 H240 A34 34 0 0 1 172 140 Z",
                  bar(253, 80), bar(398, 80), bar(448, 40)])
def word(c): return f'<path fill="{c}" fill-rule="evenodd" d="{RINGS}"/>' + "".join(f'<path fill="{c}" d="{d}"/>' for d in SOLID)

def svg(body, vb, title="Dualo logo"):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img"><title>{title}</title>{body}</svg>\n'

files = {
    "dualo-symbol.svg": svg(sym(left, right), "0 0 256 256"),
    "dualo-symbol-small.svg": svg(sym(sleft, sright), "0 0 256 256"),
    "dualo-symbol-mono.svg": svg(f'<path fill="{BLUE}" d="{left} {right}"/>', "0 0 256 256"),
    "dualo-wordmark.svg": svg(word(INK), "0 38 610 165"),
    "dualo-wordmark-white.svg": svg(word(WHITE), "0 38 610 165"),
}
# horizontal lockup: word x-height centred on the symbol, gap = 1/4 symbol height
hz = lambda c: f'{sym(left, right)}<g transform="translate(286 16) scale(0.8)">{word(c)}</g>'
files["dualo-horizontal.svg"] = svg(hz(INK), "0 0 790 256")
files["dualo-horizontal-white.svg"] = svg(hz(WHITE), "0 0 790 256")
st = lambda c: f'<g transform="translate(117 0)">{sym(left, right)}</g><g transform="translate(64 250) scale(0.6)">{word(c)}</g>'
files["dualo-stacked.svg"] = svg(st(INK), "0 0 490 380")
files["dualo-stacked-white.svg"] = svg(st(WHITE), "0 0 490 380")
for n, s in files.items():
    open(n, "w", encoding="utf-8").write(s)
print("\n".join(files))
