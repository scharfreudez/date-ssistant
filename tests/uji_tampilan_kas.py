# Uji tampilan uang kas di halaman demo (HP 390 px): kompres, tempel teks, cek akhir, bayar, laporan.
import asyncio,os,random,sys
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0,os.path.dirname(__file__))
from audit_ui import AUDIT
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');T=os.environ.get('SHOTS_DIR','/tmp/k');os.makedirs(T,exist_ok=True)
random.seed(1);im=Image.effect_noise((3000,4000),40).convert('RGB');im.save(T+'/foto.jpg',quality=95);im.crop((0,0,1080,2000)).save(T+'/bukti.png')
bad=0
def ok(n,c,i=''):
    global bad;bad+=not c;print(('✅ ' if c else '❌ ')+n+('' if c else f' → {i}'))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();c=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2);g=await c.new_page();er=[]
        g.on('pageerror',lambda e:er.append(str(e)));await g.goto('file://'+os.path.abspath(R+'/demo/coba-kas.html'));await g.wait_for_timeout(900)
        async def shot(n):
            await g.wait_for_timeout(350);await g.screenshot(path=f'{T}/{n}.png')
            a=await g.evaluate(AUDIT);ok('kontras & lebar '+n,not a and not await g.evaluate('document.documentElement.scrollWidth>innerWidth'),a[:4])
        async def role(v): await g.select_option('#demo-me',v);await g.wait_for_timeout(700)
        body=lambda:g.inner_text('#sheet-body')
        await shot('1-uang')
        await g.click('[data-seg=claims]');await g.click('[data-act=claim-new]');await g.select_option('#cl-event','e2');await g.fill('#cl-amt','95000')
        await g.select_option('#cl-payee','other');await g.fill('#cl-bank','BCA');await g.fill('#cl-acc','1234567890');await g.fill('#cl-hold','Toko Kue Manis');await g.set_input_files('[data-pick]',T+'/foto.jpg');await g.wait_for_selector('[data-size]:not([hidden])');t=await g.inner_text('[data-size]');print('   ',t,os.path.getsize(T+'/foto.jpg')//1024,'KB')
        ok('Foto dikecilkan otomatis','jadi' in t,t);await shot('2-klaim')
        await g.click('#cl-go');await g.wait_for_selector('#rv-run');t=await body();ok('Klaim mirip terdeteksi & ditahan','Mirip klaim Andi' in t and 'Toko Kue Manis' in t and await g.is_disabled('#rv-run'),t);await shot('3-cek-klaim')
        await g.check('#rv-ok');await g.click('#rv-run');await g.wait_for_timeout(700)
        await g.click('[data-act=claim-img]');await g.wait_for_selector('.img-over');await g.click('.img-over button')
        await g.click('#fab');await g.click('[data-act=add-bill]');await g.click('[data-act=new-split]');await g.wait_for_selector('#sp-text');await g.fill('#sp-title','Bakmi GM')
        await g.click('#sp-names');ok('Isi nama anggota',(await g.input_value('#sp-text')).startswith('Ferdinand: \nSari: '))
        await g.fill('#sp-text','Dewi: Rp 90.000 (Bakmi ayam, es teh)\n- **Andi**: 80rb (Bakmi bakso)\n3. Budi 70,000 - 2 pangsit, jus\nBudy 5.000\nTotal: 240.000');await shot('4-teks')
        await g.fill('#sp-total','240000');await g.click('#sp-go');await g.wait_for_selector('#rv-run')
        t=await body();ok('Salah nama & selisih terdeteksi, tidak bisa jalan','Budy' in t and 'lebih Rp5.000' in t and await g.is_disabled('#rv-run'),t);await shot('5-cek-salah')
        await g.click('#rv-edit');await g.wait_for_selector('#sp-text');await g.fill('#sp-text','Dewi: 90.000 (Bakmi ayam, es teh)\nAndi: 80.000 (Bakmi bakso)\nBudi: 70.000 (2 pangsit, jus)');await g.click('#sp-go');await g.wait_for_selector('#rv-run')
        t=await body();ok('Setelah diperbaiki bersih, pesanan tampil','Tidak ada masalah' in t and '2 pangsit, jus' in t and not await g.is_disabled('#rv-run'),t);await shot('6-cek-bersih');await g.click('#rv-run');await g.wait_for_timeout(700)
        await role('m1');await shot('7-ferdinand');await g.click('[data-seg=claims]');await g.click('[data-act=claim-pay] >> nth=0');await g.set_input_files('[data-pick]',T+'/bukti.png');await g.wait_for_selector('#pc-go:not([disabled])');await shot('8-bayar')
        await g.click('#pc-go');await g.wait_for_timeout(700);await role('m3');await g.click('[data-seg=claims]');await g.wait_for_timeout(300);await shot('9-diterima');await g.click('[data-act=claim-ok]');await g.wait_for_timeout(600)
        await g.click('[data-act=kas-report]');await g.wait_for_timeout(500);t=await body();ok('Laporan 600.000 − 95.000','Rp505.000' in t,t);await shot('10-laporan');await g.click('.sheet-head [data-close]')
        await role('m2');await g.click('#fab');await g.click('[data-act=add-money]');await g.click('[data-act=add-bill]');await g.click('[data-act=new-split]');await g.click('[data-k=kas]');await g.fill('#sp-each','150000');await g.click('#sp-fill');await g.fill('#sp-title','Iuran kas Jan–Mar 2027');await g.click('#sp-go');await g.wait_for_selector('#rv-run');ok('Iuran dobel dicegah','sudah pernah dibuat' in await body());await shot('11-kas-dobel')
        await g.click('.sheet-head [data-close]');await role('m3');await g.click('#fab');await shot('12-tambah');await g.click('[data-act=add-bill]');await shot('12b-tagihan')
        await g.click('[data-act=new-split]');await g.fill('#sp-title','Bowling');await g.fill('#sp-text','Dewi: 50.000 (main)\nAndi: 50.000 (main)\nTotal: 100.000');await g.fill('#sp-total','100000');await g.select_option('#sp-cr','m4');await g.click('#sp-go');await g.wait_for_selector('#rv-run')
        ok('Untuk orang lain: minta persetujuan','Minta persetujuan Andi' in await g.inner_text('#rv-run'));await g.click('#rv-run');await g.wait_for_timeout(700);await role('m4');await shot('13-andi')
        await g.click('[data-seg=claims]');await g.click('[data-act=draft-answer]');await g.wait_for_selector('#an-ok');await shot('14-setujui');await g.click('#an-ok');await g.wait_for_timeout(700);ok('Disetujui → tagihan Andi jadi',await g.locator('text=Bowling').count()>0)
        for a in ['new-receipt','new-bill','add-pay','claim-new']:
            await g.click('.tab[data-tab=home]');await g.wait_for_timeout(300);await g.click('#fab')
            if a.startswith('new-'): await g.click('#sheet [data-act=add-bill]')
            await g.click(f'#sheet [data-act={a}]');await g.wait_for_timeout(500);ok('Tombol + dari Beranda: '+a,(await g.is_visible('#sheet')) or a=='add-pay',er)
            if await g.is_visible('#sheet'): await g.click('.sheet-head [data-close]')
        ok('Tidak ada error halaman',not er,er);await b.close()
    print('RINGKASAN:', 'SEMUA LULUS' if not bad else f'{bad} gagal');sys.exit(bool(bad))
if __name__=='__main__': asyncio.run(main())
