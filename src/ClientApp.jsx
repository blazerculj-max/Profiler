import React, { useState } from 'react'
import { QUESTIONNAIRE, shuffleStatements, calculateScores } from './scoring.js'

const SCALE = [
  { value: 0, label: 'L', desc: 'Sploh ne velja' },
  { value: 1, label: '1', desc: '' },
  { value: 2, label: '2', desc: '' },
  { value: 3, label: '3', desc: 'Delno velja' },
  { value: 4, label: '4', desc: '' },
  { value: 5, label: '5', desc: '' },
  { value: 6, label: 'M', label2: 'Najbolj velja', desc: '' },
]

export default function ClientApp() {
  const [step, setStep] = useState('intro') // intro | form | done
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [currentGroup, setCurrentGroup] = useState(0)
  const [answers, setAnswers] = useState({}) // { groupId: { color: value } }
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [profileId, setProfileId] = useState(null)

  const group = QUESTIONNAIRE[currentGroup]
  const shuffled = group ? shuffleStatements(group.statements, group.id) : []

  function setScore(groupId, color, value) {
    setAnswers(prev => ({
      ...prev,
      [groupId]: { ...(prev[groupId] || {}), [color]: value }
    }))
    setError('')
  }

  function validateGroup() {
    const g = answers[group.id] || {}
    const vals = ['B', 'R', 'G', 'Y'].map(c => g[c])
    if (vals.some(v => v === undefined)) return 'Oceni vse 4 trditve.'
    const hasL = vals.includes(0)
    const hasM = vals.includes(6)
    if (!hasL) return 'Ena trditev mora biti označena z L (sploh ne velja).'
    if (!hasM) return 'Ena trditev mora biti označena z M (najbolj velja).'
    const unique = new Set(vals)
    if (unique.size < 4) return 'Vse 4 vrednosti morajo biti različne.'
    return null
  }

  function nextGroup() {
    const err = validateGroup()
    if (err) { setError(err); return }
    if (currentGroup < QUESTIONNAIRE.length - 1) {
      setCurrentGroup(g => g + 1)
      setError('')
    } else {
      submitAnswers()
    }
  }

  function prevGroup() {
    if (currentGroup > 0) setCurrentGroup(g => g - 1)
  }

  async function submitAnswers() {
    setSubmitting(true)
    try {
      const scores = calculateScores(answers)
      const res = await fetch('/api/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, answers, scores })
      })
      const data = await res.json()
      setProfileId(data.id)
      setStep('done')
    } catch (e) {
      setError('Napaka pri pošiljanju. Poskusi znova.')
    }
    setSubmitting(false)
  }

  const progress = ((currentGroup + 1) / QUESTIONNAIRE.length) * 100

  if (step === 'intro') return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.logo}>Insights Discovery</div>
        <h1 style={styles.h1}>Osebnostni vprašalnik</h1>
        <p style={styles.intro}>
          Pred tabo je 15 sklopov z 8 vprašanji. Za vsak sklop oceni vse 4 trditve na lestvici od L do M.
          Ni pravilnih ali napačnih odgovorov — odgovori čim bolj iskreno.
        </p>
        <div style={styles.rules}>
          <div style={styles.rule}><span style={styles.badge}>L</span> = ta trditev zame sploh ne velja</div>
          <div style={styles.rule}><span style={styles.badge}>M</span> = ta trditev zame najbolj velja</div>
          <div style={styles.rule}><span style={styles.badge}>1–5</span> = vmesne vrednosti, vse 4 različne</div>
        </div>
        <input
          style={styles.input}
          placeholder="Tvoje ime in priimek *"
          value={name}
          onChange={e => setName(e.target.value)}
        />
        <input
          style={styles.input}
          placeholder="E-pošta (neobvezno)"
          value={email}
          onChange={e => setEmail(e.target.value)}
        />
        <button
          style={{ ...styles.btn, opacity: name.trim() ? 1 : 0.5 }}
          disabled={!name.trim()}
          onClick={() => setStep('form')}
        >
          Začni vprašalnik →
        </button>
      </div>
    </div>
  )

  if (step === 'done') return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={{ fontSize: 64, marginBottom: 16 }}>✓</div>
        <h1 style={styles.h1}>Hvala, {name.split(' ')[0]}!</h1>
        <p style={styles.intro}>
          Tvoji odgovori so bili uspešno zabeleženi. Tvoj osebnostni profil bo pripravljen kmalu.
        </p>
        {profileId && <p style={{ fontSize: 12, color: '#999', marginTop: 16 }}>ID: {profileId}</p>}
      </div>
    </div>
  )

  // Form step
  const groupAnswers = answers[group.id] || {}
  const usedValues = Object.values(groupAnswers)

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        {/* Progress */}
        <div style={styles.progressWrap}>
          <div style={{ ...styles.progressBar, width: `${progress}%` }} />
        </div>
        <div style={styles.progressLabel}>Sklop {currentGroup + 1} / {QUESTIONNAIRE.length}</div>

        {/* Statements */}
        <div style={{ marginBottom: 24 }}>
          {shuffled.map((stmt, si) => {
            const val = groupAnswers[stmt.color]
            return (
              <div key={stmt.color} style={styles.stmtBlock}>
                <div style={styles.stmtText}>{si + 1}. {stmt.text}</div>
                <div style={styles.scaleRow}>
                  {SCALE.map(s => {
                    const selected = val === s.value
                    const usedByOther = usedValues.includes(s.value) && !selected
                    return (
                      <button
                        key={s.value}
                        style={{
                          ...styles.scaleBtn,
                          background: selected ? '#1a3a5c' : usedByOther ? '#f0f0f0' : '#fff',
                          color: selected ? '#fff' : usedByOther ? '#bbb' : '#333',
                          border: selected ? '2px solid #1a3a5c' : '2px solid #ddd',
                          cursor: usedByOther ? 'not-allowed' : 'pointer',
                        }}
                        onClick={() => !usedByOther && setScore(group.id, stmt.color, s.value)}
                      >
                        {s.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {error && <div style={styles.error}>{error}</div>}

        <div style={styles.navRow}>
          {currentGroup > 0 && (
            <button style={styles.btnSecondary} onClick={prevGroup}>← Nazaj</button>
          )}
          <button
            style={{ ...styles.btn, marginLeft: 'auto', opacity: submitting ? 0.6 : 1 }}
            disabled={submitting}
            onClick={nextGroup}
          >
            {submitting ? 'Pošiljam...' : currentGroup < QUESTIONNAIRE.length - 1 ? 'Naprej →' : 'Oddaj vprašalnik'}
          </button>
        </div>
      </div>
    </div>
  )
}

const styles = {
  page: { minHeight: '100vh', background: '#f5f5f5', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', fontFamily: "'Helvetica Neue', Arial, sans-serif" },
  card: { background: '#fff', borderRadius: 16, padding: '40px 36px', maxWidth: 600, width: '100%', boxShadow: '0 2px 20px rgba(0,0,0,0.08)' },
  logo: { fontSize: 12, letterSpacing: 3, textTransform: 'uppercase', color: '#999', marginBottom: 24 },
  h1: { fontSize: 28, fontWeight: 700, color: '#1a1a1a', marginBottom: 16 },
  intro: { fontSize: 15, color: '#555', lineHeight: 1.7, marginBottom: 24 },
  rules: { background: '#f8f8f8', borderRadius: 10, padding: '16px 20px', marginBottom: 28 },
  rule: { fontSize: 14, color: '#444', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 },
  badge: { background: '#1a3a5c', color: '#fff', borderRadius: 6, padding: '2px 8px', fontSize: 13, fontWeight: 700, minWidth: 32, textAlign: 'center' },
  input: { display: 'block', width: '100%', border: '2px solid #e0e0e0', borderRadius: 10, padding: '12px 16px', fontSize: 15, marginBottom: 12, outline: 'none', boxSizing: 'border-box' },
  btn: { background: '#1a3a5c', color: '#fff', border: 'none', borderRadius: 10, padding: '14px 28px', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'inline-block' },
  btnSecondary: { background: '#f0f0f0', color: '#444', border: 'none', borderRadius: 10, padding: '14px 20px', fontSize: 15, cursor: 'pointer' },
  progressWrap: { background: '#eee', borderRadius: 4, height: 6, marginBottom: 8, overflow: 'hidden' },
  progressBar: { background: '#1a3a5c', height: '100%', borderRadius: 4, transition: 'width 0.3s' },
  progressLabel: { fontSize: 12, color: '#999', marginBottom: 28, textAlign: 'right' },
  stmtBlock: { marginBottom: 20, paddingBottom: 20, borderBottom: '1px solid #f0f0f0' },
  stmtText: { fontSize: 14, color: '#333', lineHeight: 1.6, marginBottom: 10 },
  scaleRow: { display: 'flex', gap: 6 },
  scaleBtn: { flex: 1, height: 38, borderRadius: 8, fontSize: 14, fontWeight: 600, transition: 'all 0.15s' },
  navRow: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 },
  error: { background: '#fff3f3', border: '1px solid #ffaaaa', borderRadius: 8, padding: '10px 14px', color: '#c00', fontSize: 13, marginBottom: 16 },
}
