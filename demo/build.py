# Rakit halaman uji coba satu file: tampilan asli (docs/) + server tiruan. Pakai: python3 demo/build.py → demo/coba-kas.html
import subprocess,re,os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');rd=lambda p:open(os.path.join(R,p),encoding='utf8').read()
entry=os.path.join(R,'demo/_e.ts');open(entry,'w').write('import {reviewBill,reviewClaim,splitKey} from "../supabase/functions/date/review.ts";(window as any).DATE_REVIEW={reviewBill,reviewClaim,splitKey};')
subprocess.run(['npx','--yes','esbuild@0.24.0',entry,'--bundle','--format=iife','--charset=utf8','--outfile='+os.path.join(R,'demo/_r.js')],check=True,capture_output=True)
review=rd('demo/_r.js');os.remove(entry);os.remove(os.path.join(R,'demo/_r.js'))
body=re.search(r'<body>(.*?)<script src="config',rd('docs/index.html'),re.S).group(1)
safe=lambda s:s.replace('</script','<\\/script')
bar='''<div class="demo"><div><b>Uji coba, data contoh</b><label for="demo-me">Lihat sebagai</label><select id="demo-me"><option value="m3">Dewi (anggota)</option><option value="m1">Ferdinand (pemegang kas)</option><option value="m2">Sari (Core Team)</option><option value="m4">Andi (anggota)</option></select></div><div id="demo-n" role="status" hidden></div></div>'''
css='''
.demo{max-width:800px;margin:0 auto;padding:10px 14px;background:#FFEBC2;color:#4A2C00;font-size:14px}.demo>div:first-child{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.demo select{width:auto;flex:1;min-width:170px;padding:8px;background:#fff;color:#0F1B2D;border-color:#6B4000}
#demo-n{margin-top:8px;padding:8px 10px;border-radius:10px;background:#fff}
.demo-c{position:fixed;inset:0;z-index:80;background:rgba(10,15,13,.5);display:grid;place-items:center;padding:20px}.demo-c>div{background:var(--surface);color:var(--text);border:2px solid var(--ink);border-radius:14px;padding:16px;max-width:360px}'''
js='''
window.DEMO_ME="m3";let nq=[];
window.DEMO_NOTIF=(n,t)=>{nq=[[n,t],...nq].slice(0,2);const e=document.getElementById("demo-n");e.hidden=false;e.replaceChildren(...nq.map(([a,b])=>{const d=document.createElement("div"),s=document.createElement("b");s.textContent="Telegram "+a+": ";d.append(s,b);return d;}));};
window.DEMO_CONFIRM=(m,cb)=>{const o=document.createElement("div");o.className="demo-c";o.setAttribute("role","dialog");const b=document.createElement("div"),p=document.createElement("p"),a=document.createElement("div");p.textContent=m;a.className="actions";[["Ya",true],["Tidak",false]].forEach(([t,v])=>{const x=document.createElement("button");x.className=v?"btn primary":"btn";x.textContent=t;x.onclick=()=>{o.remove();cb(v);};a.append(x);});b.append(p,a);o.append(b);document.body.append(o);a.firstChild.focus();};
window.DEMO_TEMPLATE=()=>window.DEMO_NOTIF("(uji coba)","file template dikirim di chat Claude, karena halaman ini tidak bisa mengunduh.");
document.getElementById("demo-me").onchange=(e)=>{window.DEMO_ME=e.target.value;window.DEMO_RELOAD();};
'''
app=rd('docs/app.js');k=app.rindex('  boot();');app=app[:k]+'  window.DEMO_RELOAD = async () => { if (!$("#sheet").hidden) closeSheet(); state.members = null; state.moneySeg = "pay"; await load.home(); await load.bills(); await show(state.tab === "home" ? "home" : "money"); };\n  boot().then(() => show("money"));'+app[k+len('  boot();'):]
html='<!DOCTYPE html>\n<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Uji coba uang kas DATE</title><meta name="claude:search" content="Halaman uji coba aplikasi DATE-ssistant bagian uang: klaim ke kas, tagihan dari Excel atau AI, cek akhir sebelum dijalankan, dan laporan kas. Memakai data contoh dan bisa dilihat sebagai anggota atau pemegang kas."><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"><style>'+rd('docs/styles.css')+css+'</style></head><body>'+bar+body
for s in (review,rd('demo/mock.js'),js,rd('docs/xlsx.js'),app): html+='<script>'+safe(s)+'</script>'
open(os.path.join(R,'demo/coba-kas.html'),'w',encoding='utf8').write(html+'</body></html>');print(len(html)//1024,'KB')
