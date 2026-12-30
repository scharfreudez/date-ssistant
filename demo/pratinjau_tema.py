# Rakit halaman coba tema (tampilan asli docs/ + data contoh dari tests/audit_ui.py). Pakai: python3 demo/pratinjau_tema.py <keluaran.html>
import os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); sys.path.insert(0, os.path.join(R, "tests"))
from audit_ui import MOCK
rd = lambda f: open(os.path.join(R, "docs", f), encoding="utf8").read(); safe = lambda t: t.replace("</script", "<\\/script")
body = re.search(r"<body>(.*?)<script src=\"config", rd("index.html"), re.S).group(1)
# Data contoh dibuat hidup: tindakan menghapus antreannya, avatar tersimpan selama halaman terbuka
HIDUP = r"""
(() => { const H = DATA.home, P = H.pending, base = window.fetch; H.lead.plan = null; H.lead.pending_members = 0; H.lead.open_duties = []; P.swapAsks = []; P.toVerify = P.toVerify.filter((i) => !i.for_name);
  P.toVerify.push({ id: 'v2', amount: 50000, title: 'Uang kas Desember', debtor_name: 'Gita Maharani' });
  const mine = H.people.find((p) => p.id === 'me');
  window.fetch = async (u, o) => {
    const f = o.body instanceof FormData, b = f ? { action: o.body.get('action') } : JSON.parse(o.body);
    if (b.action === 'rsvp.set') P.unconfirmed = P.unconfirmed.filter((e) => e.id !== b.event_id), events.filter((e) => e.id === b.event_id).forEach((e) => (e.my_status = b.status));
    if (b.action === 'duties.respond') P.dutiesPending = P.dutiesPending.filter((d) => d.id !== b.duty_id);
    if (b.action === 'payments.decide') P.toVerify.shift(), DATA['bills.list'].toApprove = [];
    if (b.action === 'profile.avatar') { mine.url = f ? URL.createObjectURL(o.body.get('file')) : null; mine.gen = !f && b.avatar.startsWith('gen:') ? b.avatar.slice(4) : null; }
    return base(u, f ? { body: JSON.stringify(b) } : o); };
})();
"""
h = ('<!DOCTYPE html>\n<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Uji coba tema Apple: DATE-ssistant</title>'
     '<meta name="claude:search" content="Halaman uji coba tema Apple untuk aplikasi DATE-ssistant: putih dengan teal, mint, dan peach, beranda antrean tindakan dengan wajah orang, transisi bertahap, dan pembuat avatar atau foto diri. Memakai tampilan asli aplikasi dengan data contoh; tema lain bisa dipilih dari menu titik tiga.">'
     '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Nunito:wght@400;600;700;800&family=Fredoka:wght@500;600;700&family=Playfair+Display:wght@600;700;800&display=swap"><style>' + rd("styles.css")
     + '\n.demo-note{max-width:800px;margin:0 auto;padding:8px 16px;font-size:13px;color:var(--muted)}</style></head><body><div class="demo-note">Data contoh. Perubahan di sini tidak tersimpan.</div>' + body)
for t in ("window.__ROLE='dl';window.__THEME='apple';window.DATE_CONFIG={apiUrl:'https://x/api',myjpccUrl:''};window.DEMO_LANG=()=>{};" + MOCK + HIDUP, rd("split.js"), rd("lang.js"), rd("app.js")):
    h += "<script>" + safe(t) + "</script>"
open(sys.argv[1], "w", encoding="utf8").write(h + "</body></html>")
