const express = require('express')
const path = require('path')
const fs = require('fs')
const { execSync } = require('child_process')

const app = express()
const PORT = process.env.PORT || 3131
const PROFILES_PATH = process.env.RAILWAY_ENVIRONMENT ? '/tmp/profiles.json' : path.join(__dirname, 'profiles.json')
const ADMIN_PASSWORD = 'insights2024'

app.use(express.json({ limit: '10mb' }))
app.use(express.static(path.join(__dirname, 'dist')))

// ─── Profiles helpers ──────────────────────────────────────────────────────
function loadProfiles() {
  if (!fs.existsSync(PROFILES_PATH)) return []
  try { return JSON.parse(fs.readFileSync(PROFILES_PATH, 'utf8')) } catch { return [] }
}
function saveProfiles(profiles) {
  fs.writeFileSync(PROFILES_PATH, JSON.stringify(profiles, null, 2))
}

// ─── Auth middleware ───────────────────────────────────────────────────────
function requireAdmin(req, res, next) {
  const pwd = req.headers['x-admin-password']
  if (pwd !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Unauthorized' })
  next()
}

// ─── Anthropic API proxy ───────────────────────────────────────────────────
app.post('/api/claude', async (req, res) => {
  const apiKey = req.headers['x-api-key'] || process.env.ANTHROPIC_API_KEY
  if (!apiKey) return res.status(400).json({ error: 'No API key' })

  try {
    const fetch = (await import('node-fetch')).default
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(req.body)
    })
    const data = await response.json()
    res.json(data)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ─── Profiles CRUD ─────────────────────────────────────────────────────────
app.get('/api/profiles', requireAdmin, (req, res) => {
  res.json(loadProfiles())
})

app.post('/api/profiles', (req, res) => {
  const profiles = loadProfiles()
  const profile = { ...req.body, id: Date.now().toString(), createdAt: new Date().toISOString(), sections: {} }
  profiles.push(profile)
  saveProfiles(profiles)
  res.json(profile)
})

app.get('/api/profiles/:id', requireAdmin, (req, res) => {
  const profiles = loadProfiles()
  const profile = profiles.find(p => p.id === req.params.id)
  if (!profile) return res.status(404).json({ error: 'Not found' })
  res.json(profile)
})

app.patch('/api/profiles/:id', requireAdmin, (req, res) => {
  const profiles = loadProfiles()
  const idx = profiles.findIndex(p => p.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Not found' })
  profiles[idx] = { ...profiles[idx], ...req.body }
  saveProfiles(profiles)
  res.json(profiles[idx])
})

app.delete('/api/profiles/:id', requireAdmin, (req, res) => {
  let profiles = loadProfiles()
  profiles = profiles.filter(p => p.id !== req.params.id)
  saveProfiles(profiles)
  res.json({ ok: true })
})

// ─── PDF Generation ────────────────────────────────────────────────────────
app.post('/api/pdf/:id', requireAdmin, async (req, res) => {
  const profiles = loadProfiles()
  const profile = profiles.find(p => p.id === req.params.id)
  if (!profile) return res.status(404).json({ error: 'Not found' })

  let browser
  try {
    const puppeteer = require('puppeteer')
    browser = await puppeteer.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      headless: 'new'
    })

    const COLOR_MAP = { B: '#1a3a5c', R: '#8b1a1a', G: '#1a5c2a', Y: '#8b7a00' }
    const con = profile.scores.conscious
    const leadColor = ['B','R','G','Y'].reduce((a,b) => con[a] > con[b] ? a : b)
    const profileColor = COLOR_MAP[leadColor] || '#1a3a5c'

    // Cover page
    const coverHtml = generateCoverHtml(profile, profileColor)
    const coverPage = await browser.newPage()
    await coverPage.setContent(coverHtml, { waitUntil: 'networkidle0' })
    const coverPdf = await coverPage.pdf({ format: 'A4', printBackground: true })
    await coverPage.close()

    // Content pages
    const contentHtml = generateContentHtml(profile, profileColor)
    const contentPage = await browser.newPage()
    await contentPage.setContent(contentHtml, { waitUntil: 'networkidle0' })
    const contentPdf = await contentPage.pdf({ format: 'A4', printBackground: true, margin: { top: '20mm', bottom: '20mm', left: '20mm', right: '20mm' } })
    await contentPage.close()

    await browser.close()

    // Merge with qpdf if available, otherwise just send content
    const tmpDir = '/tmp'
    const coverPath = path.join(tmpDir, `cover_${profile.id}.pdf`)
    const contentPath = path.join(tmpDir, `content_${profile.id}.pdf`)
    const mergedPath = path.join(tmpDir, `merged_${profile.id}.pdf`)

    fs.writeFileSync(coverPath, coverPdf)
    fs.writeFileSync(contentPath, contentPdf)

    try {
      execSync(`qpdf --empty --pages ${coverPath} ${contentPath} -- ${mergedPath}`)
      const merged = fs.readFileSync(mergedPath)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${profile.name}_insights.pdf"`)
      res.send(merged)
      fs.unlinkSync(coverPath); fs.unlinkSync(contentPath); fs.unlinkSync(mergedPath)
    } catch {
      // qpdf not available — concatenate manually via puppeteer multipage
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${profile.name}_insights.pdf"`)
      res.send(contentPdf)
      fs.unlinkSync(coverPath); fs.unlinkSync(contentPath)
    }
  } catch (err) {
    if (browser) await browser.close()
    res.status(500).json({ error: err.message })
  }
})

// ─── HTML generation helpers ────────────────────────────────────────────────
function colorName(k) {
  return { B: 'Modra', R: 'Rdeča', G: 'Zelena', Y: 'Rumena' }[k]
}

function getWheelType(con) {
  const sorted = ['B','R','G','Y'].sort((a,b) => con[b]-con[a])
  const lead = sorted[0], sec = sorted[1]
  const types = {
    'B,G': 'Observer', 'G,B': 'Observer',
    'B,R': 'Reformer', 'R,B': 'Reformer',
    'R,G': 'Director', 'G,R': 'Director',
    'R,Y': 'Motivator', 'Y,R': 'Motivator',
    'G,Y': 'Inspirer', 'Y,G': 'Inspirer',
    'G,B': 'Helper', 'B,G': 'Helper',
    'Y,B': 'Supporter', 'B,Y': 'Supporter',
    'B,Y': 'Coordinator', 'Y,B': 'Coordinator',
  }
  return types[`${lead},${sec}`] || 'Observer'
}

function getVariant(con) {
  const above3 = ['B','R','G','Y'].filter(k => con[k] > 3.0).length
  if (above3 >= 3) return 'Prilagodljiv tip'
  if (above3 === 2) return 'Klasičen tip'
  return 'Osredotočen tip'
}

function generateCoverHtml(profile, color) {
  const con = profile.scores.conscious
  const wheelType = getWheelType(con)
  const variant = getVariant(con)
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:210mm; height:297mm; background:${color}; color:white; font-family:'Helvetica Neue',Arial,sans-serif; display:flex; flex-direction:column; justify-content:center; align-items:center; }
  .logo { font-size:13px; letter-spacing:4px; text-transform:uppercase; opacity:0.6; margin-bottom:60px; }
  .name { font-size:52px; font-weight:700; letter-spacing:-1px; margin-bottom:12px; }
  .type { font-size:22px; opacity:0.85; margin-bottom:8px; }
  .variant { font-size:14px; opacity:0.55; letter-spacing:2px; text-transform:uppercase; margin-bottom:80px; }
  .bars { display:flex; gap:8px; align-items:flex-end; }
  .bar-wrap { display:flex; flex-direction:column; align-items:center; gap:6px; }
  .bar { width:32px; background:rgba(255,255,255,0.2); border-radius:4px 4px 0 0; }
  .bar-val { font-size:12px; opacity:0.7; }
  .bar-label { font-size:11px; opacity:0.5; }
  .date { position:absolute; bottom:40px; font-size:12px; opacity:0.4; }
</style>
</head><body>
  <div class="logo">Insights Discovery</div>
  <div class="name">${profile.name}</div>
  <div class="type">${wheelType}</div>
  <div class="variant">${variant}</div>
  <div class="bars">
    ${['B','R','G','Y'].map(k => {
      const h = Math.round((con[k]/6)*120)
      const colors = {B:'#4a90d9',R:'#d94a4a',G:'#4ad94a',Y:'#d9d44a'}
      return `<div class="bar-wrap">
        <div class="bar-val">${con[k].toFixed(2)}</div>
        <div class="bar" style="height:${h}px;background:${colors[k]}"></div>
        <div class="bar-label">${colorName(k)}</div>
      </div>`
    }).join('')}
  </div>
  <div class="date">${new Date().toLocaleDateString('sl-SI', {year:'numeric',month:'long',day:'numeric'})}</div>
</body></html>`
}

function sectionBlock(title, content) {
  if (!content) return ''
  return `<div class="section">
    <h2>${title}</h2>
    <div class="content">${content.replace(/\n/g,'<br>').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')}</div>
  </div>`
}

function generateContentHtml(profile, color) {
  const s = profile.sections || {}
  const con = profile.scores.conscious
  const uncon = profile.scores.unconscious
  const flow = profile.scores.preferenceFlow

  const barChart = (scores, label) => ['B','R','G','Y'].map(k => {
    const pct = Math.round((scores[k]/6)*100)
    const colors = {B:'#1a6ab5',R:'#b51a1a',G:'#1ab54a',Y:'#b5a81a'}
    return `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
      <span style="width:60px;font-size:12px;color:#666">${colorName(k)}</span>
      <div style="flex:1;background:#eee;border-radius:3px;height:14px;">
        <div style="width:${pct}%;background:${colors[k]};height:14px;border-radius:3px;"></div>
      </div>
      <span style="width:36px;font-size:12px;text-align:right;color:#444">${scores[k].toFixed(2)}</span>
    </div>`
  }).join('')

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Helvetica Neue',Arial,sans-serif; font-size:14px; line-height:1.7; color:#222; }
  h1 { font-size:28px; font-weight:700; color:${color}; margin-bottom:4px; }
  h2 { font-size:16px; font-weight:700; color:${color}; margin-bottom:10px; border-bottom:2px solid ${color}; padding-bottom:4px; }
  .section { margin-bottom:32px; page-break-inside:avoid; }
  .content { font-size:13.5px; line-height:1.75; }
  .charts-grid { display:grid; grid-template-columns:1fr 1fr; gap:24px; margin-bottom:32px; }
  .chart-box { background:#f8f8f8; border-radius:8px; padding:16px; }
  .chart-title { font-size:13px; font-weight:700; color:#555; margin-bottom:12px; }
  .type-card { background:${color}; color:white; border-radius:12px; padding:20px 24px; margin-bottom:32px; }
  .type-card h3 { font-size:22px; font-weight:700; margin-bottom:4px; }
  .type-card p { opacity:0.8; font-size:14px; }
  .flow-bar { display:flex; align-items:center; gap:8px; margin-bottom:6px; }
  .chapter-title { font-size:20px; font-weight:700; color:${color}; padding:12px 0; margin-bottom:16px; border-bottom:3px solid ${color}; page-break-before:always; }
</style>
</head><body>

<div class="type-card">
  <h3>${profile.name}</h3>
  <p>${getWheelType(con)} · ${getVariant(con)}</p>
</div>

<div class="chapter-title">Grafikoni</div>
<div class="charts-grid">
  <div class="chart-box">
    <div class="chart-title">Zavedna persona</div>
    ${barChart(con, 'con')}
  </div>
  <div class="chart-box">
    <div class="chart-title">Nezavedna persona</div>
    ${barChart(uncon, 'uncon')}
  </div>
</div>

${flow ? `<div class="chart-box" style="margin-bottom:32px;">
  <div class="chart-title">Preference Flow — ${flow.total.toFixed(1)}%</div>
  ${['B','R','G','Y'].map(k => {
    const val = flow[k]
    const pct = Math.abs(val)/6*100
    const dir = val > 0 ? 'Zavedna' : 'Nezavedna'
    const colors = {B:'#1a6ab5',R:'#b51a1a',G:'#1ab54a',Y:'#b5a81a'}
    return `<div class="flow-bar">
      <span style="width:60px;font-size:12px;color:#666">${colorName(k)}</span>
      <div style="flex:1;background:#eee;border-radius:3px;height:14px;">
        <div style="width:${pct.toFixed(1)}%;background:${colors[k]};height:14px;border-radius:3px;"></div>
      </div>
      <span style="font-size:11px;color:#888;width:80px">${dir} (${val > 0 ? '+' : ''}${val.toFixed(2)})</span>
    </div>`
  }).join('')}
</div>` : ''}

<div class="chapter-title">Osebni stil</div>
${sectionBlock('Komunikacijski stil', s.stil)}
${sectionBlock('Interakcija', s.inter)}
${sectionBlock('Odločanje', s.odl)}
${sectionBlock('Pod pritiskom', s.pritisk)}

<div class="chapter-title">Prednosti &amp; Slabosti</div>
${sectionBlock('Prednosti', s.pred)}
${sectionBlock('Slabosti', s.slab)}
${sectionBlock('Slepe pege', s.slepe)}

<div class="chapter-title">Tim &amp; Okolje</div>
${sectionBlock('V timu', s.tim)}
${sectionBlock('Delovno okolje', s.okol)}
${sectionBlock('Motivacija', s.motiv)}
${sectionBlock('Komunikacija', s.kom)}

<div class="chapter-title">Razvoj</div>
${sectionBlock('Razvojni predlogi', s.razv)}
${sectionBlock('Nasprotni tip', s.naspr)}

<div class="chapter-title">Prodaja</div>
${sectionBlock('Prodajni uvod', s.prod_uvod)}
${sectionBlock('Močne točke', s.prod_mocne)}
${sectionBlock('Slepe pege v prodaji', s.prod_slepe)}
${sectionBlock('Prilagoditev tipu', s.prod_tip)}

</body></html>`
}

// ─── SPA fallback ──────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'))
})

app.listen(PORT, () => console.log(`Insights Profiler running on port ${PORT}`))
