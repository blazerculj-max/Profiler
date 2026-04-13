import React from 'react'

export default function App() {
  return (
    <div style={{ minHeight: '100vh', background: '#f2f2f7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Helvetica Neue', Arial, sans-serif" }}>
      <div style={{ background: '#fff', borderRadius: 20, padding: '48px 52px', maxWidth: 420, width: '100%', boxShadow: '0 2px 24px rgba(0,0,0,0.07)', textAlign: 'center' }}>
        <div style={{ fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: '#aaa', marginBottom: 16 }}>Insights Discovery</div>
        <h1 style={{ fontSize: 28, fontWeight: 700, color: '#1a1a1a', marginBottom: 8 }}>Profiler</h1>
        <p style={{ color: '#888', fontSize: 14, marginBottom: 36, lineHeight: 1.6 }}>Izberite način dostopa</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <a href="/oddaj" style={btnStyle('#1a3a5c')}>
            📋 Izpolni vprašalnik
          </a>
          <a href="/admin" style={btnStyle('#2d2d2d')}>
            🔐 Admin panel
          </a>
        </div>
      </div>
    </div>
  )
}

function btnStyle(bg) {
  return {
    display: 'block',
    background: bg,
    color: '#fff',
    textDecoration: 'none',
    borderRadius: 12,
    padding: '14px 20px',
    fontSize: 15,
    fontWeight: 500,
  }
}
