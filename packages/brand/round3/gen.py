# Generates Dualo round-3 concepts (symbols, colour versions, custom wordmark, lockups).
BLUE, AQUA, NAVY, INK = "#2E5BFF", "#14D9C4", "#0B1A5C", "#0B1020"
def svg(body, vb="0 0 256 256"):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">\n{body}\n</svg>\n'

# --- A: D superposé (stem = phone, disc = screen, overlap = shared zone)
stem = "M58 36 H74 C86 36 96 46 96 58 V198 C96 210 86 220 74 220 H58 C46 220 36 210 36 198 V58 C36 46 46 36 58 36 Z"
disc = "M72 36 H134 A92 92 0 0 1 134 220 H72 Z"
lens = "M72 36 H74 C86 36 96 46 96 58 V198 C96 210 86 220 74 220 H72 Z"
A_mono = f'  <path fill="{{c}}" fill-rule="evenodd" d="{stem} {disc}"/>'
A_col = f'  <path fill="{AQUA}" d="{stem}"/>\n  <path fill="{BLUE}" d="{disc}"/>\n  <path fill="{NAVY}" d="{lens}"/>'

# --- B: D en rotation (two pieces, parallel diagonal cuts)
left = "M114 36 H58 C46 36 36 46 36 58 V198 C36 210 46 220 58 220 H114 L80 186 H70 V70 H80 Z"
right = "M138 36 H142 A92 92 0 0 1 142 220 H138 L104 186 H142 A58 58 0 0 0 142 70 H104 Z"
B_mono = f'  <path fill="{{c}}" d="{left} {right}"/>'
B_col = f'  <path fill="{AQUA}" d="{left}"/>\n  <path fill="{BLUE}" d="{right}"/>'

# --- C: D écran (solid D, counter = phone)
D = "M58 36 H134 A92 92 0 0 1 134 220 H58 C46 220 36 210 36 198 V58 C36 46 46 36 58 36 Z"
phone = "M114 80 H134 C143 80 150 87 150 96 V160 C150 169 143 176 134 176 H114 C105 176 98 169 98 160 V96 C98 87 105 80 114 80 Z"
C_mono = f'  <path fill="{{c}}" fill-rule="evenodd" d="{D} {phone}"/>'
C_col = C_mono.replace("{c}", BLUE)

# --- custom geometric wordmark "dualo" (stroke 26, x-height 120, baseline 200)
def ring(cx): return f'<circle cx="{cx}" cy="140" r="48" fill="none" stroke="{{c}}" stroke-width="26"/>'
def bar(x, y1, y2=200): return f'<path d="M{x} {y1} V{y2}" stroke="{{c}}" stroke-width="26"/>'
u = '<path d="M159 80 V140 A47 47 0 0 0 253 140" fill="none" stroke="{c}" stroke-width="26"/>'
word = "\n  ".join([ring(61), bar(108, 40), u, bar(253, 80), ring(351), bar(398, 80), bar(448, 40), ring(546)])
open("wordmark.svg", "w").write(svg("  " + word.replace("{c}", INK), "0 30 610 180"))

for k, mono, col in (("a", A_mono, A_col), ("b", B_mono, B_col), ("c", C_mono, C_col)):
    open(f"{k}-symbol.svg", "w").write(svg(mono.replace("{c}", "#000")))
    open(f"{k}-color.svg", "w").write(svg(col))
    w = word.replace("{c}", "#000")
    lock = f'{mono.replace("{c}", "#000")}\n  <g transform="translate(300 40) scale(0.8)">\n  {w}\n  </g>'
    open(f"{k}-lockup.svg", "w").write(svg(lock, "0 0 800 256"))
    wc = word.replace("{c}", INK)
    open(f"{k}-lockup-color.svg", "w").write(svg(f'{col}\n  <g transform="translate(300 40) scale(0.8)">\n  {wc}\n  </g>', "0 0 800 256"))
