"""Tampilan Paket 1 audit peran: tugas kosong, permintaan pengganti, tanggal berubah, acara dobel, nonaktifkan anggota, bukti yang pesannya gagal terkirim.
Pakai: python3 tests/uji_paket1.py [--shots]"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from audit_ui import AUDIT, DOCS, MOCK
from playwright.async_api import async_playwright
bad = 0
def ok(n, c, i=""):
    global bad; bad += 0 if c else 1; print(("✅ " if c else "❌ ") + n + ("" if c else f" → {i}"))
HOOK = """
window.__say=[]; window.__yes=true; window.__sent=[]; window.__reply={};
const W=window.Telegram&&window.Telegram.WebApp; if(W) W.showConfirm=(m,cb)=>{ if(m.length>256) throw new Error('kepanjangan'); window.__say.push(m); cb(window.__yes); };
const f0=window.fetch; window.fetch=async(u,o)=>{ if(typeof o.body==='string'){ const b=JSON.parse(o.body); window.__sent.push(b); const r=window.__reply[b.action]; if(r){ const x=typeof r==='function'?r(b):r; if(x) return new Response(JSON.stringify(x.body),{status:x.status||200}); } } else { const r=window.__reply.upload; if(r) return new Response(JSON.stringify(r.body),{status:200}); } return f0(u,o); };
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for theme in ("apple", "professional"):
            for role in ("dl", "dm"):
                T = f"[{theme}/{role}]"
                pg = await b.new_page(viewport={"width": 390, "height": 844}); err = []
                pg.on("pageerror", lambda e: err.append(str(e)))
                await pg.route("https://**", lambda r: r.fulfill(body="", content_type="text/css"))
                await pg.route("**/config.js*", lambda r: r.fulfill(body="window.DATE_CONFIG={apiUrl:'https://x/api'}", content_type="text/javascript"))
                await pg.add_init_script(f"window.__ROLE='{role}';window.__THEME='{theme}';" + MOCK + HOOK)
                await pg.goto(f"file://{DOCS}/index.html"); await pg.wait_for_timeout(1300)
                view = lambda: pg.inner_text("#view"); sent = lambda a: pg.evaluate("(a)=>window.__sent.filter(x=>x.action===a)", a); toast = lambda: pg.inner_text("#toast")
                async def tab(k): await pg.click(f".tab[data-tab={k}]"); await pg.wait_for_timeout(600)
                h = await view()
                ok(f"{T} Permintaan menggantikan ada di Beranda", "Firman / Sharing" in h and "Citra Lestari" in h and await pg.query_selector('[data-act="ask-yes"]'), h[:300])
                ok(f"{T} Tugas kosong hanya untuk DL/CT", ("Belum ada petugas" in h) == (role == "dl"), h[:400])
                ok(f"{T} Transfer untuk penerima nonaktif hanya untuk DL", ("Hana" in h) == (role == "dl"))
                await tab("duties"); ok(f"{T} Permintaan juga ada di tab Jadwal", "Menggantikan Citra Lestari" in await view())
                await pg.click('[data-act="ask-yes"]'); await pg.wait_for_timeout(800); r = await sent("duties.swap_answer")
                ok(f"{T} Saya ambil terkirim sekali", len(r) == 1 and r[0]["accept"] is True and r[0]["id"] == "w1", r)
                await tab("duties"); await pg.evaluate("window.__say=[]"); await pg.click('[data-act="ask-no"]'); await pg.wait_for_timeout(900); r = await sent("duties.swap_answer")
                ok(f"{T} Tidak bisa menanyakan dulu", len(r) == 2 and r[1]["accept"] is False and await pg.evaluate("window.__say.length") == 1, r)
                # Tidak bisa hadir padahal bertugas
                await pg.evaluate("window.__say=[]; window.__reply['rsvp.set']={body:{ok:true,dropped:[{id:'d1',role:'Konsumsi'}],still_declined:[]}}"); await tab("home")
                await pg.evaluate("""document.body.insertAdjacentHTML('beforeend','<button id="uji" data-act="rsvp" data-id="e1" data-status="tidak">x</button>')"""); await pg.evaluate("document.getElementById('uji').click()"); await pg.wait_for_timeout(1500)
                ok(f"{T} Tidak bisa hadir: tugasnya disebut dan pengganti ditawarkan", "Konsumsi" in " ".join(await pg.evaluate("window.__say")) and await pg.evaluate("!document.getElementById('sheet').hidden") and len(await sent("duties.swap_options")) == 1, await pg.evaluate("window.__say"))
                await pg.keyboard.press("Escape"); await pg.evaluate("document.querySelector('#sheet:not([hidden]) [data-close]')?.click(); document.getElementById('uji').remove()"); await pg.wait_for_timeout(500)
                # Bukti tersimpan, pesan gagal
                await pg.evaluate("window.__reply.upload={body:{ok:true,notified:false,to:'Budi'}}"); await tab("money"); await pg.click('[data-seg="pay"]'); await pg.wait_for_timeout(200); await pg.click('[data-act="pay"]'); await pg.wait_for_timeout(500)
                await pg.set_input_files('#sheet input[type=file]', {"name": "a.png", "mimeType": "image/png", "buffer": bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf00000301010018dd8db00000000049454e44ae426082")}); await pg.wait_for_timeout(700); await pg.click("#pay-send"); await pg.wait_for_timeout(500)
                ok(f"{T} Pesan ke penerima gagal: diberi tahu, bukan error", "Budi" in await toast() and "tersimpan" in await toast(), await toast())
                if role == "dl":
                    await pg.click('[data-seg="approve"]'); await pg.wait_for_timeout(300); ok(f"{T} Approve menandai penerima nonaktif", "Untuk Gita Permata, sudah nonaktif" in await view())
                    # tanggal berubah
                    await tab("events"); await pg.click('[data-act=event-more]'); await pg.wait_for_timeout(500); await pg.click('#sheet [data-act="edit-event"]'); await pg.wait_for_timeout(600)
                    d0, hid = await pg.input_value("#e-date"), lambda: pg.evaluate("document.getElementById('e-moved').hidden")
                    before = await hid(); await pg.fill("#e-date", "2027-02-04"); after = await hid(); ok(f"{T} Peringatan muncul hanya saat tanggal berubah", before and not after)
                    ok(f"{T} Kotak Kabari ulang disembunyikan karena otomatis", await pg.evaluate("document.getElementById('e-bc').closest('.check').hidden"))
                    x = await pg.evaluate(AUDIT); ok(f"{T} Peringatan terbaca dan muat", not x, x)
                    if "--shots" in sys.argv: await pg.screenshot(path=f"/tmp/p1-{theme}-moved.png")
                    await pg.fill("#e-date", d0); ok(f"{T} Dikembalikan: peringatan hilang", await hid())
                    await pg.fill("#e-date", "2026-12-01"); await pg.click("#e-save"); await pg.wait_for_timeout(400); ok(f"{T} Tanggal lampau ditolak di form", "sudah lewat" in await toast() and not await sent("events.update"), await toast())
                    await pg.fill("#e-date", "2027-02-04"); await pg.evaluate("window.__reply['events.update']=(b)=>b.allow_same_day?{body:{event:{},sent:7,moved:true}}:{status:409,body:{error:'Sudah ada acara di tanggal itu: DATE Mingguan'}}; window.__say=[]; window.__yes=false")
                    await pg.click("#e-save"); await pg.wait_for_timeout(600); ok(f"{T} Tanggal terisi: ditanya, dan Batal tidak menyimpan", len(await sent("events.update")) == 1 and await pg.evaluate("!document.getElementById('sheet').hidden") and "Tetap simpan" in (await pg.evaluate("window.__say"))[0])
                    await pg.evaluate("window.__yes=true"); await pg.click("#e-save"); await pg.wait_for_timeout(900); r = await sent("events.update"); ok(f"{T} Lanjut: tersimpan dan jumlah yang dikabari disebut", len(r) == 3 and r[2].get("allow_same_day") and "7 orang dikabari" in await toast(), await toast())
                    # nonaktifkan
                    await pg.wait_for_timeout(400); await pg.click("#menu-btn"); await pg.wait_for_timeout(300); await pg.click('#menu [data-goto="team"], #menu [data-act="team"]'); await pg.wait_for_timeout(700); await pg.click('[data-act="member"][data-id="m3"]'); await pg.wait_for_timeout(700); await pg.click("#m-off"); await pg.wait_for_timeout(700)
                    s = await pg.inner_text("#sheet-body"); ok(f"{T} Tanggungan tampil sebelum menonaktifkan", all(k in s for k in ("Konsumsi", "Rp50.000", "Rp120.000", "Rp20.000")) and not await sent("members.set_status"), s)
                    x = await pg.evaluate(AUDIT); ok(f"{T} Daftar tanggungan terbaca dan muat", not x, x)
                    if "--shots" in sys.argv: await pg.screenshot(path=f"/tmp/p1-{theme}-off.png")
                    await pg.click("#m-off-go"); await pg.wait_for_timeout(600); r = await sent("members.set_status"); ok(f"{T} Baru dinonaktifkan setelah ditekan", len(r) == 1 and r[0]["status"] == "inactive", r)
                # form struk yang sudah ditutup tidak boleh ikut jalan saat mengetik di form lain
                await pg.evaluate("document.querySelector('#sheet:not([hidden]) [data-close]')?.click()"); await pg.wait_for_timeout(500); await tab("home"); await pg.click("#fab"); await pg.wait_for_timeout(300)
                for c in (['[data-act="add-money"]'] if role == "dl" else []) + ['[data-act="add-bill"]', '[data-act="new-receipt"]']: await pg.click(c); await pg.wait_for_timeout(400)
                await pg.fill("#r-sub", "1000"); await pg.click("#sheet .sheet-head [data-close]"); await pg.wait_for_timeout(500); await pg.click("#menu-btn"); await pg.wait_for_timeout(300); await pg.click('#menu [data-act="edit-bank"]'); await pg.wait_for_timeout(500)
                await pg.locator("#sheet input[type=text]").first.fill("Uji"); await pg.wait_for_timeout(200)
                ok(f"{T} Tanpa error JS", not err, err); await pg.close()
        await b.close()
    print("RINGKASAN: " + ("SEMUA LULUS" if not bad else f"{bad} GAGAL")); sys.exit(1 if bad else 0)
asyncio.run(main())
