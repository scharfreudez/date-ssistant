# Uji tema Apple: antrean di beranda, perpindahan wajah, dan avatar/foto diri. Pakai: python3 tests/uji_beranda_apple.py
import asyncio, io, os, subprocess, sys
from PIL import Image
from playwright.async_api import async_playwright
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); H = "/tmp/pratinjau_tema.html"; gagal = 0
subprocess.run([sys.executable, os.path.join(R, "demo/pratinjau_tema.py"), H], check=True)
def cek(n, ok, info=""):
    global gagal; gagal += 0 if ok else 1; print("✅" if ok else "❌", n, "" if ok else info)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for reduce in (False, True):
            t = "reduce motion: " if reduce else ""; err = []
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce" if reduce else "no-preference"); pg = await ctx.new_page()
            pg.on("pageerror", lambda e: err.append(str(e)))
            await pg.route("https://**", lambda r: r.fulfill(body="", content_type="text/css"))
            await pg.goto("file://" + H); await pg.wait_for_timeout(1500)
            teks = lambda s: pg.evaluate("(s)=>document.querySelector(s)?.textContent.trim()", s)
            n0 = int(await teks(".q-n")); await pg.dblclick(".hero [data-act=duty-yes]")
            if not reduce: cek("wajah berpindah antar kartu", await pg.wait_for_function("document.querySelectorAll('.fly').length >= 2", timeout=2000, polling="raf") is not None)
            await pg.wait_for_timeout(1400)
            cek(t + "jumlah berkurang satu", int(await teks(".q-n")) == n0 - 1, await teks(".q-n"))
            cek(t + "kartu utama berganti, yang selesai bertanda Beres", await teks(".hero .title") == "DATE Mingguan" and "Beres" in (await teks(".q-minis")), await teks(".hero .title"))
            cek(t + "tidak ada sisa animasi", await pg.evaluate("document.querySelectorAll('.fly,.view-ghost,.sheet-ghost').length + [...document.querySelectorAll('[data-tok]')].filter(e=>e.style.visibility).length") == 0)
            await pg.click(".tab[data-tab=duties]"); await pg.wait_for_timeout(900); await pg.click(".tab[data-tab=home]"); await pg.wait_for_timeout(900)
            cek(t + "tanda Beres hilang setelah pindah tab", "Beres" not in (await teks("#view")))
            await pg.click("#me-face"); await pg.wait_for_timeout(700); await pg.click('#av-tabs [data-p="0"]'); await pg.click('#av-opts [data-o="2"]'); await pg.click("#av-save"); await pg.wait_for_timeout(1300)
            cek(t + "avatar buatan tampil di sebelah nama", await pg.evaluate("document.querySelectorAll('#me-face svg circle').length") >= 5 and await pg.evaluate("document.querySelector('#sheet').hidden"))
            f = io.BytesIO(); Image.new("RGB", (1200, 1800), "#777").save(f, "PNG")
            await pg.click("#me-face"); await pg.wait_for_timeout(500); await pg.set_input_files("#av-file", {"name": "saya.png", "mimeType": "image/png", "buffer": f.getvalue()}); await pg.wait_for_timeout(500)
            await pg.click("#av-save"); await pg.wait_for_timeout(1300)
            cek(t + "foto dipotong persegi 320 px dan tampil", await pg.evaluate("(()=>{const i=document.querySelector('#me-face img');return !!i&&i.naturalWidth===320&&i.naturalHeight===320})()"))
            await pg.evaluate("document.querySelector('#me-face img').src='data:image/png;base64,xx'"); await pg.wait_for_timeout(200)
            cek(t + "foto gagal dimuat: kembali ke inisial", await teks("#me-face") == "F", await teks("#me-face"))
            cek(t + "tanpa error JS", not err, err); await ctx.close()
        await b.close()
    print("RINGKASAN:", "SEMUA LULUS" if not gagal else f"{gagal} gagal"); sys.exit(bool(gagal))
asyncio.run(main())
