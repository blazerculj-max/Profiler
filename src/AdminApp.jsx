import React, { useState, useEffect, useCallback } from 'react'
import { COLOR_HEX, COLOR_LABELS, getWheelType, getVariant, getLeadColor } from './scoring.js'
import { SECTION_DEFS, generateSection } from './aiGeneration.js'

const ADMIN_PWD = 'insights2024'
const CHAPTERS = [...new Set(SECTION_DEFS.map(s => s.chapter))]

// ─── Auth ──────────────────────────────────────────────────────────────────
function LoginScreen({ onLogin }) {
  const [pwd, setPwd] = useState('')
  const [err, setErr] = useState(false)
  return (
    <div style={S.page}>
      <div style={{ ...S.card, maxWidth: 380 }}>
        <div style={S.logo}>Insights Discovery</div>
        <h2 style={S.h2}>Admin panel</h2>
        <input style={S.input} type="password" placeholder="Geslo" value={pwd} onChange={e => { setPwd(e.target.value); setErr(false) }} onKeyDown={e => e.key === 'Enter' && (pwd === ADMIN_PWD ? onLogin() : setErr(true))} />
        {err && <div style={S.errMsg}>Napačno geslo</div>}
        <button style={S.btn} onClick={() => pwd === ADMIN_PWD ? onLogin() : setErr(true)}>Vstopi</button>
      </div>
    </div>
  )
}

// ─── Mini bar chart ────────────────────────────────────────────────────────
function MiniChart({ conscious }) {
  return (
    <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 32 }}>
      {['B', 'R', 'G', 'Y'].map(c => (
        <div key={c} style={{ width: 12, background: COLOR_HEX[c], borderRadius: 2, height: `${(conscious[c] / 6) * 100}%`, minHeight: 2 }} />
      ))}
    </div>
  )
}

// ─── Profile card in list ──────────────────────────────────────────────────
function ProfileCard({ profile, onSelect, onDelete }) {
  const con = profile.scores?.conscious
  if (!con) return null
  const lead = getLeadColor(con)
  const wheelType = getWheelType(con)
  const variant = getVariant(con)
  const sectionCount = Object.keys(profile.sections || {}).length

  return (
    <div style={S.profileCard} onClick={() => onSelect(profile.id)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 48, height: 48, borderRadius: 12, background: COLOR_HEX[lead], display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: 20 }}>
          {profile.name[0]}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, color: '#1a1a1a', fontSize: 15 }}>{profile.name}</div>
          <div style={{ fontSize: 12, color: '#888' }}>{wheelType} · {variant}</div>
          <div style={{ fontSize: 11, color: '#aaa', marginTop: 2 }}>{sectionCount}/17 sekcij · {new Date(profile.createdAt).toLocaleDateString('sl-SI')}</div>
        </div>
        <MiniChart conscious={con} />
      </div>
      <button style={S.deleteBtn} onClick={e => { e.stopPropagation(); onDelete(profile.id) }}>×</button>
    </div>
  )
}

// ─── Section editor ────────────────────────────────────────────────────────
function SectionBlock({ sectionKey, title, value, onSave, onGenerate, generating }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(value || '')

  useEffect(() => { setText(value || '') }, [value])

  return (
    <div style={S.sectionBlock}>
      <div style={S.sectionHeader}>
        <span style={S.sectionTitle}>{title}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {!editing && <button style={S.iconBtn} onClick={() => setEditing(true)}>✏️</button>}
          <button
            style={{ ...S.smallBtn, opacity: generating ? 0.6 : 1 }}
            disabled={generating}
            onClick={onGenerate}
          >
            {generating ? '...' : value ? '↺ Regeneriraj' : '✦ Generiraj'}
          </button>
        </div>
      </div>
      {editing ? (
        <div>
          <textarea
            style={S.textarea}
            value={text}
            onChange={e => setText(e.target.value)}
            rows={8}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button style={S.btn} onClick={() => { onSave(text); setEditing(false) }}>Shrani</button>
            <button style={S.btnSecondary} onClick={() => { setText(value || ''); setEditing(false) }}>Prekliči</button>
          </div>
        </div>
      ) : value ? (
        <div style={S.sectionContent} dangerouslySetInnerHTML={{ __html: value.replace(/\n/g, '<br>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') }} />
      ) : (
        <div style={S.emptySection}>Sekcija še ni generirana</div>
      )}
    </div>
  )
}

// ─── Score display ─────────────────────────────────────────────────────────
function ScoreDisplay({ scores }) {
  const { conscious: con, unconscious: uncon, preferenceFlow: flow } = scores
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
      {[['Zavedna', con], ['Nezavedna', uncon]].map(([label, sc]) => (
        <div key={label} style={S.chartBox}>
          <div style={S.chartTitle}>{label} persona</div>
          {['B', 'R', 'G', 'Y'].map(c => (
            <div key={c} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
              <span style={{ width: 52, fontSize: 12, color: '#666' }}>{COLOR_LABELS[c]}</span>
              <div style={{ flex: 1, background: '#eee', borderRadius: 3, height: 12 }}>
                <div style={{ width: `${(sc[c] / 6) * 100}%`, background: COLOR_HEX[c], height: 12, borderRadius: 3 }} />
              </div>
              <span style={{ fontSize: 12, color: '#444', width: 32, textAlign: 'right' }}>{sc[c].toFixed(2)}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

// ─── Profile detail view ───────────────────────────────────────────────────
function ProfileDetail({ profileId, apiKey, onBack }) {
  const [profile, setProfile] = useState(null)
  const [generatingKey, setGeneratingKey] = useState(null)
  const [generatingAll, setGeneratingAll] = useState(false)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(`/api/profiles/${profileId}`, { headers: { 'x-admin-password': ADMIN_PWD } })
    setProfile(await res.json())
  }, [profileId])

  useEffect(() => { load() }, [load])

  async function saveSection(key, text) {
    await fetch(`/api/profiles/${profileId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-password': ADMIN_PWD },
      body: JSON.stringify({ sections: { ...profile.sections, [key]: text } })
    })
    setProfile(p => ({ ...p, sections: { ...p.sections, [key]: text } }))
  }

  async function generate(key) {
    setGeneratingKey(key)
    try {
      const text = await generateSection(key, profile, apiKey)
      await saveSection(key, text)
    } catch (e) {
      setMsg('Napaka: ' + e.message)
    }
    setGeneratingKey(null)
  }

  async function generateAll() {
    setGeneratingAll(true)
    for (const sec of SECTION_DEFS) {
      if (generatingAll === false) break
      setGeneratingKey(sec.key)
      try {
        const text = await generateSection(sec.key, profile, apiKey)
        await saveSection(sec.key, text)
        setProfile(p => ({ ...p, sections: { ...p.sections, [sec.key]: text } }))
      } catch (e) {
        setMsg('Napaka pri ' + sec.key + ': ' + e.message)
      }
    }
    setGeneratingKey(null)
    setGeneratingAll(false)
    setMsg('Vse sekcije generirane!')
  }

  async function downloadPdf() {
    const res = await fetch(`/api/pdf/${profileId}`, { method: 'POST', headers: { 'x-admin-password': ADMIN_PWD } })
    if (!res.ok) { setMsg('PDF napaka'); return }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${profile.name}_insights.pdf`; a.click()
    URL.revokeObjectURL(url)
  }

  if (!profile) return <div style={S.page}><div style={S.card}>Nalagam...</div></div>

  const con = profile.scores.conscious
  const wheelType = getWheelType(con)
  const variant = getVariant(con)
  const lead = getLeadColor(con)

  return (
    <div style={S.page}>
      <div style={S.card}>
        <button style={S.backBtn} onClick={onBack}>← Nazaj</button>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
          <div style={{ width: 56, height: 56, borderRadius: 14, background: COLOR_HEX[lead], display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: 24 }}>
            {profile.name[0]}
          </div>
          <div>
            <h1 style={S.h1}>{profile.name}</h1>
            <div style={{ color: '#888', fontSize: 14 }}>{wheelType} · {variant}</div>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
            <button style={S.smallBtn} onClick={generateAll} disabled={!!generatingKey}>
              {generatingAll ? `Generiram (${generatingKey})...` : '✦ Generiraj vse'}
            </button>
            <button style={S.btn} onClick={downloadPdf}>⬇ PDF</button>
          </div>
        </div>

        {msg && <div style={{ background: '#f0fff0', border: '1px solid #aaffaa', borderRadius: 8, padding: '10px 14px', color: '#006600', fontSize: 13, marginBottom: 16 }}>{msg}</div>}

        <ScoreDisplay scores={profile.scores} />

        {/* Sections by chapter */}
        {CHAPTERS.map(chapter => (
          <div key={chapter} style={{ marginBottom: 32 }}>
            <div style={S.chapterTitle}>{chapter}</div>
            {SECTION_DEFS.filter(s => s.chapter === chapter).map(sec => (
              <SectionBlock
                key={sec.key}
                sectionKey={sec.key}
                title={sec.title}
                value={profile.sections?.[sec.key]}
                generating={generatingKey === sec.key}
                onGenerate={() => generate(sec.key)}
                onSave={text => saveSection(sec.key, text)}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Main AdminApp ─────────────────────────────────────────────────────────
export default function AdminApp() {
  const [authed, setAuthed] = useState(false)
  const [profiles, setProfiles] = useState([])
  const [selected, setSelected] = useState(null)
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('insights_api_key') || '')
  const [showKeyInput, setShowKeyInput] = useState(false)

  async function loadProfiles() {
    const res = await fetch('/api/profiles', { headers: { 'x-admin-password': ADMIN_PWD } })
    setProfiles(await res.json())
  }

  useEffect(() => { if (authed) loadProfiles() }, [authed])

  function handleApiKey(key) {
    setApiKey(key)
    localStorage.setItem('insights_api_key', key)
    setShowKeyInput(false)
  }

  async function deleteProfile(id) {
    if (!confirm('Izbriši ta profil?')) return
    await fetch(`/api/profiles/${id}`, { method: 'DELETE', headers: { 'x-admin-password': ADMIN_PWD } })
    loadProfiles()
  }

  if (!authed) return <LoginScreen onLogin={() => setAuthed(true)} />
  if (selected) return <ProfileDetail profileId={selected} apiKey={apiKey} onBack={() => { setSelected(null); loadProfiles() }} />

  return (
    <div style={S.page}>
      <div style={S.card}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 28 }}>
          <div>
            <div style={S.logo}>Insights Discovery</div>
            <h1 style={S.h1}>Admin panel</h1>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
            <button style={S.smallBtn} onClick={() => setShowKeyInput(s => !s)}>
              {apiKey ? '🔑 API ključ nastavljen' : '🔑 Nastavi API ključ'}
            </button>
            <a href="/oddaj" target="_blank" style={S.smallBtn}>+ Nov profil</a>
          </div>
        </div>

        {showKeyInput && (
          <div style={{ background: '#f8f8f8', borderRadius: 10, padding: 16, marginBottom: 20 }}>
            <div style={{ fontSize: 13, color: '#666', marginBottom: 8 }}>Anthropic API ključ (za lokalni zagon):</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input style={{ ...S.input, marginBottom: 0, flex: 1, fontFamily: 'monospace', fontSize: 12 }} type="password" defaultValue={apiKey} id="apiKeyInput" placeholder="sk-ant-..." />
              <button style={S.btn} onClick={() => handleApiKey(document.getElementById('apiKeyInput').value)}>Shrani</button>
            </div>
          </div>
        )}

        {profiles.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#bbb' }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
            <div>Še ni profilov. <a href="/oddaj" target="_blank" style={{ color: '#1a3a5c' }}>Odpri vprašalnik →</a></div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {profiles.map(p => (
              <ProfileCard key={p.id} profile={p} onSelect={setSelected} onDelete={deleteProfile} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const S = {
  page: { minHeight: '100vh', background: '#f2f2f7', padding: '32px 16px', fontFamily: "'Helvetica Neue', Arial, sans-serif" },
  card: { background: '#fff', borderRadius: 20, padding: '36px 40px', maxWidth: 880, margin: '0 auto', boxShadow: '0 2px 24px rgba(0,0,0,0.07)' },
  logo: { fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: '#aaa', marginBottom: 4 },
  h1: { fontSize: 26, fontWeight: 700, color: '#1a1a1a', margin: 0 },
  h2: { fontSize: 20, fontWeight: 600, color: '#1a1a1a', marginBottom: 20 },
  input: { display: 'block', width: '100%', border: '1.5px solid #e0e0e0', borderRadius: 10, padding: '11px 14px', fontSize: 14, outline: 'none', boxSizing: 'border-box', marginBottom: 12 },
  btn: { background: '#1a3a5c', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer', textDecoration: 'none', display: 'inline-block' },
  btnSecondary: { background: '#f0f0f0', color: '#444', border: 'none', borderRadius: 10, padding: '10px 16px', fontSize: 14, cursor: 'pointer' },
  smallBtn: { background: '#f0f0f0', color: '#444', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer', textDecoration: 'none', display: 'inline-block' },
  backBtn: { background: 'none', border: 'none', color: '#888', fontSize: 14, cursor: 'pointer', padding: '0 0 20px 0', display: 'block' },
  errMsg: { color: '#c00', fontSize: 13, marginBottom: 12 },
  profileCard: { border: '1.5px solid #eee', borderRadius: 14, padding: '16px 20px', cursor: 'pointer', transition: 'border-color 0.15s', position: 'relative', ':hover': { borderColor: '#ccc' } },
  deleteBtn: { position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', fontSize: 20, color: '#ccc', cursor: 'pointer', lineHeight: 1 },
  chartBox: { background: '#f8f8f8', borderRadius: 10, padding: '14px 16px' },
  chartTitle: { fontSize: 12, fontWeight: 600, color: '#888', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 },
  chapterTitle: { fontSize: 14, fontWeight: 700, color: '#1a3a5c', borderBottom: '2px solid #1a3a5c', paddingBottom: 6, marginBottom: 14 },
  sectionBlock: { marginBottom: 20, border: '1px solid #f0f0f0', borderRadius: 10, padding: 16 },
  sectionHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 14, fontWeight: 600, color: '#333' },
  sectionContent: { fontSize: 13.5, lineHeight: 1.75, color: '#333' },
  emptySection: { fontSize: 13, color: '#bbb', fontStyle: 'italic', padding: '8px 0' },
  iconBtn: { background: 'none', border: 'none', cursor: 'pointer', fontSize: 16 },
  textarea: { width: '100%', border: '1.5px solid #ddd', borderRadius: 8, padding: '10px 12px', fontSize: 13, lineHeight: 1.7, resize: 'vertical', boxSizing: 'border-box', outline: 'none', fontFamily: 'inherit' },
}
