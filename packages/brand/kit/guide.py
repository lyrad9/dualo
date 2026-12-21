import re
def body(f): return re.search(r"</title>(.*)</svg>", open(f, encoding="utf-8").read(), re.S).group(1)
def vb(f): return re.search(r'viewBox="([^"]+)"', open(f, encoding="utf-8").read()).group(1)
def S(f, w, extra=""): return f'<svg viewBox="{vb(f)}" width="{w}" {extra}>{body(f)}</svg>'
sym, small, hz, hzw, st = "dualo-symbol.svg","dualo-symbol-small.svg","dualo-horizontal.svg","dualo-horizontal-white.svg","dualo-stacked.svg"
mono = body("dualo-symbol-mono.svg")
white = mono.replace("#2E5BFF", "#FFFFFF"); ink = mono.replace("#2E5BFF", "#0B1020")
def raw(b, w): return f'<svg viewBox="0 0 256 256" width="{w}">{b}</svg>'
sizes = "".join(f'<div class="sz">{S(small if s<48 else sym, s)}<small>{s}px</small></div>' for s in (16,24,32,48,64,128))
misuse = [("Recolorer les pièces", body(sym).replace("#14D9C4","#FF5A5F").replace("#2E5BFF","#FFC400"), ""),
          ("Fermer les coupes", '<path fill="#2E5BFF" d="M58 36 H134 A92 92 0 0 1 134 220 H58 C46 220 36 210 36 198 V58 C36 46 46 36 58 36 Z M70 70 V186 H134 A58 58 0 0 0 134 70 Z" fill-rule="evenodd"/>', ""),
          ("Pivoter", body(sym), 'style="transform:rotate(-20deg)"'),
          ("Déformer", body(sym), 'preserveAspectRatio="none" style="width:170px;height:90px"'),
          ("Ajouter des effets", body(sym), 'style="filter:drop-shadow(6px 8px 0 #0006)"')]
mis = "".join(f'<div class="mis"><svg viewBox="0 0 256 256" width="110" {e}>{b}</svg><span>✕ {t}</span></div>' for t,b,e in misuse)
html = f'''<!doctype html><meta charset="utf-8"><title>Dualo — règles d'usage du logo</title><style>
:root{{--ink:#0B1020;--muted:#5B6275;--line:#E3E6EE}}
body{{margin:0;background:#F4F5F8;font-family:"Segoe UI",system-ui,sans-serif;color:var(--ink)}}
main{{max-width:1100px;margin:0 auto;padding:48px 32px}}
h1{{font-size:40px;margin:0}} h2{{font-size:22px;margin:0 0 6px}} p{{color:var(--muted);margin:0 0 16px;line-height:1.5}}
.card{{background:#fff;border-radius:18px;padding:28px;margin-top:22px}}
.row{{display:flex;gap:18px;flex-wrap:wrap;align-items:center}}
.tile{{border-radius:14px;padding:28px;display:flex;align-items:center;justify-content:center;flex:1;min-width:240px;min-height:150px}}
.sw{{flex:1;min-width:200px;border-radius:14px;overflow:hidden;border:1px solid var(--line)}} .sw div{{height:90px}} .sw p{{padding:12px 14px;margin:0;font-size:13px}} .sw b{{color:var(--ink);display:block;font-size:15px}}
.sz{{display:flex;flex-direction:column;align-items:center;gap:8px}} .sz small{{color:var(--muted)}}
.cs{{position:relative;padding:34px;border:1.5px dashed #2E5BFF88;display:inline-block}}
.mis{{display:flex;flex-direction:column;align-items:center;gap:10px;flex:1;min-width:150px}} .mis span{{color:#D33;font-size:13px}}
</style><main>
<h1>Dualo</h1><p>Règles d'usage du logo, version 1.0. Le D en rotation : deux pièces, le téléphone et l'écran, séparées par deux coupes parallèles. Le D semble tourner, comme les fichiers qui circulent dans les deux sens.</p>
<div class="card"><h2>Versions</h2><p>Le logo horizontal est la version principale. Le symbole seul sert aux icônes et aux petits espaces. La version empilée sert aux formats carrés.</p>
<div class="row"><div class="tile" style="background:#F7F8FB">{S(hz,380)}</div><div class="tile" style="background:#0B1020">{S(hzw,380)}</div></div>
<div class="row" style="margin-top:18px"><div class="tile" style="background:#F7F8FB">{S(st,200)}</div><div class="tile" style="background:#F7F8FB">{S(sym,130)}</div><div class="tile" style="background:#2E5BFF">{raw(white,130)}</div><div class="tile" style="background:#fff;border:1px solid var(--line)">{raw(ink,130)}</div></div></div>
<div class="card"><h2>Couleurs</h2><p>Deux couleurs pour le symbole, une encre pour le texte. Sur un fond coloré ou une photo, utilise la version une couleur blanche.</p><div class="row">
<div class="sw"><div style="background:#2E5BFF"></div><p><b>Bleu électrique</b>#2E5BFF · RGB 46 91 255 · CMJN 82 64 0 0</p></div>
<div class="sw"><div style="background:#14D9C4"></div><p><b>Turquoise</b>#14D9C4 · RGB 20 217 196 · CMJN 69 0 30 0</p></div>
<div class="sw"><div style="background:#0B1020"></div><p><b>Encre</b>#0B1020 · RGB 11 16 32 · CMJN 66 50 0 87</p></div>
<div class="sw"><div style="background:#fff"></div><p><b>Blanc</b>#FFFFFF</p></div></div></div>
<div class="card"><h2>Zone de protection et tailles minimales</h2><p>Laisse autour du logo un espace libre au moins égal à la largeur de la barre du D (la pièce turquoise). En dessous de 48 px, utilise la version « petite taille », aux coupes élargies. Minimum : symbole 16 px, logo horizontal 96 px de large.</p>
<div class="row"><div class="cs">{S(sym,150)}</div><div class="row" style="flex:1;justify-content:space-around">{sizes}</div></div></div>
<div class="card"><h2>À ne pas faire</h2><p>Le logo ne se modifie pas. Ces usages cassent l'idée ou la lisibilité.</p><div class="row">{mis}</div></div>
<div class="card"><h2>Typographie</h2><p>Le mot « dualo » est dessiné sur mesure en géométrie pure (cercles et barres). Ne le recompose pas avec une police. Pour les textes de l'application, utilise une sans-serif géométrique (par exemple Inter ou Manrope).</p></div>
</main>'''
open("dualo-guidelines.html", "w", encoding="utf-8").write(html)
