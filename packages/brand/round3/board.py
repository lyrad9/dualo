import re
def inner(f): 
    s=open(f).read(); return re.sub(r'^.*?<svg[^>]*>|</svg>\s*$','',s,flags=re.S)
def S(body, vb="0 0 256 256", w=None, h=None, style=""):
    a=f' width="{w}"' if w else ""; a+=f' height="{h}"' if h else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{a} style="{style}">{body}</svg>'
NAMES={"a":("Le D superposé","Le téléphone et l'écran se superposent ; la zone commune, plus foncée, est l'espace partagé. Ensemble, ils dessinent le D."),
       "b":("Le D en rotation","Deux pièces séparées par deux coupes parallèles : le D semble tourner, comme un échange qui circule."),
       "c":("Le D écran","Un D plein dont le creux a la forme d'un téléphone : ton téléphone, au cœur de ton PC.")}
rows=[]
for k in "abc":
    col=inner(f"{k}-color.svg"); mono=inner(f"{k}-symbol.svg")
    white=mono.replace('fill="#000"','fill="#fff"')
    word=inner("wordmark.svg")
    wordw=word.replace("#0B1020","#fff")
    if k=="c":
        icon=S(f'<rect width="256" height="256" fill="#2E5BFF"/><g transform="translate(40 40) scale(.6875)">{white}</g>')
    else:
        icon=S(f'<rect width="256" height="256" fill="#0B1020"/><g transform="translate(40 40) scale(.6875)">{col}</g>')
    tray=S(col if k!="c" else col, w=16, h=16)
    rows.append(f'''
<section>
 <div class="head"><b>{k.upper()} · {NAMES[k][0]}</b><span>{NAMES[k][1]}</span></div>
 <div class="grid">
  <div class="tile light">{S(col,w=200,h=200)}</div>
  <div class="tile light wide">{S(col+'<g transform="translate(300 40) scale(.8)">'+word+'</g>',"0 0 800 256",w=350)}</div>
  <div class="tile dark wide">{S((col if k!="c" else white)+'<g transform="translate(300 40) scale(.8)">'+wordw+'</g>',"0 0 800 256",w=350)}</div>
  <div class="tile phone"><div class="apps"><i></i><i></i><i></i><div class="app"><div class="ic">{icon}</div><small>Dualo</small></div><i></i><i></i><i></i><i></i></div></div>
  <div class="tile tb"><div class="taskbar"><span class="t">^</span>{tray}<span class="t">FRA</span><span class="t">21:42</span></div><div class="tab"><div class="fav">{S(col,w=16,h=16)}</div>Dualo — Mon iPhone</div><p>vraie taille 16 px</p></div>
 </div>
</section>''')
html=f'''<!doctype html><meta charset="utf-8"><style>
body{{margin:0;padding:40px 48px;background:#F4F5F8;font-family:"Segoe UI",system-ui,sans-serif;color:#0B1020;width:1500px}}
h1{{font-size:34px;margin:0 0 6px}} .sub{{color:#5B6275;margin:0 0 28px}}
section{{background:#fff;border-radius:18px;padding:22px 24px;margin-bottom:22px;box-shadow:0 1px 3px #0001}}
.head{{display:flex;gap:16px;align-items:baseline;margin-bottom:14px}} .head b{{font-size:20px}} .head span{{color:#5B6275;font-size:15px}}
.grid{{display:flex;gap:14px;align-items:stretch}}
.tile{{border-radius:14px;display:flex;align-items:center;justify-content:center;min-height:230px}}
.light{{background:#F7F8FB;width:230px}} .wide{{width:380px}} .dark{{background:#0B1020}}
.phone{{width:240px;background:linear-gradient(160deg,#5C6BC0,#1A237E 70%);}}
.apps{{display:grid;grid-template-columns:repeat(4,46px);gap:16px 14px}} .apps i{{width:46px;height:46px;border-radius:11px;background:#ffffff38;display:block}}
.app{{display:flex;flex-direction:column;align-items:center;gap:3px}} .ic svg{{width:46px;height:46px;border-radius:11px;display:block}} .app small{{color:#fff;font-size:9px}}
.tb{{width:250px;background:#E9ECF2;flex-direction:column;gap:14px}} .tb p{{margin:0;color:#7A8194;font-size:12px}}
.taskbar{{background:#1C1F26;border-radius:8px;padding:8px 12px;display:flex;gap:12px;align-items:center}} .t{{color:#ddd;font-size:12px}}
.tab{{background:#fff;border-radius:8px 8px 0 0;padding:8px 12px;display:flex;gap:8px;align-items:center;font-size:12px;width:200px}}
</style><h1>Dualo — tour 3</h1><p class="sub">Trois pistes en couleur, avec un mot « dualo » dessiné sur mesure, en situation : app iPhone, barre des tâches Windows, onglet du navigateur.</p>{"".join(rows)}'''
open("board.html","w",encoding="utf-8").write(html)
