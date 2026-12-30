import asyncio, json, sys
from playwright.async_api import async_playwright
import os
DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs")
LANG = os.environ.get("UJI_LANG", "id")  # UJI_LANG=en: audit tampilan bahasa Inggris
SHOTS = os.environ.get("SHOTS_DIR", "/tmp/shots"); os.makedirs(SHOTS, exist_ok=True)

MOCK = r"""
window.__calls = {};
window.Telegram={WebApp:{initData:'x',initDataUnsafe:{},ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},
  HapticFeedback:{impactOccurred(){},notificationOccurred(){}},showConfirm(m,cb){cb(true)},openLink(){},requestWriteAccess(cb){cb(true)}}};
const ROLE = window.__ROLE || 'dl', LEAD = ROLE==='dl'||ROLE==='ct', THEME = window.__THEME || 'professional';
const now=Date.now(), iso=(h)=>new Date(now+h*3600e3).toISOString();
const names=['Andi Wijaya','Budi Santoso','Citra Lestari','Dewi Anggraini','Eka Putra','Fajar Nugroho','Gita Maharani','Hana Pratiwi'];
const roles=['ct','ct','dm','dm','dm','dm','probation','probation'];
const members=[{id:'me',name:'Ferdinand',role:ROLE,bot_started:true,username:'fer',status:'active',telegram_id:1}].concat(names.map((n,i)=>({id:'m'+i,name:n,role:roles[i],bot_started:i%3!==0,username:null,status:i===7?'inactive':'active',telegram_id:100+i})),[{id:'p1',name:'Yohana Siregar',role:'probation',bot_started:true,username:'yohana',status:'pending',telegram_id:555}]);
const ev=(id,t,h,k,my,o={})=>{const b={id,title:t,kind:k,starts_at:iso(h),location:'Kopi Tuku Cipete',description:o.d||null,absen_url:null,status:o.s||'scheduled',my_status:my,count:{hadir:5,tidak:1,belum:3}};
  return LEAD?Object.assign(b,{hadir:names.slice(0,5),tidak:[{name:names[5],reason:'lembur'}],belum:names.slice(6)}):b;};
const events=[ev('e1','DATE Mingguan',50,'date',null,{d:'Bahas khotbah: Entrusting Legacy'}),Object.assign(ev('e3','DATE Online',74,'date_online','hadir'),{location:null,online_url:'https://discord.gg/contoh-link'}),ev('e2','Hangout bowling',200,'hangout','hadir'),ev('e0','DATE Mingguan',-120,'date','hadir')];
const duties=[{id:'d1',event_id:'e1',role:'Konsumsi',notes:'Untuk ±15 orang',message_count:2,swaps:[{id:'sw1',from_member:'me',from_name:'Ferdinand',to_name:'Dewi Anggraini'}],assignees:[{member_id:'me',name:'Ferdinand',status:'pending',me:true},{member_id:'m2',name:'Citra Lestari',status:'confirmed',me:false}]},
  {id:'d4',event_id:'e1',role:'Firman / Sharing',notes:'Topik: Entrusting Legacy',message_count:0,assignees:[{member_id:'me',name:'Ferdinand',status:'confirmed',me:true}]},
  {id:'d2',event_id:'e1',role:'Fasilitator / Coach',notes:null,message_count:0,assignees:[{member_id:'m0',name:'Andi Wijaya',status:'confirmed',me:false}]},
  {id:'d3',event_id:'e2',role:'Konsumsi',notes:null,message_count:0,assignees:[{member_id:'m3',name:'Dewi Anggraini',status:'declined',reason:'ke luar kota',me:false},{member_id:'m4',name:'Eka Putra',status:'pending',me:false}]}];
const myDuties = LEAD?duties:duties.filter(d=>d.assignees.some(a=>a.me));
const evMap=Object.fromEntries(events.map(e=>[e.id,e]));
const PLAN=[['2027-01-14','offline',['Andi'],['Dewi Anggraini'],['Firman / Sharing']],['2027-01-28','online',['Citra'],[],[]],['2027-02-18','hangout',[],[],[]],['2027-03-11','libur',[],[],[]],['2027-03-18',null,[],[],[]]].map(([date,kind,firman,makan,mine])=>({date,kind,raw:'',firman:LEAD?firman:[],makan:LEAD?makan:[],mine}));
const DATA={
 home:{people:[{id:'me',name:'Ferdinand',gen:'0-0-1-0-0-0',url:null}].concat(names.map((n,i)=>({id:'m'+i,name:n,gen:i===4?null:[1,2,3,4,0,5,6,3][i]+'-'+i%4+'-'+[0,2,0,1,0,0,0,1][i]+'-'+i%3+'-'+(i+1)%4+'-'+i%4,url:null}))),config:{weekly_day:4,weekly_time:'19:30',default_location:'Brokoli House',discord_url:'https://discord.gg/contoh-link',myjpcc_url:''},lead:LEAD?{attendance:[{id:'e1',title:'DATE Mingguan',starts_at:iso(50),hadir:names.slice(0,5).map(name=>({name})),tidak:[{name:names[5],reason:'lembur'}],belum:names.slice(6).map(name=>({name}))}],pending_members:1,plan:{target:'2026-12-17',label:'Kamis, 17 Des'},open_duties:[{role:'Konsumsi',event:{id:'e1',title:'DATE Mingguan',starts_at:iso(50)},declined:['Dewi Anggraini'],pending:['Budi'],asked:['Hana']},{role:'',event:{id:'e2',title:'DATE Online',starts_at:iso(60)},declined:[],pending:[],asked:[]}]}:null,my_duties:[['2027-01-14','date',['Firman / Sharing'],'pending'],['2027-02-04','date',['Konsumsi'],'confirmed'],['2027-04-01','date',['Konsumsi'],null],['2027-06-10','date_online',['Firman / Sharing'],null]].map(([date,kind,roles,status])=>({date,kind,roles,status})),birthdays:[{name:'Contoh Hari Ini',month:12,day:22,in_days:0,me:false},{name:'Ferdinand',month:1,day:16,in_days:25,me:true}],me:{id:'me',name:'Ferdinand',role:ROLE,is_lead:LEAD,bot_started:ROLE!=='probation',telegram_id:123456789,bank_info:'BCA 1234567890 a.n. Ferdinand',notify_enabled:true,theme:THEME},
  pending:{outstanding:[{id:'i1',amount:150000,status:'unpaid',title:'Patungan kado ultah Andi',kind:'patungan',due_date:'2026-12-05',creditor_name:'Budi',bank:'BCA 999'},{id:'i2',amount:50000,status:'submitted',title:'Uang kas Desember 2026',kind:'kas',due_date:null,creditor_name:'Citra',bank:null}],
  outstandingUnpaidTotal:150000,unconfirmed:[events[0]],todayHadir:[],
  dutiesPending:[{id:'d1',role:'Konsumsi',event:evMap.e1,partners:['Citra Lestari']}],dutiesToday:[],
  toVerify:[{id:'v1',amount:75000,title:'Piutang makan malam',debtor_name:'Eka Putra'}].concat(ROLE==='dl'?[{id:'v2',amount:40000,title:'Tiket nonton',debtor_name:'Hana',for_name:'Gita Permata'}]:[]),
  swapAsks:[{id:'w1',role:'Firman / Sharing',notes:'Bahan Mazmur 23',from_name:'Citra Lestari',event:{id:'e1',title:'DATE Mingguan',starts_at:iso(50)}}]}},
 'members.obligations':{duties:[{id:'d1',role:'Konsumsi',event:'DATE Mingguan',starts_at:iso(50)}],owes:{count:1,total:50000},owed:{count:3,total:120000,to_approve:1},claims:{count:1,total:20000}},
 'duties.swap_answer':{ok:true,changed:true},
 'members.list':members,
 'members.detail':{member:{id:'m3',name:'Dewi Anggraini',role:'dm',status:'active',bot_started:false},outstanding:[{id:'o1',amount:50000,status:'unpaid',title:'Kas Desember'}],attendance:[{title:'DATE',starts_at:iso(-170),status:'hadir'},{title:'DATE',starts_at:iso(-338),status:'tidak'},{title:'DATE',starts_at:iso(-506),status:null}],duties:[{role:'Konsumsi',event:'DATE Mingguan',starts_at:iso(50),status:'declined'}]},
 'bills.list':{toPay:[
   {id:'i1',bill_id:'b9',amount:115500,items_amount:100000,charges_amount:15500,status:'unpaid',has_proof:false,creditor_id:'m0',bill:{kind:'bill',title:'Bakmi GM Kelapa Gading',place:'Bakmi GM Kelapa Gading',bill_date:'2026-12-06',due_date:'2026-12-05',created_at:'2026-12-06'},creditor_name:'Andi Wijaya',bank:'BCA 123 456 7890 a.n. Andi Wijaya'},
   {id:'i2',bill_id:'b8',amount:50000,status:'unpaid',has_proof:false,creditor_id:'m0',bill:{kind:'kas',title:'Kas Desember',due_date:null,created_at:'2026-12-01'},creditor_name:'Andi Wijaya',bank:'BCA 123 456 7890 a.n. Andi Wijaya'},
   {id:'i3',bill_id:'b7',amount:150000,status:'unpaid',has_proof:false,creditor_id:'m1',bill:{kind:'patungan',title:'Patungan kado ultah Andi',due_date:null,created_at:'2026-11-30'},creditor_name:'Budi Santoso',bank:null},
   {id:'i4',bill_id:'b6',amount:87000,status:'submitted',has_proof:true,creditor_id:'m1',bill:{kind:'bill',title:'Timezone',place:'Timezone',bill_date:'2026-11-28',created_at:'2026-11-28'},creditor_name:'Budi Santoso',bank:null},
   {id:'i5',bill_id:'b5',amount:42000,status:'paid',has_proof:true,creditor_id:'m1',bill:{kind:'bill',title:'Kopi Kenangan',place:'Kopi Kenangan',bill_date:'2026-11-20',created_at:'2026-11-20'},creditor_name:'Budi Santoso',bank:null}],
  toApprove:(ROLE==='dl'?[{id:'p2',amount:40000,note:null,created_at:iso(-2),debtor_name:'Hana',for_name:'Gita Permata',items:[{title:'Tiket nonton',amount:40000}]}]:[]).concat([{id:'p1',amount:202500,note:'BCA a.n. Eka Putra',created_at:iso(-3),debtor_name:'Eka Putra',items:[{title:'Bakmi GM Kelapa Gading',amount:115500},{title:'Kas Desember',amount:87000}]}]),
  managed:[{id:'b1',kind:'bill',title:'Bakmi GM Kelapa Gading',place:'Bakmi GM Kelapa Gading',bill_date:'2026-12-06',grand_total:346500,closed:false,mine:true,creditor_name:'Ferdinand',due_date:null,items:[{id:'v1',amount:115500,status:'submitted',has_proof:true,debtor_name:'Eka Putra'},{id:'v2',amount:75000,status:'paid',has_proof:true,debtor_name:'Fajar Nugroho'},{id:'v3',amount:75000,status:'unpaid',has_proof:false,debtor_name:'Gita Maharani'}]}]},
 'bills.detail':{bill:{id:'b1',kind:'bill',title:'Bakmi GM Kelapa Gading',place:'Bakmi GM Kelapa Gading',bill_date:'2026-12-06',subtotal:300000,discount:0,service_amount:15000,tax_amount:31500,adjust_amount:0,grand_total:346500,creditor_name:'Andi Wijaya',bank:'BCA 123 456 7890 a.n. Andi Wijaya',can_manage:true},
   lines:[{name:'Bakmi ayam jamur',qty:1,amount:45000,who:[{name:'Ferdinand',units:1,me:true}]},{name:'Pizza ukuran besar',qty:1,amount:120000,who:[{name:'Ferdinand',units:1,me:true},{name:'Citra Lestari',units:1},{name:'Eka Putra',units:1}]},{name:'Es teh manis',qty:3,amount:30000,who:[{name:'Citra Lestari',units:2},{name:'Eka Putra',units:1}]}],
   people:[{name:'Andi Wijaya',is_creditor:true,items_amount:105000,charges_amount:16275,total:121275,status:'penalang'},{name:'Citra Lestari',is_creditor:false,items_amount:60000,charges_amount:9300,total:69300,status:'unpaid'},{name:'Ferdinand',is_creditor:false,items_amount:85000,charges_amount:13175,total:98175,status:'submitted'}],receipt_url:null},
 'payments.proof_url':{url:'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22300%22 height=%22400%22%3E%3Crect width=%22300%22 height=%22400%22 fill=%22%23ddd%22/%3E%3C/svg%3E',payment:{id:'p1',amount:202500,status:'submitted',note:'BCA a.n. Eka Putra',can_decide:true}},
 'payments.decide':{ok:true,changed:true,status:'approved'},
 'events.list':{events,plan:PLAN},
 'duties.list':{events:LEAD?events:events.filter(e=>myDuties.some(d=>d.event_id===e.id)),duties:myDuties,plan:PLAN},
 'duties.swap_options':{assignees:[{id:'me',name:'Ferdinand',me:true},{id:'m2',name:'Citra Lestari',me:false}],candidates:['Andi Wijaya','Budi Santoso','Dewi Anggraini','Eka Putra','Fajar Nugroho','Gita Maharani','Hana Pratiwi','Irene Salim','Jova Tan','Lisda Wati'].map((n,i)=>({id:'c'+i,name:n}))},
 'duties.messages':{duty:duties[0],event:evMap.e1,assignees:[{name:'Ferdinand',status:'pending',me:true},{name:'Citra Lestari',status:'confirmed',me:false}],
   messages:[{id:'x1',body:'Aku bawa nasi kotak 15 porsi ya',created_at:iso(-5),name:'Citra Lestari',mine:false},{id:'x2',body:'Oke, aku bawa minuman + buah',created_at:iso(-4),name:'Ferdinand',mine:true}]},
 'resolutions.list':{year:2027,stage:window.__RSTAGE||'submitted',min_submit:3,max_per_cat:10,pool_min:3,can_nudge:LEAD,
   mine:[{id:'r1',category:'karier',content:'Lulus ujian Chartered Accountant',done:false,adopted:false},{id:'r2',category:'keuangan',content:'Lunasi KPR lebih cepat',done:true,adopted:false},{id:'r3',category:'kesehatan',content:'Lari 5K tiap minggu',done:false,adopted:true}],
   board:[{id:'me',name:'Ferdinand',stage:window.__RSTAGE||'submitted'},{id:'m0',name:'Andi Wijaya',stage:'final'},{id:'m1',name:'Budi Santoso',stage:'submitted'},{id:'m2',name:'Citra Lestari',stage:'draft'},{id:'m3',name:'Dewi Anggraini',stage:'none'}],
   counts:{none:1,draft:1,submitted:2,final:1}},
 'resolutions.pool':{locked:false,submitted:3,can_adopt:(window.__RSTAGE||'submitted')==='submitted',items:[{id:'p1',category:'kesehatan',content:'Lari 5K tiap minggu',adopt_count:2,adopted_by_me:true},{id:'p2',category:'kesehatan',content:'Tidur sebelum jam 11',adopt_count:0,adopted_by_me:false},{id:'p3',category:'keuangan',content:'Dana darurat 6x pengeluaran bulanan',adopt_count:1,adopted_by_me:false}]},
 'birthdays.list':{items:[{name:'Contoh Hari Ini',month:12,day:22,in_days:0,me:false},{name:'Contoh Besok dengan Nama yang Cukup Panjang',month:12,day:23,in_days:1,me:false},{name:'Ferdinand',month:7,day:13,in_days:203,me:true}]},
 'kas.home':{holder:{id:'me',name:'Ferdinand',me:ROLE==='dl'},my_bank:'BCA 123',saldo:1015000,events:[{id:'e1',title:'DATE Mingguan',starts_at:iso(50)}],payees:[{id:'me',name:'Ferdinand',has_bank:true},{id:'m3',name:'Dewi Anggraini',has_bank:false}],approvals:[{id:'dr3',kind:'patungan',title:'Bowling',total:300000,by:'Eka Putra'}],drafts:[{id:'dr1',kind:'patungan',title:'Makan malam',total:240000,status:'review',reason:'Total salah'},{id:'dr2',kind:'patungan',title:'Bioskop',total:90000,status:'waiting',creditor_name:'Citra Lestari'}],claims:[{id:'c1',title:'Snack DATE Mingguan',amount:185000,budget:160000,status:'submitted',mine:false,payee_self:false,payee_other:true,payee_label:'Toko Kue Manis',claimant_name:'Dewi Anggraini',bank:'BCA 1'},{id:'c2',title:'Kue ulang tahun Andi',amount:200000,status:'paid',mine:true,payee_self:true,to_confirm:true,has_payout:true,claimant_name:'Ferdinand'},{id:'c3',title:'Tisu',amount:20000,status:'needs_fix',reason:'Struk tidak jelas',mine:true,payee_self:true,claimant_name:'Ferdinand'}]},
};
window.fetch=async(u,o)=>{const b=typeof o.body==='string'?JSON.parse(o.body):{action:'upload'};window.__calls[b.action]=(window.__calls[b.action]||0)+1;
  await new Promise(r=>setTimeout(r,250));return new Response(JSON.stringify(DATA[b.action]||{ok:true}),{status:200});};
"""

AUDIT = r"""
() => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}; };
  const blend = (top, bot) => ({r: top.r*top.a + bot.r*(1-top.a), g: top.g*top.a + bot.g*(1-top.a), b: top.b*top.a + bot.b*(1-top.a), a: 1});
  const lum = (c) => { const f = (v) => { v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b); };
  const bgOf = (el) => { const stack=[]; let e=el; while(e){ const c=parse(getComputedStyle(e).backgroundColor); if(c && c.a>0) { stack.push(c); if (c.a>=1) break; } e=e.parentElement; }
    let res = {r:255,g:255,b:255,a:1}; for (let i=stack.length-1;i>=0;i--) res = blend(stack[i], res); return res; };
  const out = [];
  const all = document.querySelectorAll('body *');
  for (const el of all) {
    if (!['SCRIPT','STYLE'].includes(el.tagName) && [...el.childNodes].some(n => n.nodeType===3 && n.textContent.trim())) {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility==='hidden' || cs.display==='none' || el.closest('[hidden]') || el.disabled || el.closest('button:disabled')) continue;
      if (parseFloat(cs.opacity) < 0.6) continue;
      const fg = parse(cs.color); if (!fg) continue;
      const bg = bgOf(el); const f = blend(fg, bg);
      const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
      const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700;
      const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
      if (ratio < need) out.push({text: el.textContent.trim().slice(0,40), ratio: +ratio.toFixed(2), need, cls: el.className});
    }
  }
  return out;
}
"""

async def main():
    shots = "--shots" in sys.argv
    async with async_playwright() as p:
        b = await p.chromium.launch()
        problems = []; errors = []
        configs = [("professional","dl"),("clean","dl"),("dark","dl"),("cute","dl"),("classic","dl"),("motion","dl"),("motion","dm"),("apple","dl"),("apple","dm"),("professional","dm"),("dark","probation")]
        if os.environ.get("TEMA"): configs = [c for c in configs if c[0] in os.environ["TEMA"].split(",")]
        for theme, role in configs:
            for vp in [(390,844,2),(1280,800,1)]:
                # tema Apple: isi menyusul bertahap; animasi dimatikan supaya semua teks sudah terlihat saat diperiksa
                ctx = await b.new_context(viewport={"width":vp[0],"height":vp[1]}, device_scale_factor=vp[2], reduced_motion="reduce" if theme == "apple" else "no-preference")
                pg = await ctx.new_page()
                pg.on("pageerror", lambda e: errors.append(str(e)))
                await pg.route("**/telegram-web-app.js*", lambda r: r.fulfill(body="", content_type="text/javascript"))
                await pg.route("**/config.js*", lambda r: r.fulfill(body="window.DATE_CONFIG={apiUrl:'https://x/api',myjpccUrl:''}", content_type="text/javascript"))
                await pg.add_init_script(f"try{{localStorage.setItem('date_lang','{LANG}')}}catch(e){{}};window.__ROLE='{role}';window.__THEME='{theme}';" + MOCK)
                await pg.goto(f"file://{DOCS}/index.html"); await pg.wait_for_timeout(700)
                tabs = await pg.eval_on_selector_all(".tab", "els => els.map(e => e.dataset.tab)")
                for t in tabs:
                    await pg.click(f'.tab[data-tab="{t}"]'); await pg.wait_for_timeout(450)
                    if t == "money":
                        for seg in ["pay","approve","managed","claims"]:
                            await pg.click(f'[data-seg="{seg}"]'); await pg.wait_for_timeout(100)
                            for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], f"{t}/{seg}", x))
                    elif t == "resolutions":
                        for seg in ["mine","pool","status"]:
                            await pg.click(f'[data-rseg="{seg}"]'); await pg.wait_for_timeout(100)
                            for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], f"{t}/{seg}", x))
                    else:
                        for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], t, x))
                    hs = await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth || document.querySelector('#tabs').scrollWidth > document.querySelector('#tabs').clientWidth")
                    if hs: problems.append((theme, role, vp[0], t, "HORIZONTAL SCROLL"))
                    if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-{t}.png")
                # resolusi lewat menu (fitur tambahan)
                await pg.click("#menu-btn"); await pg.wait_for_timeout(250); await pg.click("#menu [data-goto=resolutions]"); await pg.wait_for_timeout(450)
                for seg in ["mine","pool","status"]:
                    if await pg.query_selector(f'[data-rseg="{seg}"]'):
                        await pg.click(f'[data-rseg="{seg}"]'); await pg.wait_for_timeout(100)
                        for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], f"resolutions/{seg}", x))
                if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-resolutions.png")
                # menu, chat sheet
                await pg.click(".tab[data-tab=home]"); await pg.wait_for_timeout(300)
                await pg.click("#menu-btn"); await pg.wait_for_timeout(300)
                for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "menu", x))
                if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-menu.png")
                if role in ("dl","ct"):
                    await pg.click("#menu [data-goto=team]"); await pg.wait_for_timeout(400)
                    for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "team", x))
                    if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-team.png", full_page=True)
                    await pg.click('[data-act=member]'); await pg.wait_for_timeout(500)
                    for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "member-sheet", x))
                    if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-member.png")
                    await pg.click("#sheet .sheet-head [data-close]"); await pg.wait_for_timeout(200)
                    await pg.click(".tab[data-tab=events]"); await pg.wait_for_timeout(300)
                    await pg.click("#fab"); await pg.wait_for_timeout(200); await pg.click("#sheet [data-act=new-event]"); await pg.wait_for_timeout(400)
                    await pg.click('#e-kind [data-k=date_online]'); await pg.wait_for_timeout(150)
                    for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "event-form", x))
                    if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-eventform.png")
                    await pg.click("#sheet .sheet-head [data-close]"); await pg.wait_for_timeout(200)
                    await pg.click("#menu-btn"); await pg.wait_for_timeout(250); await pg.click("#menu [data-act=settings]"); await pg.wait_for_timeout(400)
                    for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "settings", x))
                    if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-settings.png")
                    await pg.click("#sheet .sheet-head [data-close]"); await pg.wait_for_timeout(200)
                else:
                    await pg.click("#menu-btn"); await pg.wait_for_timeout(200)
                await pg.click(".tab[data-tab=duties]"); await pg.wait_for_timeout(400)
                await pg.click('[data-act=chat]'); await pg.wait_for_timeout(500)
                for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "chat", x))
                if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-chat.png")
                await pg.click("#sheet .sheet-head [data-close]"); await pg.wait_for_timeout(200)
                await pg.click('[data-act=duty-no]'); await pg.wait_for_timeout(400)
                for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "prompt-sheet", x))
                if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-prompt.png")
                await pg.click("#pb-cancel"); await pg.wait_for_timeout(200)
                # cari pengganti (tombol pada tugas yang belum ada permintaan: d4 / baris lead)
                await pg.evaluate("document.querySelector('[data-act=swap]')?.click()"); await pg.wait_for_timeout(500)
                for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "swap-sheet", x))
                if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-swap.png")
                await pg.evaluate("document.querySelector('#sheet .sheet-head [data-close]')?.click()"); await pg.wait_for_timeout(200)
                # FAQ lewat menu
                await pg.click("#menu-btn"); await pg.wait_for_timeout(250); await pg.click("#menu [data-act=faq]"); await pg.wait_for_timeout(350)
                await pg.evaluate("document.querySelector('.faq details')?.setAttribute('open','')")
                for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "faq", x))
                if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-faq.png")
                await pg.evaluate("document.querySelector('#sheet .sheet-head [data-close]')?.click()"); await pg.wait_for_timeout(200)
                await pg.click(".tab[data-tab=events]"); await pg.wait_for_timeout(400)
                if await pg.query_selector('[data-act=event-more]'):
                    await pg.click('[data-act=event-more]'); await pg.wait_for_timeout(400)
                    for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], "event-more", x))
                    if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-evmore.png")
                # ---- sheet keuangan (semua peran) ----
                async def sh(name, *clicks, fill=None):
                    for c in clicks:
                        await pg.click(c); await pg.wait_for_timeout(350)
                    if fill: await fill()
                    for x in await pg.evaluate(AUDIT): problems.append((theme, role, vp[0], name, x))
                    if shots and vp[0]==390: await pg.screenshot(path=f"{SHOTS}/{theme}-{role}-{name}.png")
                    await pg.click("#sheet .sheet-head [data-close]"); await pg.wait_for_timeout(200)
                await pg.evaluate("document.querySelector('#sheet:not([hidden]) .sheet-head [data-close]')?.click()"); await pg.wait_for_timeout(250)
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(100)
                await pg.click(".tab[data-tab=money]"); await pg.wait_for_timeout(300); await pg.click('[data-seg="pay"]'); await pg.wait_for_timeout(100)
                await sh("pay-sheet", '[data-act="pay"]')
                await sh("bill-detail", '[data-act="bill-detail"]')
                async def fill_receipt():
                    await pg.fill("#r-place", "Bakmi GM Kelapa Gading")
                    await pg.click('[data-person="m2"]'); await pg.wait_for_timeout(80)
                    await pg.fill('[data-line="0"] [data-f="name"]', "Pizza ukuran besar")
                    await pg.fill('[data-line="0"] [data-f="unit"]', "120000")
                    await pg.click('[data-line="0"] [data-share-all]'); await pg.wait_for_timeout(80)
                    await pg.click("#r-add"); await pg.wait_for_timeout(80)
                    await pg.fill('[data-line="1"] [data-f="name"]', "Es teh manis")
                    await pg.fill('[data-line="1"] [data-f="qty"]', "3"); await pg.dispatch_event('[data-line="1"] [data-f="qty"]', "change")
                    await pg.fill('[data-line="1"] [data-f="unit"]', "10000"); await pg.wait_for_timeout(80)
                    await pg.click('[data-line="1"] [data-share="me"]'); await pg.click('[data-line="1"] [data-share="me"]'); await pg.wait_for_timeout(80)
                    await pg.fill("#r-sub", "150000"); await pg.fill("#r-disc", "15000"); await pg.fill("#r-total", "148500"); await pg.wait_for_timeout(150)
                await sh("receipt-form", "#fab", *(['[data-act="add-money"]'] if role in ("dl","ct") else []), '[data-act="add-bill"]', '[data-act="new-receipt"]', fill=fill_receipt)
                if role in ("dl","ct"):
                    await pg.click(".tab[data-tab=home]"); await pg.wait_for_timeout(300); await sh("attendance", '[data-act="attendance"][data-group="belum"]')
                await pg.click(".tab[data-tab=home]"); await pg.wait_for_timeout(300); await sh("my-duties", '[data-act="my-duties"]'); await sh("add", "#fab")
                if role == "dl":
                    async def geser(): await pg.fill("#e-date", "2027-02-04"); await pg.wait_for_timeout(120)
                    await pg.click(".tab[data-tab=events]"); await pg.wait_for_timeout(300); await sh("event-moved", '[data-act=event-more]', '#sheet [data-act="edit-event"]', fill=geser)
                    await sh("deactivate", "#menu-btn", '#menu [data-goto="team"], #menu [data-act="team"]', '[data-act="member"][data-id="m3"]', '#m-off')
                    await pg.click(".tab[data-tab=home]"); await pg.wait_for_timeout(300)
                await sh("birthdays", "#menu-btn", '#menu [data-act="birthdays"]')
                await sh("profile", "#menu-btn", '#menu [data-act="edit-bank"]')
                await sh("avatar", "#menu-btn", '#menu [data-act="avatar"]', '#av-rnd')
                await ctx.close()
        # sticky + double tap
        ctx = await b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2); pg = await ctx.new_page()
        await pg.route("**/telegram-web-app.js*", lambda r: r.fulfill(body="", content_type="text/javascript"))
        await pg.route("**/config.js*", lambda r: r.fulfill(body="window.DATE_CONFIG={apiUrl:'https://x/api'}", content_type="text/javascript"))
        await pg.add_init_script("window.__ROLE='dl';" + MOCK)
        await pg.goto(f"file://{DOCS}/index.html"); await pg.wait_for_timeout(700)
        await pg.click(".tab[data-tab=events]"); await pg.wait_for_timeout(400)
        await pg.mouse.wheel(0, 900); await pg.wait_for_timeout(300)
        top = await pg.evaluate("document.querySelector('#tabs').getBoundingClientRect().top")
        print("tabbar top after scroll:", top)
        await pg.click(".tab[data-tab=duties]"); await pg.wait_for_timeout(400)
        await pg.evaluate("window.__calls={}")
        await pg.dblclick('[data-act="duty-yes"]'); await pg.wait_for_timeout(1200)
        print("double-tap duties.respond calls:", await pg.evaluate("window.__calls['duties.respond']"))
        await pg.click(".tab[data-tab=money]"); await pg.wait_for_timeout(300); await pg.click('[data-seg=approve]'); await pg.wait_for_timeout(200)
        await pg.click('[data-act="proof"][data-pay]'); await pg.wait_for_timeout(500)
        await pg.evaluate("window.__calls={}")
        await pg.dblclick('#sheet [data-act="decide"][data-accept="1"]'); await pg.wait_for_timeout(1500)
        print("double-tap payments.decide calls:", await pg.evaluate("window.__calls['payments.decide']"))
        await b.close()
        print("JS errors:", errors[:5])
        print("contrast/layout problems:", len(problems))
        for x in problems[:40]: print(x)
if __name__ == '__main__': asyncio.run(main())
