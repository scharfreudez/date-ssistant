# Uji tema Apple: sheet ditarik lewat kepalanya. Pakai: python3 tests/uji_tarik_sheet.py
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audit_ui import MOCK, DOCS
from playwright.async_api import async_playwright
gagal = 0
def cek(n, ok, info=""):
    global gagal; gagal += 0 if ok else 1; print("✅" if ok else "❌", n, info)
BOT = "document.querySelector('#sheet .sheet-panel').getBoundingClientRect().bottom - innerHeight"
HID = "document.querySelector('#sheet').hidden"
async def buka(b, theme="apple", reduce=False):
    ctx = await b.new_context(viewport={"width":390,"height":844}, reduced_motion="reduce" if reduce else "no-preference"); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: cek("tanpa error JS", False, str(e)))
    await pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith("file:") and "config.js" not in r.request.url else
                   r.fulfill(body="window.DATE_CONFIG={apiUrl:'https://x/api'}" if "config.js" in r.request.url else "", content_type="text/css" if "css" in r.request.url else "text/javascript"))
    await pg.add_init_script(f"window.__ROLE='dl';window.__THEME='{theme}';" + MOCK)
    await pg.goto(f"file://{DOCS}/index.html"); await pg.wait_for_timeout(600)
    return pg
async def acara(pg):
    await pg.click("#fab"); await pg.wait_for_timeout(350); await pg.click("#sheet [data-act=new-event]"); await pg.wait_for_timeout(450)
async def tarik(pg, dy, langkah, jeda, tahan=0, lepas=True):
    x, y = await pg.evaluate("(()=>{const r=document.querySelector('#sheet-title').getBoundingClientRect();return [r.left+20,r.top+r.height/2]})()")
    await pg.mouse.move(x, y); await pg.mouse.down()
    for i in range(1, langkah+1):
        await pg.mouse.move(x, y + dy*i/langkah); await pg.wait_for_timeout(jeda)
    if tahan: await pg.wait_for_timeout(tahan)
    if lepas: await pg.mouse.up()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await buka(b)
        await acara(pg)
        await tarik(pg, 100, 8, 16, tahan=150, lepas=False); y = await pg.evaluate(BOT)
        cek("mengikuti jari 1:1", abs(y-100) < 1.5, round(y,1)); await pg.mouse.up()
        await pg.wait_for_timeout(60); y1 = await pg.evaluate(BOT)
        await tarik(pg, 0, 1, 0, lepas=False); y2 = await pg.evaluate(BOT); await pg.wait_for_timeout(200); y3 = await pg.evaluate(BOT)
        cek("bisa ditangkap di tengah gerak, tanpa lompat", 0 < y2 <= y1 and abs(y3-y2) < 1.5, (round(y1,1), round(y2,1), round(y3,1)))
        await pg.mouse.up(); await pg.wait_for_timeout(900)
        cek("tarikan pelan & pendek: kembali ke tempat", abs(await pg.evaluate(BOT)) < .5 and not await pg.evaluate(HID))
        await tarik(pg, -200, 8, 16, tahan=100, lepas=False); y = await pg.evaluate(BOT); await pg.mouse.up()
        cek("ditarik ke atas: menahan seperti karet", -150 < y < -20, round(y,1)); await pg.wait_for_timeout(900)
        await tarik(pg, 90, 5, 8); await pg.wait_for_timeout(40)
        cek("lemparan pendek tapi cepat: tertutup", await pg.evaluate(HID)); await pg.wait_for_timeout(400)
        cek("salinan sheet dibersihkan", await pg.evaluate("document.querySelectorAll('.sheet-ghost').length") == 0)
        await acara(pg); cek("dibuka lagi: posisi normal", abs(await pg.evaluate(BOT)) < .5)
        await pg.evaluate("(()=>{const i=document.querySelector('#sheet-body input[type=text]');i.value='Isian';i.dispatchEvent(new Event('input',{bubbles:true}))})()")
        await tarik(pg, 500, 6, 8); await pg.wait_for_timeout(900)
        cek("form terisi: tarikan tidak menutup", not await pg.evaluate(HID) and abs(await pg.evaluate(BOT)) < .5)
        await pg.click("#sheet .sheet-head [data-close]"); await pg.wait_for_timeout(50); cek("tombol ✕ tetap menutup", await pg.evaluate(HID))
        await pg.context.close()
        pg = await buka(b, "professional"); await acara(pg); await tarik(pg, 200, 6, 10); await pg.wait_for_timeout(100)
        cek("tema lain tidak berubah (tidak bisa ditarik)", not await pg.evaluate(HID) and abs(await pg.evaluate(BOT)) < .5); await pg.context.close()
        pg = await buka(b, "apple", True); await acara(pg); await tarik(pg, 60, 6, 10, tahan=120); await pg.wait_for_timeout(50)
        cek("reduce motion: langsung kembali, tanpa pegas", abs(await pg.evaluate(BOT)) < .5); await pg.click("#sheet .sheet-head [data-close]")
        cek("reduce motion: tanpa salinan bergerak", await pg.evaluate("document.querySelectorAll('.sheet-ghost').length") == 0)
        await b.close()
    print("RINGKASAN:", "SEMUA LULUS" if not gagal else f"{gagal} gagal"); sys.exit(bool(gagal))
asyncio.run(main())
