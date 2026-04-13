const express = require('express')
const cors = require('cors')
const path = require('path')
const fs = require('fs')

const app = express()
app.use(cors())
app.use(express.json({limit: '10mb'}))
app.use(express.static(path.join(__dirname, 'dist')))

// ─── DATABASE (JSON file) ──────────────────────────────────────────────────────
// Na Railway shranimo v /tmp (ephemeral) ali lokalno pri razvoju
const DB_FILE = process.env.RAILWAY_ENVIRONMENT
  ? path.join('/tmp', 'profiles.json')
  : path.join(__dirname, 'profiles.json')

function loadDb() {
  if(!fs.existsSync(DB_FILE)) return {profiles:[]}
  try { return JSON.parse(fs.readFileSync(DB_FILE,'utf8')) }
  catch(e) { return {profiles:[]} }
}

function saveDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2))
}

const ADMIN_KEY = 'insights2024'
function requireAdmin(req, res, next) {
  if(req.headers['x-admin-key'] !== ADMIN_KEY) return res.status(401).json({error:'Unauthorized'})
  next()
}

// ─── CLIENT SUBMIT ────────────────────────────────────────────────────────────
app.post('/api/submit', (req, res) => {
  const { ime, email, podjetje, answers } = req.body
  if(!ime || !answers) return res.status(400).json({error:'Manjkajoči podatki'})
  const data = loadDb()
  const id = Date.now()
  data.profiles.push({id, ime, email:email||'', podjetje:podjetje||'', answers, texts:{}, created_at:new Date().toISOString()})
  saveDb(data)
  res.json({success:true, id})
})

// ─── ADMIN: LIST PROFILES ─────────────────────────────────────────────────────
app.get('/api/admin/profiles', requireAdmin, (req, res) => {
  const data = loadDb()
  res.json({profiles: [...data.profiles].reverse()})
})

// ─── ADMIN: SAVE TEXT ─────────────────────────────────────────────────────────
app.post('/api/admin/save-text', requireAdmin, (req, res) => {
  const { profileId, sectionId, text } = req.body
  const data = loadDb()
  const profile = data.profiles.find(p=>p.id===profileId)
  if(!profile) return res.status(404).json({error:'Profil ni najden'})
  if(!profile.texts) profile.texts = {}
  profile.texts[sectionId] = text
  saveDb(data)
  res.json({success:true})
})

// ─── API PROXY ────────────────────────────────────────────────────────────────
app.post('/api/claude', async (req, res) => {
  // API ključ: najprej env variable (Railway), nato iz requestа (lokalno)
  const { apiKey: clientKey, system, prompt } = req.body
  const apiKey = process.env.ANTHROPIC_API_KEY || clientKey
  if (!apiKey) return res.status(400).json({ error: 'API ključ ni nastavljen.' })
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 900,
        system: system,
        messages: [{ role: 'user', content: prompt }]
      })
    })
    const data = await response.json()
    if (data.error) return res.status(400).json({ error: data.error.message })
    const text = data.content?.map(b => b.text || '').join('') || ''
    res.json({ text })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Endpoint da frontend ve ali je API ključ že nastavljen na serverju
app.get('/api/has-key', (req, res) => {
  res.json({ hasKey: !!process.env.ANTHROPIC_API_KEY })
})

// ─── PDF GENERATOR ────────────────────────────────────────────────────────────
app.post('/api/pdf', async (req, res) => {
  const puppeteer = require('puppeteer')
  const { execSync } = require('child_process')
  const fs = require('fs')
  const os = require('os')
  const path = require('path')
  const { profileData } = req.body

  try {
    const { coverHtml, contentHtml } = generatePdfHtml(profileData)
    const tmpDir = os.tmpdir()
    const ts = Date.now()
    const coverPath = path.join(tmpDir, `cover-${ts}.pdf`)
    const contentPath = path.join(tmpDir, `content-${ts}.pdf`)
    const finalPath = path.join(tmpDir, `final-${ts}.pdf`)

    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security']
    })

    // 1. Naslovnica — brez margina, polna stran
    const coverPage = await browser.newPage()
    await coverPage.setViewport({width: 794, height: 1123})
    await coverPage.setContent(coverHtml, { waitUntil: 'domcontentloaded', timeout: 10000 })
    await new Promise(r => setTimeout(r, 800))
    const coverPdf = await coverPage.pdf({
      format: 'A4', printBackground: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
    })
    fs.writeFileSync(coverPath, coverPdf)

    // 2. Vsebinske strani
    const contentPage = await browser.newPage()
    await contentPage.setViewport({width: 794, height: 1123})
    await contentPage.setContent(contentHtml, { waitUntil: 'domcontentloaded', timeout: 15000 })
    await new Promise(r => setTimeout(r, 1200))
    const contentPdf = await contentPage.pdf({
      format: 'A4', printBackground: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
    })
    fs.writeFileSync(contentPath, contentPdf)
    await browser.close()

    // 3. Združi z qpdf
    const safeName = profileData.ime.replace(/ /g,'-').replace(/[čšžČŠŽ]/g, c => ({č:'c',š:'s',ž:'z',Č:'C',Š:'S',Ž:'Z'}[c]||c))
    try {
      execSync(`qpdf --empty --pages "${coverPath}" "${contentPath}" -- "${finalPath}"`)
      const finalPdf = fs.readFileSync(finalPath)
      ;[coverPath, contentPath, finalPath].forEach(p => { try { fs.unlinkSync(p) } catch(e){} })
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="insights-${safeName}.pdf"`)
      res.send(finalPdf)
    } catch(mergeErr) {
      // qpdf ni na voljo — pošlji content brez naslovnice
      console.log('qpdf ni dostopen, instaliraj z: brew install qpdf')
      ;[coverPath].forEach(p => { try { fs.unlinkSync(p) } catch(e){} })
      const finalPdf = fs.readFileSync(contentPath)
      ;[contentPath].forEach(p => { try { fs.unlinkSync(p) } catch(e){} })
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="insights-${safeName}.pdf"`)
      res.send(finalPdf)
    }
  } catch (err) {
    console.error('PDF error:', err)
    res.status(500).json({ error: err.message })
  }
})


// ─── PDF HTML TEMPLATE ────────────────────────────────────────────────────────

// ─── PDF HELPER FUNCTIONS ─────────────────────────────────────────────────────
const CLR_PDF = {B:'#4a7ab5',R:'#c94030',G:'#2e8a55',Y:'#c49a10'}
const CLR_L_PDF = {B:'#e8f0fa',R:'#faeaea',G:'#e6f5ee',Y:'#fdf6e3'}
const CLR_D_PDF = {B:'#1a4a7a',R:'#a8291a',G:'#1a5c38',Y:'#8a6200'}
const CLR_BG_PDF = {B:'#1a2f4a',R:'#3a0f0a',G:'#0a2a1a',Y:'#2a1f00'}

function pdfBarChart(scores, title) {
  const order=['B','G','Y','R'], labels=['Blue','Green','Yellow','Red'], colors=[CLR_PDF.B,CLR_PDF.G,CLR_PDF.Y,CLR_PDF.R]
  const H=110
  const bars = order.map((k,i) => {
    const sc=Math.max(0,Math.min(6,scores[k])), bh=Math.round((sc/6)*H), x=i*46+4
    return `<rect x="${x}" y="${H-bh}" width="34" height="${bh}" fill="${colors[i]}" rx="2"/>
      <text x="${x+17}" y="${H+11}" text-anchor="middle" font-size="8" fill="${colors[i]}" font-weight="600">${labels[i]}</text>
      <text x="${x+17}" y="${H+21}" text-anchor="middle" font-size="8" fill="#666">${sc.toFixed(1)}</text>`
  }).join('')
  const midY=Math.round((3/6)*H)
  return `<div style="text-align:center">
    <div style="font-family:Georgia,serif;font-style:italic;font-size:11px;color:#888;margin-bottom:6px">${title}</div>
    <svg width="196" height="${H+28}" xmlns="http://www.w3.org/2000/svg">
      <line x1="0" y1="${H-midY}" x2="196" y2="${H-midY}" stroke="#aaa" stroke-width="0.7" stroke-dasharray="3,3"/>
      ${bars}
    </svg>
  </div>`
}

function pdfWheel(scores) {
  const cx=90,cy=90,R=80,inner=18
  const segs=[{k:'B',hex:CLR_PDF.B,s:Math.PI,e:Math.PI*1.5},{k:'R',hex:CLR_PDF.R,s:Math.PI*1.5,e:Math.PI*2},{k:'Y',hex:CLR_PDF.Y,s:0,e:Math.PI*0.5},{k:'G',hex:CLR_PDF.G,s:Math.PI*0.5,e:Math.PI}]
  function pt(cx,cy,r,a){return [cx+r*Math.cos(a),cy+r*Math.sin(a)]}
  function arc(cx,cy,r1,r2,s,e){
    const steps=32,op=[],ip=[]
    for(let i=0;i<=steps;i++){const a=s+(e-s)*i/steps;op.push(pt(cx,cy,r2,a));ip.push(pt(cx,cy,r1,a))}
    return op.map((p,i)=>(i===0?`M${p[0].toFixed(1)},${p[1].toFixed(1)}`:`L${p[0].toFixed(1)},${p[1].toFixed(1)}`)).join(' ')+' '+ip.reverse().map((p,i)=>(i===0?`L${p[0].toFixed(1)},${p[1].toFixed(1)}`:`L${p[0].toFixed(1)},${p[1].toFixed(1)}`)).join(' ')+'Z'
  }
  const paths=segs.map(s=>{const segR=inner+(R-inner)*(Math.max(0.1,Math.min(6,scores[s.k]))/6);return `<path d="${arc(cx,cy,inner,segR,s.s,s.e)}" fill="${s.hex}cc" stroke="${s.hex}" stroke-width="1.5"/>`}).join('')
  const mid=`<circle cx="${cx}" cy="${cy}" r="${inner+(R-inner)*0.5}" fill="none" stroke="#ccc" stroke-width="0.7" stroke-dasharray="3,4"/>`
  const outer=`<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#bbb" stroke-width="1"/>`
  const divs=`<line x1="${cx}" y1="${cy-R}" x2="${cx}" y2="${cy+R}" stroke="white" stroke-width="2"/><line x1="${cx-R}" y1="${cy}" x2="${cx+R}" y2="${cy}" stroke="white" stroke-width="2"/>`
  const centers=segs.map(s=>`<path d="${arc(cx,cy,0,inner-2,s.s,s.e)}" fill="${s.hex}"/>`).join('')
  const lbls=[{k:'B',x:cx-R+4,y:cy-R+12,a:'start'},{k:'R',x:cx+R-4,y:cy-R+12,a:'end'},{k:'Y',x:cx+R-4,y:cy+R-6,a:'end'},{k:'G',x:cx-R+4,y:cy+R-6,a:'start'}].map(l=>`<text x="${l.x}" y="${l.y}" text-anchor="${l.a}" font-size="8" font-weight="700" fill="${CLR_PDF[l.k]}">${l.k} ${scores[l.k].toFixed(1)}</text>`).join('')
  return `<svg width="180" height="180" xmlns="http://www.w3.org/2000/svg">${mid}${paths}${outer}${divs}${centers}${lbls}</svg>`
}

function pdfFlowChart(flow, total) {
  const order=['B','G','Y','R'],colors=[CLR_PDF.B,CLR_PDF.G,CLR_PDF.Y,CLR_PDF.R]
  const H=80,MAX=3
  const bars=order.map((k,i)=>{
    const val=flow[k]||0,pct=Math.min(Math.abs(val)/MAX,1),bh=Math.round(pct*(H/2-4)),x=i*46+4
    return val>=0
      ?`<rect x="${x}" y="${H/2-bh}" width="34" height="${bh}" fill="${colors[i]}cc" rx="2"/>`
      :`<rect x="${x}" y="${H/2}" width="34" height="${bh}" fill="${colors[i]}88" rx="2"/>`
  }).join('')
  return `<div style="text-align:center">
    <div style="font-family:Georgia,serif;font-style:italic;font-size:11px;color:#888;margin-bottom:6px">Preference Tok</div>
    <svg width="196" height="${H+16}" xmlns="http://www.w3.org/2000/svg">
      <line x1="0" y1="${H/2}" x2="196" y2="${H/2}" stroke="#555" stroke-width="1"/>
      ${bars}
      <text x="98" y="${H+14}" text-anchor="middle" font-size="10" font-weight="700" fill="#333">${total}%</text>
    </svg>
  </div>`
}

function pdfPageHeader(ime, label) {
  return `<div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:2px solid #333;margin-bottom:11px">
    <div>
      <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.1em;color:#888;margin-bottom:2px">${label}</div>
      <div style="font-family:Georgia,serif;font-size:14px;font-weight:600">${ime}</div>
    </div>
    <div style="font-size:9px;color:#bbb">${new Date().toLocaleDateString('sl-SI')}</div>
  </div>`
}

function pdfSection(title, text, accentColor) {
  if(!text) return ''
  return `<div style="display:flex;margin-bottom:13px;page-break-inside:avoid;break-inside:avoid">
    <div style="width:3px;background:${accentColor||'#333'};border-radius:3px;flex-shrink:0;margin-right:14px"></div>
    <div style="flex:1">
      <div style="font-family:Georgia,serif;font-size:13px;font-weight:600;color:#1a1a1a;margin-bottom:7px">${title}</div>
      <div style="font-size:12px;color:#4a4a4a;line-height:1.8">${text}</div>
    </div>
  </div>`
}

function pdfBoldSection(title, text, accentColor) {
  if(!text) return ''
  const items = parseBoldListPdf(text)
  if(!items.length) return ''
  return `<div style="display:flex;margin-bottom:13px;page-break-inside:avoid;break-inside:avoid">
    <div style="width:3px;background:${accentColor||'#333'};border-radius:3px;flex-shrink:0;margin-right:14px"></div>
    <div style="flex:1">
      <div style="font-family:Georgia,serif;font-size:13px;font-weight:600;color:#1a1a1a;margin-bottom:8px">${title}</div>
      ${items.map((item,i)=>`<div style="padding:6px 0;${i<items.length-1?'border-bottom:0.5px solid #f0ece4':''}">
        ${item.title?`<div style="font-size:12px;font-weight:600;color:#1a1a1a;margin-bottom:2px">${item.title}</div>`:''}
        ${item.desc?`<div style="font-size:11.5px;color:#5a5a5a;line-height:1.65">${item.desc}</div>`:''}
      </div>`).join('')}
    </div>
  </div>`
}

function parseBoldListPdf(txt) {
  if(!txt) return []
  const items=[]
  for(const line of txt.split('\n').filter(l=>l.trim())) {
    const t=line.replace(/^[•\-\*\d\.]+\s*/,'').trim()
    if(!t) continue
    const m1=t.match(/^\*\*(.+?)\*\*\s*[-–:]?\s*(.*)$/)
    if(m1){items.push({title:m1[1].trim(),desc:m1[2].trim()});continue}
    const m2=t.match(/^(.+?)\*\*\s*[-–:]?\s*(.*)$/)
    if(m2){items.push({title:m2[1].trim(),desc:m2[2].trim()});continue}
    const m3=t.match(/^(.+?)\s+[-–]\s+(.+)$/)
    if(m3&&m3[1].length<60){items.push({title:m3[1].trim(),desc:m3[2].trim()});continue}
    items.push({title:'',desc:t})
  }
  return items.filter(i=>i.title||i.desc)
}

// Podatki za prodajne indikatorje
const SALES_IND = [
  {phase:'1. Pred prodajnim procesom', items:[
    {label:'Raziskovanje',           color:'#4a7ab5', calc: c => c.B},
    {label:'Izgradnja zaupanja',     color:'#7ab55a', calc: c => (c.G*2+c.Y)/3},
    {label:'Jasni cilji',            color:'#c94030', calc: c => c.R},
    {label:'Dogovarjanje sestanka',  color:'#c97a30', calc: c => (c.R+c.Y)/2},
  ]},
  {phase:'2. Ugotavljanje potreb', items:[
    {label:'Poslušanje',             color:'#3a8a6a', calc: c => (c.G*2+c.B)/3},
    {label:'Spraševanje',            color:'#3a6a8a', calc: c => (c.B*2+c.G)/3},
    {label:'Vzpodbujanje',           color:'#c49a10', calc: c => c.Y},
    {label:'Ustvarjanje priložnosti',color:'#c97a30', calc: c => (c.R+c.Y)/2},
  ]},
  {phase:'3. Dajanje predlogov', items:[
    {label:'Osredotočen in relevanten',  color:'#7a4ab5', calc: c => (c.R+c.B)/2},
    {label:'Entuziastična predstavitev', color:'#c49a10', calc: c => c.Y},
    {label:'Kaže razumevanje za potrebe',color:'#2e8a55', calc: c => c.G},
    {label:'Organizacija & Točnost',     color:'#4a7ab5', calc: c => c.B},
  ]},
  {phase:'4. Upravljanje z ugovori', items:[
    {label:'Direktno reševanje ugovorov',color:'#c94030', calc: c => c.R},
    {label:'Prepričevanje',              color:'#c49a10', calc: c => c.Y},
    {label:'Pojasnjevanje podrobnosti',  color:'#7a4ab5', calc: c => (c.R+c.B)/2},
    {label:'Dodatni sestanki',           color:'#2e8a55', calc: c => c.G},
  ]},
  {phase:'5. Pridobivanje zvestobe', items:[
    {label:'Zaključek',                    color:'#c94030', calc: c => c.R},
    {label:'Fleksibilnost',                color:'#7ab55a', calc: c => (c.G*2+c.Y)/3},
    {label:'Zmanjševanje rizika',          color:'#4a7ab5', calc: c => c.B},
    {label:'Zadovoljevanje potreb stranke',color:'#3a8a6a', calc: c => (c.G*2+c.B)/3},
  ]},
  {phase:'6. Aktivnosti po prodaji', items:[
    {label:'Ohranjanje kontakta',         color:'#2e8a55', calc: c => c.G},
    {label:'Načrtovanje novih strank',    color:'#7a4ab5', calc: c => (c.R+c.B)/2},
    {label:'Vzdrževanje odnosov',         color:'#7ab55a', calc: c => (c.G+c.Y)/2},
    {label:'Pridobivanje priporočil',     color:'#c97a30', calc: c => (c.R+c.Y)/2},
  ]},
]

function pdfSalesIndicators(con, from=0, to=6) {
  return SALES_IND.slice(from, to).map(group => `
    <div style="margin-bottom:10px;page-break-inside:avoid;break-inside:avoid">
      <div style="font-size:11px;font-weight:700;color:#1a1a1a;margin-bottom:7px">${group.phase}</div>
      <div style="border:1px solid #d0cbc3;padding:10px 12px;background:white;border-radius:4px">
        ${group.items.map(item => {
          const val = parseFloat(item.calc(con).toFixed(1))
          const pct = Math.min((val/6)*100, 100)
          const displayVal = parseFloat((val/6*10).toFixed(1))
          return `<div style="display:grid;grid-template-columns:28px 1fr 150px;align-items:center;gap:8px;margin-bottom:6px">
            <div style="font-size:10px;font-weight:600;color:#444;text-align:right">${displayVal}</div>
            <div style="position:relative;height:4px;background:#eee;border-radius:2px">
              <div style="position:absolute;left:0;top:0;height:100%;width:${pct}%;background:${item.color};border-radius:2px"></div>
              <div style="position:absolute;top:50%;left:${pct}%;transform:translate(-50%,-50%);width:9px;height:9px;border-radius:50%;background:${item.color};border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,.25)"></div>
            </div>
            <div style="font-size:10.5px;color:#555">${item.label}</div>
          </div>`
        }).join('')}
      </div>
    </div>
  `).join('')
}

function pdfSalesCard(phase, lc, con) {
  const d=phase[lc]
  const scoreKeys={pred:'B',potrebe:'G',predlog:'B',ugovori:'R',zvestoba:'G',sledenje:'R'}
  const sk=scoreKeys[phase.id]||lc
  const score=con[sk]
  const level=score>=4.0?'Naravna prednost':score>=2.5?'Zavestno področje':'Področje razvoja'
  const lvlColor=score>=4.0?'#1a5c38':score>=2.5?'#8a6200':'#a8291a'
  const lvlBg=score>=4.0?'#e6f5ee':score>=2.5?'#fdf6e3':'#faeaea'
  return `<div style="background:white;border:1px solid #e8e3db;border-radius:8px;padding:10px 13px;margin-bottom:8px;page-break-inside:avoid;break-inside:avoid">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:9px">
      <div style="font-family:Georgia,serif;font-size:13px;font-weight:600">${phase.icon} ${phase.label}</div>
      <div style="font-size:9px;font-weight:700;padding:3px 9px;border-radius:20px;background:${lvlBg};color:${lvlColor}">${level}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:7px">
      <div style="background:#e6f5ee;border-radius:7px;padding:8px 10px">
        <div style="font-size:9px;font-weight:700;color:#1a5c38;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:3px">Naravne prednosti</div>
        <div style="font-size:11px;color:#1a5c38;line-height:1.5">${d.strong}</div>
      </div>
      <div style="background:#faeaea;border-radius:7px;padding:8px 10px">
        <div style="font-size:9px;font-weight:700;color:#a8291a;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:3px">Pričakovani izzivi</div>
        <div style="font-size:11px;color:#a8291a;line-height:1.5">${d.challenge}</div>
      </div>
    </div>
    <div style="background:#f0f4ff;border-left:3px solid #4a7ab5;border-radius:0 7px 7px 0;padding:7px 10px;font-size:11px;color:#1a4a7a;line-height:1.5;${d.actions?'margin-bottom:7px':''}">
      <strong>Priporočilo:</strong> ${d.tip}
    </div>
    ${d.actions?`<div style="background:#f9f7f4;border-radius:7px;padding:7px 10px">
      <div style="font-size:9px;font-weight:600;color:#666;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:5px">Akcijski koraki</div>
      ${d.actions.map((a,i)=>`<div style="display:flex;align-items:flex-start;gap:6px;padding:2px 0;font-size:10.5px;color:#4a4a4a;line-height:1.5">
        <span style="width:14px;height:14px;border-radius:50%;background:#e5e0d8;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:8px;font-weight:700;color:#666">${i+1}</span>
        ${a}</div>`).join('')}
    </div>`:''}
  </div>`
}

function generatePdfHtml(d) {
  const lc=d.leadColor
  const darkBg=CLR_BG_PDF[lc]
  const mainColor=CLR_PDF[lc]
  const ime1=d.ime.trim().split(' ')[0]
  const texts=d.texts||{}
  const salesPhases=d.salesPhases||[]

  const CD={
    B:{name:'Cool Blue',fears:'Iracionalnost, nepopolnost, zmeda',pressure:'Zapre se vase, postane pretirano kritičen'},
    R:{name:'Fiery Red',fears:'Izguba nadzora, neučinkovitost',pressure:'Postane direktiven, diktatorski, nestrpen'},
    G:{name:'Earth Green',fears:'Konflikt, spremembe brez razloga',pressure:'Se umakne, postane pasivno-agresiven'},
    Y:{name:'Sunshine Yellow',fears:'Zavrnitev, ignoriranje, rutina',pressure:'Dramatizira, postane kaotičen'},
  }

  const ARCHETYPE_DESC={
    Observer:'Opazovalec ustreza Jungovemu introvertnemu mislecu — energijo usmerja navznoter, svet razume skozi analizo in iskanje objektivne resnice. Psihična funkcija: mišljenje, usmeritev: introvertna.',
    Reformer:'Reformator združuje introvertno mišljenje z odločnostjo — Jungov strateški mislec, ki analizira globoko in hkrati pogumno uvaja spremembe. Odraža integracijo mišljenja in intuicije.',
    Director:'Direktor je Jungov ekstravertni mislec — usmerjen navzven, k rezultatom in akciji. Energija teče v svet in ga oblikuje skozi odločnost in vodenje.',
    Motivator:'Motivator združuje ekstravertno mišljenje z intuicijo — Jungov vizionarski vodja, ki dosega cilje in navdihuje. Sinteza akcije, karizme in strateškega mišljenja.',
    Inspirer:'Inspirator je Jungov ekstravertni intuitivec — energijo izraža skozi ustvarjalnost, optimizem in širjenje možnosti. Prihodnost in potencial sta njegova naravna domena.',
    Helper:'Pomočnik združuje ekstravertnost z čustvovanjem — Jungov socialni mediator, ki energijo vlaga v izgradnjo mostov med ljudmi.',
    Supporter:'Podpornik je Jungov introvertni čustveni tip — globok, zvest, empatičen. Moč leži v zanesljivosti, lojalnosti in globoki osebni integriteti.',
    Coordinator:'Koordinator združuje introvertno čustvovanje s sistematičnostjo — skrbni organizator, ki varuje harmonijo skupnosti in skrbi za red.',
  }

  const sorted=['B','R','G','Y'].map(k=>({k,v:d.con[k]})).sort((a,b)=>a.v-b.v)
  const low=sorted[0], low2=sorted[1], high=sorted[3]
  const names={B:'Cool Blue',R:'Fiery Red',G:'Earth Green',Y:'Sunshine Yellow'}
  const slNames={B:'modro',R:'rdečo',G:'zeleno',Y:'rumeno'}
  const highNames={B:'analitičnem mišljenju in sistematičnosti',R:'odločnosti in usmerjenosti v rezultate',G:'empatiji in gradnji dolgoročnih odnosov',Y:'ustvarjalnosti in navduševanju других'}
  const devDescs={
    B:`Razvijanje analitičnega mišljenja in natančnosti odpira dostop do globlje intelektualne moči. Za ${ime1} to pomeni vlaganje časa v poglobljeno analizo pred odločitvami in ustvarjanje prostora za premislek.`,
    R:`Krepitev odločnosti in poguma pri soočanju s konflikti odpira dostop do vodstvene moči. Za ${ime1} to pomeni zavestno vadbo neposredne komunikacije in prevzemanje pobude v zahtevnih situacijah.`,
    G:`Negovanje empatije in potrpežljivosti odpira dostop do globine medčloveških odnosov. Za ${ime1} to pomeni zavestno upočasnitev, aktivno poslušanje in gradnjo zaupanja skozi doslednost.`,
    Y:`Razvijanje ustvarjalnosti in odprtosti za nove ideje odpira dostop do inovativnega potenciala. Za ${ime1} to pomeni iskanje novih perspektiv in dopuščanje spontanosti v delovnem procesu.`
  }
  const devTips={
    B:['Vzemi si čas za temeljito analizo pred odločitvami','Strukturiraj misli pisno — dnevnik razmislekov','Postavljaj vprašanja "zakaj" preden preidete k akciji','Poišči mentorja z visoko analitično energijo'],
    R:['Vadite direktno komunikacijo — jasno in spoštljivo','Prevzemi vodstvo pri naslednjem skupinskem projektu','Postavi si jasne cilje z merljivimi rezultati','Soočaj se z izzivi namesto da jih odlašaš'],
    G:['Posveti polno pozornost sogovorniku brez prekinitev','Vzdržuj redne stike s ključnimi odnosi','Vadite potrpežljivost — ne hitite z rešitvami','Zgradite rutino za redne osebne pogovore s kolegi'],
    Y:['Dovoli si brainstorming brez kritike','Poišči navdih v novih okoljih in pogovorih','Organiziraj kreativne neformalne pogovore v timu','Vadite optimizem — vsak izziv ima priložnost']
  }

  // Pomožna funkcija za senčne kartice
  function shadowCard(k, label) {
    return `<div style="background:${CLR_L_PDF[k]};border-radius:10px;padding:10px 13px;border:1px solid ${CLR_PDF[k]}44">
      <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${CLR_D_PDF[k]};margin-bottom:5px">${label}</div>
      <div style="font-family:Georgia,serif;font-size:15px;font-weight:600;color:${CLR_D_PDF[k]};margin-bottom:4px">${names[k]}</div>
      <div style="font-size:11px;color:${CLR_D_PDF[k]}">Vrednost: ${d.con[k].toFixed(2)}/6</div>
    </div>`
  }

  return {
    coverHtml: `<!DOCTYPE html><html lang="sl"><head><meta charset="UTF-8"/>
<style>
* { box-sizing:border-box; margin:0; padding:0; }
body { font-family:-apple-system,'Helvetica Neue',Arial,sans-serif; background:white; color:#1a1a1a; margin:0; padding:0; }


@page {
  margin: 0mm;
}

.page {
  width:210mm; min-height:297mm;
  padding:10mm 14mm 12mm;
  page-break-after:always;
  position:relative;
  background:white;
}
.cover {
  width:210mm; height:297mm;
  background:${darkBg};
  page-break-after:always;
  display:flex; flex-direction:column;
  justify-content:space-between;
  padding:0; overflow:hidden; position:relative;
}
.page-hdr {
  display:flex; justify-content:space-between; align-items:center;
  padding-bottom:6px; border-bottom:2px solid ${mainColor}; margin-bottom:12px;
}
.page-hdr-label { font-size:9px; text-transform:uppercase; letter-spacing:0.1em; color:#888; margin-bottom:2px; }
.page-hdr-name { font-family:Georgia,serif; font-size:14px; font-weight:600; }
.page-hdr-right { font-size:10px; color:#888; font-weight:500; }
.footer {
  position:absolute; bottom:7mm; left:14mm; right:14mm;
  display:flex; justify-content:space-between;
  font-size:9px; color:#bbb;
  border-top:0.5px solid #e5e0d8; padding-top:4px;
}
.section {
  display:flex; margin-bottom:13px;
}
.section-accent { width:3px; border-radius:3px; flex-shrink:0; margin-right:13px; }
.section-title { font-family:Georgia,serif; font-size:13px; font-weight:600; margin-bottom:6px; }
.section-body { font-size:12px; color:#4a4a4a; line-height:1.8; }
.type-card { background:#1a1a1a; color:white; border-radius:10px; padding:14px 18px; margin-bottom:11px; }
.jung-quote { font-family:Georgia,serif; font-style:italic; font-size:14px; color:#1a1a1a; line-height:1.7; margin-bottom:6px; }
.jung-body { font-size:12px; color:#4a4a4a; line-height:1.75; margin-bottom:9px; }
.h2 { font-family:Georgia,serif; font-size:15px; font-weight:600; color:#1a1a1a; margin:18px 0 8px; padding-bottom:5px; border-bottom:1px solid #e5e0d8; }
</style>
</head><body>
<!-- STRAN 1: COVER -->
<div class="cover">
  <div style="position:absolute;width:500px;height:500px;border-radius:50%;background:white;opacity:0.05;top:-200px;right:-200px"></div>
  <div style="position:absolute;width:300px;height:300px;border-radius:50%;background:white;opacity:0.04;bottom:-100px;left:-100px"></div>

  <div style="padding:48px 52px 0;position:relative;z-index:1">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:56px">
      <div style="width:38px;height:38px;border-radius:50%;background:conic-gradient(#4a7ab5 0deg 90deg,#c94030 90deg 180deg,#c49a10 180deg 270deg,#2e8a55 270deg 360deg)"></div>
      <div style="color:rgba(255,255,255,0.5);font-size:11px;letter-spacing:0.14em;text-transform:uppercase">Insights Discovery</div>
    </div>
    <div style="color:${mainColor};font-size:16px;font-weight:500;letter-spacing:0.05em;margin-bottom:8px">Osebni profil</div>
    <div style="font-family:Georgia,serif;color:white;font-size:48px;font-weight:700;line-height:1.1;margin-bottom:9px">${d.ime}</div>
    <div style="color:rgba(255,255,255,0.35);font-size:12px">${new Date().toLocaleDateString('sl-SI',{day:'numeric',month:'long',year:'numeric'})}</div>
  </div>

  <div style="display:flex;justify-content:center;align-items:center;flex:1;z-index:1;padding:20px 0">
    <div style="transform:scale(1.9);filter:drop-shadow(0 20px 60px rgba(0,0,0,0.4))">
      ${pdfWheel(d.con)}
    </div>
  </div>

  <div style="padding:22px 52px 44px;border-top:1px solid rgba(255,255,255,0.1);display:flex;justify-content:space-between;align-items:flex-end;position:relative;z-index:1">
    <div>
      <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(255,255,255,0.35);margin-bottom:5px">Osebnostni tip</div>
      <div style="font-family:Georgia,serif;color:white;font-size:20px;font-weight:600">${d.typeData.sl}</div>
    </div>
    <div style="text-align:right;color:rgba(255,255,255,0.3);font-size:11px">
      Pozicija ${d.typeData.num}<br/>${d.variant}
    </div>
  </div>
</div>
</body></html>`,
    contentHtml: `<!DOCTYPE html><html lang="sl"><head><meta charset="UTF-8"/>
<style>
* { box-sizing:border-box; margin:0; padding:0; }
body { font-family:-apple-system,'Helvetica Neue',Arial,sans-serif; background:white; color:#1a1a1a; }


@page {
  margin: 14mm 17mm 16mm;
  @top-left {
    content: string(page-name);
    font-family: -apple-system, sans-serif;
    font-size: 9px;
    color: #888;
  }
}

.page {
  width:210mm; min-height:297mm;
  padding:10mm 14mm 12mm;
  page-break-after:always;
  position:relative;
  background:white;
}
.cover {
  width:210mm; height:297mm;
  background:${darkBg};
  page-break-after:always;
  display:flex; flex-direction:column;
  justify-content:space-between;
  padding:0; overflow:hidden; position:relative;
}
.page-hdr {
  display:flex; justify-content:space-between; align-items:center;
  padding-bottom:6px; border-bottom:2px solid ${mainColor}; margin-bottom:12px;
}
.page-hdr-label { font-size:9px; text-transform:uppercase; letter-spacing:0.1em; color:#888; margin-bottom:2px; }
.page-hdr-name { font-family:Georgia,serif; font-size:14px; font-weight:600; }
.page-hdr-right { font-size:10px; color:#888; font-weight:500; }
.footer {
  position:absolute; bottom:7mm; left:14mm; right:14mm;
  display:flex; justify-content:space-between;
  font-size:9px; color:#bbb;
  border-top:0.5px solid #e5e0d8; padding-top:4px;
}
.section {
  display:flex; margin-bottom:13px;
}
.section-accent { width:3px; border-radius:3px; flex-shrink:0; margin-right:13px; }
.section-title { font-family:Georgia,serif; font-size:13px; font-weight:600; margin-bottom:6px; }
.section-body { font-size:12px; color:#4a4a4a; line-height:1.8; }
.type-card { background:#1a1a1a; color:white; border-radius:10px; padding:14px 18px; margin-bottom:11px; }
.jung-quote { font-family:Georgia,serif; font-style:italic; font-size:14px; color:#1a1a1a; line-height:1.7; margin-bottom:6px; }
.jung-body { font-size:12px; color:#4a4a4a; line-height:1.75; margin-bottom:9px; }
.h2 { font-family:Georgia,serif; font-size:15px; font-weight:600; color:#1a1a1a; margin:18px 0 8px; padding-bottom:5px; border-bottom:1px solid #e5e0d8; }
</style>
</head><body>
<!-- STRAN 2: JUNG TEORIJA -->
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Insights Discovery · Teoretično ozadje</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">Carl Gustav Jung</div>
  </div>

  <div style="border-left:4px solid #1a1a1a;padding:14px 18px;background:#f9f7f4;border-radius:0 10px 10px 0;margin-bottom:11px">
    <div class="jung-quote">"Dokler ne naredimo nezavednega zavednega, bo usmerjalo naše življenje — in mi mu bomo rekli usoda."</div>
    <div style="font-size:11px;color:#888;letter-spacing:0.06em">— Carl Gustav Jung (1875–1961)</div>
  </div>

  <div class="h2" style="margin-top:0">Jungianska osnova osebnostne tipologije</div>
  <div class="jung-body">Carl Gustav Jung je v delu <em>Psihološki tipi</em> (1921) identificiral ključne dimenzije človeške osebnosti. Insights Discovery metodologija gradi neposredno na teh temeljih in jih prevaja v praktičen model štirih barvnih energij — orodje za razumevanje sebe in izboljšanje odnosov z drugimi.</div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:11px">
    <div style="border:1px solid #e5e0d8;border-radius:10px;padding:12px 14px">
      <div style="font-family:Georgia,serif;font-size:12px;font-weight:600;margin-bottom:5px">⬅ Introvertnost / Ekstravertnost ➡</div>
      <div style="font-size:11px;color:#6b6460;line-height:1.65"><strong>Introverti</strong> (modra, zelena) črpajo energijo iz notranjega sveta. <strong>Ekstravertni</strong> (rdeča, rumena) jo pridobivajo iz zunanjega sveta, akcije in socialnih stikov.</div>
    </div>
    <div style="border:1px solid #e5e0d8;border-radius:10px;padding:12px 14px">
      <div style="font-family:Georgia,serif;font-size:12px;font-weight:600;margin-bottom:5px">🧠 Štiri psihološke funkcije</div>
      <div style="font-size:11px;color:#6b6460;line-height:1.65"><strong>Mišljenje</strong> (logika), <strong>Čustvovanje</strong> (vrednote), <strong>Zaznavanje</strong> (fakti) in <strong>Intuicija</strong> (vzorci). Vsaka barvna energija odraža kombinacijo teh funkcij.</div>
    </div>
  </div>

  <div class="h2">Štiri barvne energije in njihova jungianska osnova</div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:11px">
    ${[['B','Cool Blue','Introvert · Mišljenje','Analiza, natančnost, sistematičnost, objektivna logika'],['R','Fiery Red','Ekstravert · Mišljenje','Odločnost, pogum, rezultati, neposredna akcija'],['Y','Sunshine Yellow','Ekstravert · Intuicija','Ustvarjalnost, optimizem, socialne povezave, vizija'],['G','Earth Green','Introvert · Čustvovanje','Empatija, harmonija, dolgoročni odnosi, vrednote']].map(([k,name,func,desc])=>`
      <div style="background:${CLR_L_PDF[k]};border:1px solid ${CLR_PDF[k]}44;border-radius:10px;padding:10px 12px">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:${CLR_D_PDF[k]};margin-bottom:3px">${name}</div>
        <div style="font-size:10px;font-weight:600;color:${CLR_D_PDF[k]};margin-bottom:5px">${func}</div>
        <div style="font-size:10px;color:${CLR_D_PDF[k]};line-height:1.5">${desc}</div>
      </div>`).join('')}
  </div>

  <div class="h2">Zavedna in nezavedna persona</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:11px">
    <div style="border:1px solid #e5e0d8;border-radius:10px;padding:13px 15px">
      <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.06em;color:#888;margin-bottom:4px">Zavedna persona</div>
      <div style="font-family:Georgia,serif;font-size:13px;font-weight:600;margin-bottom:6px">Delovni jaz</div>
      <div style="font-size:11px;color:#6b6460;line-height:1.65">Odraža, kako se posameznik prilagaja zahtevam delovnega okolja. Maska, ki jo nosimo — vedenjski vzorci razviti kot odgovor na pričakovanja okolice. Izhaja neposredno iz odgovorov na vprašalnik.</div>
    </div>
    <div style="border:1px solid #e5e0d8;border-radius:10px;padding:13px 15px">
      <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.06em;color:#888;margin-bottom:4px">Nezavedna persona</div>
      <div style="font-family:Georgia,serif;font-size:13px;font-weight:600;margin-bottom:6px">Temeljni jaz</div>
      <div style="font-size:11px;color:#6b6460;line-height:1.65">Globlje, naravne osebnostne preference — Jungove "senčne" kvalitete. Izračuna se kot zrcalna vrednost zavedne persone. Visoka razlika (Preference tok) nakazuje intenzivno prilagajanje ali stres.</div>
    </div>
  </div>

  <div style="background:#1a1a1a;color:white;border-radius:11px;padding:11px 14px">
    <div style="font-family:Georgia,serif;font-size:13px;font-weight:600;margin-bottom:7px">Individuacija — vseživljenjski proces</div>
    <div style="font-size:11.5px;opacity:0.82;line-height:1.75">Jung je proces psihološkega zorenja poimenoval individuacija — postopno integriranje vseh delov osebnosti v celostno, avtentično sebstvo. Gre za zavestno sprejemanje tako naravnih moči kot tistih psihičnih funkcij, ki jih pogosto zanemarjamo. V kontekstu Insights Discovery to pomeni razvijanje nižjih barvnih energij — ne z zanikanjem naravnih prednosti, temveč z njihovo dopolnitvijo.</div>
  </div>

  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Teoretično ozadje</span></div>
</div>

<!-- STRAN 3: GRAFIKONI + PROFIL -->
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Insights Discovery · Osebni profil</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">Barvni profil</div>
  </div>

  <!-- Grafikoni -->
  <div style="display:grid;grid-template-columns:1fr 190px 1fr;gap:12px;margin-bottom:9px;align-items:start">
    <div style="background:#f9f7f4;border-radius:10px;padding:12px">${pdfBarChart(d.con,'Persona (Zavedna)')}</div>
    <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
      ${pdfWheel(d.con)}
      <div style="text-align:center">
        <div style="font-size:9px;color:#888">Pozicija ${d.typeData.num}</div>
        <div style="font-family:Georgia,serif;font-size:13px;font-weight:600">${d.typeData.sl}</div>
        <div style="font-size:9px;color:#888;margin-top:1px">${d.variant}</div>
      </div>
    </div>
    <div style="background:#f9f7f4;border-radius:10px;padding:12px">${pdfBarChart(d.uncon,'Persona (Nezavedna)')}</div>
  </div>

  <!-- Preference tok -->
  <div style="display:grid;grid-template-columns:210px 1fr;gap:14px;background:#f9f7f4;border-radius:10px;padding:13px 15px;margin-bottom:9px;align-items:center">
    ${pdfFlowChart(d.flow,d.total)}
    <div>
      <div style="font-size:9px;font-weight:500;text-transform:uppercase;letter-spacing:0.1em;color:#888;margin-bottom:4px">Preference Tok · ${d.total}%</div>
      <div style="font-family:Georgia,serif;font-size:14px;font-weight:600;margin-bottom:6px">Prilagajanje vedenja</div>
      <div style="font-size:11.5px;color:#6b6460;line-height:1.7">Razlika med <strong>zavedno</strong> (delovni jaz) in <strong>nezavedno persono</strong> (temeljni jaz po Jungu). ${d.total>40?'Visok % — visoka motiviranost ali povečan stres.':d.total<10?'Nizek % — dela po naravni poti.':'Zmeren % — uravnoteženo prilagajanje vlogi.'}</div>
    </div>
  </div>

  <!-- Type card -->
  <div class="type-card" style="margin-bottom:12px">
    <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.12em;opacity:0.4;margin-bottom:5px">Osebnostni tip · Insights Discovery</div>
    <div style="font-family:Georgia,serif;font-size:20px;font-weight:700;margin-bottom:3px">${d.typeData.sl}</div>
    <div style="font-size:11px;opacity:0.45;margin-bottom:10px">Pozicija ${d.typeData.num} · ${d.variant}</div>
    <div style="font-size:12px;line-height:1.75;opacity:0.82">${d.typeData.desc}</div>
  </div>

  <!-- Barvni kartici -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
    ${[d.leadColor,d.sec].map((k,i)=>{const cd=CD[k];return `
      <div style="background:${CLR_L_PDF[k]};border:1px solid ${CLR_PDF[k]}33;border-radius:10px;padding:13px 15px">
        <div style="font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:${CLR_D_PDF[k]};margin-bottom:4px">${i===0?'Primarna':'Sekundarna'} energija</div>
        <div style="font-family:Georgia,serif;font-size:14px;font-weight:600;color:${CLR_D_PDF[k]};margin-bottom:7px">${cd.name}</div>
        <div style="font-size:11px;color:${CLR_D_PDF[k]};line-height:1.55;margin-bottom:3px"><strong>Se boji:</strong> ${cd.fears}</div>
        <div style="font-size:11px;color:${CLR_D_PDF[k]};line-height:1.55"><strong>Pod pritiskom:</strong> ${cd.pressure}</div>
      </div>`}).join('')}
  </div>

  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Barvni profil</span></div>
</div>

<!-- STRAN 4: ARHETIP + INDIVIDUACIJA -->
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Insights Discovery · Jungianska perspektiva</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">Arhetip &amp; Individuacija</div>
  </div>

  <div class="h2" style="margin-top:0">Jungianski arhetip — ${d.typeData.sl}</div>
  <div style="border-left:3px solid ${mainColor};padding:12px 16px;background:#f9f7f4;border-radius:0 10px 10px 0;margin-bottom:11px">
    <div style="font-size:12px;color:#4a4a4a;line-height:1.8">${ARCHETYPE_DESC[d.typeName]||''}</div>
  </div>

  <div class="h2">Individuacija — razvojna priložnost za ${ime1}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:9px">
    ${shadowCard(low.k,'Primarna senčna energija')}
    ${shadowCard(low2.k,'Sekundarna senčna energija')}
  </div>
  <div class="jung-body">${devDescs[low.k]}</div>

  <div class="h2">Konkretni koraki za razvoj</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
    ${devTips[low.k].map(tip=>`
      <div style="background:#f9f7f4;border-radius:8px;padding:10px 12px;border-left:3px solid ${CLR_PDF[low.k]}">
        <div style="font-size:11.5px;color:#4a4a4a;line-height:1.65">${tip}</div>
      </div>`).join('')}
  </div>

  <div style="background:linear-gradient(135deg,#1a2f4a 0%,#0a2a1a 100%);color:white;border-radius:11px;padding:11px 14px">
    <div style="font-family:Georgia,serif;font-size:13px;font-weight:600;margin-bottom:7px">Sporočilo za ${ime1}</div>
    <div style="font-size:11.5px;opacity:0.82;line-height:1.75">Vaš profil razkriva izjemno moč v ${highNames[high.k]}. Jung bi rekel: vaša pot do celovitosti ne zahteva zanikanja te moči — zahteva njeno dopolnitev. Ko začnete zavestno razvijati ${slNames[low.k]} energijo, ne postanete nekdo drug. Postanete bolj vi.</div>
  </div>

  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Jungianska perspektiva</span></div>
</div>

<!-- STRAN 5+: GENERIRANE SEKCIJE -->
${Object.keys(texts).length>0?`

${texts.stil||texts.inter||texts.odl||texts.pritisk?`
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Osebnostni profil</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">Osebni stil &amp; Vedenje</div>
  </div>
  ${pdfSection('Osebni stil',texts.stil,mainColor)}
  ${pdfSection('Interakcija z drugimi',texts.inter,mainColor)}
  ${pdfSection('Sprejemanje odločitev',texts.odl,mainColor)}
  ${pdfSection('Vedenje pod pritiskom',texts.pritisk,'#c94030')}
  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Osebni stil</span></div>
</div>`:''}

${texts.pred||texts.slab?`
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Osebnostni profil</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">Prednosti &amp; Slabosti</div>
  </div>
  ${pdfBoldSection('Ključne prednosti',texts.pred,'#2e8a55')}
  ${pdfBoldSection('Možne slabosti',texts.slab,'#c94030')}
  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Prednosti &amp; Slabosti</span></div>
</div>`:''}

${texts.tim||texts.okol||texts.motiv||texts.kom?`
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Tim &amp; Okolje</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">Tim &amp; Motivacija</div>
  </div>
  ${pdfSection('Prispevek k timu',texts.tim,mainColor)}
  ${pdfSection('Idealno delovno okolje',texts.okol,mainColor)}
  ${pdfSection('Motivacija in strahovi',texts.motiv,mainColor)}
  ${pdfBoldSection('Komunikacijski nasveti',texts.kom,mainColor)}
  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Tim &amp; Okolje</span></div>
</div>`:''}

${texts.razv||texts.slepe||texts.naspr?`
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Razvoj &amp; Odnosi</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">Razvoj</div>
  </div>
  ${pdfSection('Predlogi za razvoj',texts.razv,mainColor)}
  ${pdfSection('Slepe pege',texts.slepe,'#c49a10')}
  ${pdfSection('Nasprotni tip',texts.naspr,'#888')}
  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Razvoj &amp; Odnosi</span></div>
</div>`:''}

`:''}

<!-- PRODAJNI STRANI -->
${salesPhases.length>0?`
<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Prodajno poglavje</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">1/2</div>
  </div>

  <div style="background:${darkBg};color:white;border-radius:11px;padding:13px 16px;margin-bottom:9px;margin-top:4px">
    <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.12em;opacity:0.4;margin-bottom:5px">Prodajno poglavje · Insights Discovery</div>
    <div style="font-family:Georgia,serif;font-size:18px;font-weight:700;margin-bottom:3px">Prodajni profil — ${ime1}</div>
    <div style="font-size:11px;opacity:0.6;margin-bottom:9px">Analiza na osnovi ${d.typeData.sl} profila</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px">
      ${salesPhases.map(p=>{
        const scoreKeys={pred:'B',potrebe:'G',predlog:'B',ugovori:'R',zvestoba:'G',sledenje:'R'}
        const sk=scoreKeys[p.id]||lc
        const score=d.con[sk]
        const level=score>=4.0?'Naravna prednost':score>=2.5?'Zavestno področje':'Področje razvoja'
        const lvlColor=score>=4.0?'#2e8a55':score>=2.5?'#c49a10':'#c94030'
        return `<div style="background:rgba(255,255,255,0.08);border-radius:8px;padding:8px 10px">
          <div style="font-size:10px;opacity:0.7;margin-bottom:2px">${p.icon} ${p.label.replace(/^\d\. /,'')}</div>
          <div style="font-size:10px;font-weight:600;color:${lvlColor}">${level}</div>
        </div>`
      }).join('')}
    </div>
  </div>

  ${texts.prod_uvod?pdfSection('Prodajni slog', texts.prod_uvod, mainColor):''}

  ${salesPhases.slice(0,3).map(p=>pdfSalesCard(p,lc,d.con)).join('')}

  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Prodajno poglavje 1/2</span></div>
</div>

<div class="page">
  <div class="page-hdr">
    <div><div class="page-hdr-label">Prodajno poglavje · nadaljevanje</div><div class="page-hdr-name">${d.ime}</div></div>
    <div class="page-hdr-right">2/2</div>
  </div>

  
  ${salesPhases.slice(3).map(p=>pdfSalesCard(p,lc,d.con)).join('')}

  <div style="margin-top:10px"></div>
  ${texts.prod_mocne?pdfBoldSection('Močne točke v prodaji', texts.prod_mocne, '#2e8a55'):''}
  <div style="margin-top:10px"></div>
  ${texts.prod_slepe?pdfBoldSection('Slepe pege v prodaji', texts.prod_slepe, '#c94030'):''}

  <!-- Prodajni indikatorji -->
  <div style="margin-top:24px">
    <div style="font-family:Georgia,serif;font-size:16px;font-weight:600;color:#1a1a1a;margin-bottom:10px">Pokazatelji prodajnih preferenc</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <div>${pdfSalesIndicators(d.con, 0, 3)}</div>
      <div>${pdfSalesIndicators(d.con, 3, 6)}</div>
    </div>
  </div>

  <div style="margin-top:12px"></div>
  ${texts.prod_tip?pdfBoldSection('Prilagoditev tipu stranke', texts.prod_tip, mainColor):''}

  <div class="footer"><span>${d.ime} · Insights Discovery</span><span>Prodajno poglavje 2/2</span></div>
</div>
`:''}
</body></html>`
  }
}
// ─── LAUNCHER ────────────────────────────────────────────────────────────────
app.get('/launcher', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="sl">
<head>
<meta charset="UTF-8"/>
<title>Insights Discovery</title>
<style>
* { box-sizing:border-box; margin:0; padding:0; }
body { font-family:-apple-system,'Helvetica Neue',sans-serif; background:#f7f5f1; min-height:100vh; display:flex; align-items:center; justify-content:center; }
.card { background:white; border-radius:20px; padding:40px 48px; box-shadow:0 8px 40px rgba(0,0,0,0.10); max-width:440px; width:100%; text-align:center; }
.logo { width:52px;height:52px;border-radius:50%;background:conic-gradient(#4a7ab5 0deg 90deg,#c94030 90deg 180deg,#c49a10 180deg 270deg,#2e8a55 270deg 360deg);margin:0 auto 20px; }
h1 { font-family:Georgia,serif;font-size:22px;font-weight:600;margin-bottom:6px;color:#181818; }
.sub { font-size:13px;color:#888;margin-bottom:32px; }
.btn { display:block;width:100%;padding:16px 24px;border-radius:14px;border:none;cursor:pointer;font-family:inherit;font-size:15px;font-weight:500;text-decoration:none;margin-bottom:12px;transition:transform 0.15s,box-shadow 0.15s; }
.btn:hover { transform:translateY(-2px);box-shadow:0 6px 20px rgba(0,0,0,0.12); }
.btn-admin { background:#181818;color:white; }
.btn-client { background:#e8f0fa;color:#1a4a7a;border:1.5px solid #4a7ab5; }
.btn-profiler { background:#f7f5f1;color:#444;border:1.5px solid #e5e0d8;font-size:13px;padding:12px 24px; }
.divider { display:flex;align-items:center;gap:12px;margin:4px 0 16px;color:#ccc;font-size:12px; }
.divider::before,.divider::after { content:'';flex:1;height:1px;background:#e5e0d8; }
.status { margin-top:24px;font-size:11px;color:#aaa; }
.dot { display:inline-block;width:7px;height:7px;border-radius:50%;background:#2e8a55;margin-right:5px;animation:pulse 2s infinite; }
@keyframes pulse { 0%,100%{opacity:1}50%{opacity:0.4} }
</style>
</head>
<body>
<div class="card">
  <div class="logo"></div>
  <h1>Insights Discovery</h1>
  <p class="sub">Izberite način uporabe</p>
  <a href="/admin" class="btn btn-admin">🔐 Admin panel</a>
  <a href="/oddaj" class="btn btn-client">📋 Vprašalnik za stranke</a>
  <div class="divider">ali</div>
  <a href="/" class="btn btn-profiler">⚡ Direktni profiler</a>
  <div class="status"><span class="dot"></span>Strežnik teče na localhost:3131</div>
</div>
</body>
</html>`)
})

// ─── ROUTING ─────────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'))
})

const PORT = process.env.PORT || 3131
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✓ Insights Profiler teče na http://localhost:${PORT}`)
  if(process.env.RAILWAY_PUBLIC_DOMAIN) {
    console.log(`✓ Javni URL: https://${process.env.RAILWAY_PUBLIC_DOMAIN}`)
  }
})
