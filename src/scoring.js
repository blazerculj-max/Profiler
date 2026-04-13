// ─── Vprašalnik ─────────────────────────────────────────────────────────────
// Vsak sklop: 4 trditve, vsaka ima barvo (B/R/G/Y)
// Vrstni red je deterministično premešan s hash-om sklopa

export const QUESTIONNAIRE = [
  {
    id: 1,
    statements: [
      { color: 'B', text: 'Rad/a premislim stvari temeljito, preden spregovorim.' },
      { color: 'R', text: 'Usmerjen/a sem na rezultate in hitro ukrepanje.' },
      { color: 'G', text: 'Za mene je najpomembnejše, da so vsi v skupini zadovoljni.' },
      { color: 'Y', text: 'Rad/a navdušujem in motiviram druge s svojo energijo.' },
    ]
  },
  {
    id: 2,
    statements: [
      { color: 'B', text: 'Podatki in fakti so temelj mojih odločitev.' },
      { color: 'R', text: 'Ko vidim priložnost, jo takoj izkoristim.' },
      { color: 'G', text: 'Skrb za odnose mi je bliže kot skrb za številke.' },
      { color: 'Y', text: 'Ideje se mi kar same porajajo, rad/a improvizujem.' },
    ]
  },
  {
    id: 3,
    statements: [
      { color: 'B', text: 'Moj delovni prostor je urejen in sistematičen.' },
      { color: 'R', text: 'Konflikte rešujem neposredno in brez ovinkov.' },
      { color: 'G', text: 'Poslušanje je ena mojih najmočnejših lastnosti.' },
      { color: 'Y', text: 'Novi projekti me navdušijo, a dolgotrajna rutina me utrudi.' },
    ]
  },
  {
    id: 4,
    statements: [
      { color: 'B', text: 'Pred odločitvijo zberem čim več informacij.' },
      { color: 'R', text: 'Radikalne spremembe me ne motijo — sem za napredek.' },
      { color: 'G', text: 'Trudim se, da se vsak v skupini počuti slišanega.' },
      { color: 'Y', text: 'Moja moč je v ustvarjanju pozitivne energije v skupini.' },
    ]
  },
  {
    id: 5,
    statements: [
      { color: 'B', text: 'Raje delam sam/a, ko moram poglobljeno razmišljati.' },
      { color: 'R', text: 'Doseganje ciljev mi daje občutek moči in zadovoljstva.' },
      { color: 'G', text: 'Harmonija v ekipi mi je več vredna kot zmaga v argumentu.' },
      { color: 'Y', text: 'V novih okoljih in z novimi ljudmi se dobro počutim.' },
    ]
  },
  {
    id: 6,
    statements: [
      { color: 'B', text: 'Natančnost in kakovost sta mi bolj pomembni kot hitrost.' },
      { color: 'R', text: 'Pričakujem od sebe in drugih, da damo vse od sebe.' },
      { color: 'G', text: 'Rad/a nudim podporo in pomoč, ko jo nekdo potrebuje.' },
      { color: 'Y', text: 'Znam prilagoditi svojo komunikacijo glede na sogovornika.' },
    ]
  },
  {
    id: 7,
    statements: [
      { color: 'B', text: 'Procesi in postopki so mi opora, ne ovira.' },
      { color: 'R', text: 'Ne maram, ko se stvari zavlačujejo brez razloga.' },
      { color: 'G', text: 'Spremembe sprejemam počasneje, ker cenim stabilnost.' },
      { color: 'Y', text: 'V skupinskih pogovorih rad/a vzamem besedo.' },
    ]
  },
  {
    id: 8,
    statements: [
      { color: 'B', text: 'Preden se odločim, preverim vse možne scenarije.' },
      { color: 'R', text: 'Direkten/a sem — povem, kar mislim, brez ovinkov.' },
      { color: 'G', text: 'Menim, da dobre medsebojne odnose gradimo z zaupanjem.' },
      { color: 'Y', text: 'Optimizem je moja naravna naravnanost do življenja.' },
    ]
  },
  {
    id: 9,
    statements: [
      { color: 'B', text: 'Rad/a imam jasna navodila in dobro opredeljene vloge.' },
      { color: 'R', text: 'Vedno iščem načine za izboljšanje učinkovitosti.' },
      { color: 'G', text: 'Zame je uspeh skupen — nihče ne zmaga sam.' },
      { color: 'Y', text: 'Ideje delim spontano, brez pretirane premisleka.' },
    ]
  },
  {
    id: 10,
    statements: [
      { color: 'B', text: 'Tihi mir mi pomaga pri razmišljanju in delu.' },
      { color: 'R', text: 'V kriznih situacijah ostanem zbran/a in prevzamem vodenje.' },
      { color: 'G', text: 'Ne maram tekmovalnosti — raje sodelujem kot tekmoval/a.' },
      { color: 'Y', text: 'Veselim se nepričakovanih priložnosti in presenečenj.' },
    ]
  },
  {
    id: 11,
    statements: [
      { color: 'B', text: 'Kadar delam na projektu, se osredotočim na podrobnosti.' },
      { color: 'R', text: 'Zdolgočasim se, kadar pogovor ne vodi nikamor.' },
      { color: 'G', text: 'Skrbim za počutje vseh v skupini, ne le za rezultate.' },
      { color: 'Y', text: 'Rad/a preskočim med temami in projekti.' },
    ]
  },
  {
    id: 12,
    statements: [
      { color: 'B', text: 'Zanašam se na preverjene metode in postopke.' },
      { color: 'R', text: 'Vem, kaj hočem, in ne odhajam brez doseženih ciljev.' },
      { color: 'G', text: 'Mislim, da je empatija ključ do uspešnih odnosov.' },
      { color: 'Y', text: 'Navdušujem se hitro, a se tudi hitro preusmerim na novo.' },
    ]
  },
  {
    id: 13,
    statements: [
      { color: 'B', text: 'Raje pišem kot govorim, kadar gre za pomembne zadeve.' },
      { color: 'R', text: 'Odgovornost sprejemam z veseljem — mene ni strah vodenja.' },
      { color: 'G', text: 'V konfliktih iščem kompromis, ki ustreza vsem.' },
      { color: 'Y', text: 'Socialne situacije me napolnijo z energijo.' },
    ]
  },
  {
    id: 14,
    statements: [
      { color: 'B', text: 'Za mene sta urejenost in sistematičnost znak profesionalnosti.' },
      { color: 'R', text: 'Uspeh merim z dosežki, ne z naporom.' },
      { color: 'G', text: 'Mnenje vsakega mi je pomembno, preden sprejmem odločitev.' },
      { color: 'Y', text: 'Kadar govorim, znam pritegniti pozornost.' },
    ]
  },
  {
    id: 15,
    statements: [
      { color: 'B', text: 'Raje počakam na popolne informacije, kot da tvegam napako.' },
      { color: 'R', text: 'Ko postavim cilj, ga dosežem ne glede na ovire.' },
      { color: 'G', text: 'Vzdušje v skupini vpliva na mojo produktivnost.' },
      { color: 'Y', text: 'Moj svet je poln možnosti — le treba jih je videti.' },
    ]
  }
]

// Deterministično mešanje vrstnega reda trditev glede na id sklopa
export function shuffleStatements(statements, groupId) {
  const arr = [...statements.map((s, i) => ({ ...s, origIndex: i }))]
  let seed = groupId * 1234567
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280
    const j = Math.floor((seed / 233280) * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

// ─── Scoring ─────────────────────────────────────────────────────────────────
// answers: { groupId: { color: value } }  value ∈ {0,1,2,3,4,5,6}
// L=0, M=6, 1-5 so srednje vrednosti

export function calculateScores(answers) {
  const colors = ['B', 'R', 'G', 'Y']
  const totals = { B: 0, R: 0, G: 0, Y: 0 }

  for (const groupId in answers) {
    const groupAnswers = answers[groupId]
    for (const color of colors) {
      totals[color] += groupAnswers[color] ?? 0
    }
  }

  // Zavedna persona: povprečje / 15
  const conscious = {}
  for (const c of colors) {
    conscious[c] = totals[c] / 15
  }

  // Nezavedna persona
  const unconscious = {
    R: 6 - conscious.G,
    G: 6 - conscious.R,
    B: 6 - conscious.Y,
    Y: 6 - conscious.B,
  }

  // Preference Flow
  const flow = {}
  for (const c of colors) {
    flow[c] = conscious[c] - unconscious[c]
  }
  const total = (Object.values(flow).reduce((s, v) => s + Math.abs(v), 0) / 4 / 6) * 100

  return { conscious, unconscious, preferenceFlow: { ...flow, total } }
}

export function getLeadColor(conscious) {
  return ['B', 'R', 'G', 'Y'].reduce((a, b) => conscious[a] > conscious[b] ? a : b)
}

export function getSecondColor(conscious) {
  const sorted = ['B', 'R', 'G', 'Y'].sort((a, b) => conscious[b] - conscious[a])
  return sorted[1]
}

export function getWheelType(conscious) {
  const lead = getLeadColor(conscious)
  const sec = getSecondColor(conscious)
  const map = {
    'BG': 'Observer', 'GB': 'Observer',
    'BR': 'Reformer', 'RB': 'Reformer',
    'RG': 'Director', 'GR': 'Director',
    'RY': 'Motivator', 'YR': 'Motivator',
    'GY': 'Inspirer', 'YG': 'Inspirer',
    'BY': 'Supporter', 'YB': 'Supporter',
  }
  return map[lead + sec] || 'Observer'
}

export function getVariant(conscious) {
  const above3 = ['B', 'R', 'G', 'Y'].filter(k => conscious[k] > 3.0).length
  if (above3 >= 3) return 'Prilagodljiv tip'
  if (above3 === 2) return 'Klasičen tip'
  return 'Osredotočen tip'
}

export const COLOR_LABELS = { B: 'Modra', R: 'Rdeča', G: 'Zelena', Y: 'Rumena' }
export const COLOR_HEX = { B: '#1a6ab5', R: '#b51a1a', G: '#1ab54a', Y: '#b5a81a' }
export const COLOR_DARK = { B: '#0f3d6e', R: '#6e0f0f', G: '#0f6e2a', Y: '#6e5f0f' }
