import { getWheelType, getVariant, getLeadColor, getSecondColor, COLOR_LABELS } from './scoring.js'

const SECTION_DEFS = [
  { key: 'stil', title: 'Komunikacijski stil', chapter: 'Osebni stil' },
  { key: 'inter', title: 'Interakcija z drugimi', chapter: 'Osebni stil' },
  { key: 'odl', title: 'Odločanje', chapter: 'Osebni stil' },
  { key: 'pritisk', title: 'Pod pritiskom', chapter: 'Osebni stil' },
  { key: 'pred', title: 'Prednosti', chapter: 'Prednosti & Slabosti' },
  { key: 'slab', title: 'Slabosti', chapter: 'Prednosti & Slabosti' },
  { key: 'slepe', title: 'Slepe pege', chapter: 'Prednosti & Slabosti' },
  { key: 'tim', title: 'V timu', chapter: 'Tim & Okolje' },
  { key: 'okol', title: 'Delovno okolje', chapter: 'Tim & Okolje' },
  { key: 'motiv', title: 'Motivacija', chapter: 'Tim & Okolje' },
  { key: 'kom', title: 'Komunikacija', chapter: 'Tim & Okolje' },
  { key: 'razv', title: 'Razvojni predlogi', chapter: 'Razvoj' },
  { key: 'naspr', title: 'Nasprotni tip', chapter: 'Razvoj' },
  { key: 'prod_uvod', title: 'Prodajni slog', chapter: 'Prodaja' },
  { key: 'prod_mocne', title: 'Močne točke v prodaji', chapter: 'Prodaja' },
  { key: 'prod_slepe', title: 'Slepe pege v prodaji', chapter: 'Prodaja' },
  { key: 'prod_tip', title: 'Prilagoditev tipu kupca', chapter: 'Prodaja' },
]

export { SECTION_DEFS }

function buildPrompt(sectionKey, profile) {
  const con = profile.scores.conscious
  const uncon = profile.scores.unconscious
  const wheelType = getWheelType(con)
  const variant = getVariant(con)
  const lead = getLeadColor(con)
  const sec = getSecondColor(con)

  const scoreStr = `Zavedna: B=${con.B.toFixed(2)}, R=${con.R.toFixed(2)}, G=${con.G.toFixed(2)}, Y=${con.Y.toFixed(2)}. Nezavedna: B=${uncon.B.toFixed(2)}, R=${uncon.R.toFixed(2)}, G=${uncon.G.toFixed(2)}, Y=${uncon.Y.toFixed(2)}.`

  const context = `
Ime osebe: ${profile.name}
Tip na kolesu: ${wheelType}
Varianta: ${variant}
Dominantna energija: ${COLOR_LABELS[lead]} (${con[lead].toFixed(2)})
Sekundarna energija: ${COLOR_LABELS[sec]} (${con[sec].toFixed(2)})
${scoreStr}
`

  const sectionDef = SECTION_DEFS.find(s => s.key === sectionKey)
  const title = sectionDef?.title || sectionKey

  const SYSTEM = `Si ekspert za Insights Discovery osebnostne profile. Pišeš v slovenščini.
PRAVILA:
- Piši v tretji osebi (on/ona - upoštevaj spol iz imena)
- Pravilno sklanjaj ime ${profile.name}
- Tekoči odstavki brez alinej za opisne sekcije
- Za sezname: **Naslov** - En stavek
- Ne omenjaj barv (modra, rdeča, zelena, rumena) direktno
- Ne začni z naslovom sekcije
- Raznolikost začetkov — vsak odstavek začni drugače
- Konkretno in opisno, ne generično
- Dolžina: 80-150 besed`

  const USER = buildUserPrompt(sectionKey, title, context, profile.name)

  return { system: SYSTEM, user: USER }
}

function buildUserPrompt(key, title, context, name) {
  const map = {
    stil: `Napiši odstavek o komunikacijskem stilu osebe. Kako komunicira, kakšen je njen pristop do pogovora, kako posreduje informacije.\n\n${context}`,
    inter: `Napiši odstavek o tem, kako oseba interagira z drugimi v delovnem in socialnem okolju. Kaj ji daje energijo, kaj jo izčrpa.\n\n${context}`,
    odl: `Napiši odstavek o načinu odločanja. Kako pristopa k odločitvam, kaj potrebuje, kako hitro odloča, ali je bolj analitičen ali intuitivni odločevalec.\n\n${context}`,
    pritisk: `Napiši odstavek o obnašanju pod pritiskom in stresom. Kako reagira, kaj se zgodi z njenim vedenjem, katere strategije uporablja.\n\n${context}`,
    pred: `Napiši seznam 5 prednosti v obliki: **Naziv** - En stavek opisa. Specifično za ta tip in energijski profil.\n\n${context}`,
    slab: `Napiši seznam 5 slabosti v obliki: **Naziv** - En stavek opisa. Specifično za ta tip in energijski profil.\n\n${context}`,
    slepe: `Napiši seznam 3-4 slepih peg — vzorcev, ki jih oseba sama ne opazi. Oblika: **Naziv** - En stavek.\n\n${context}`,
    tim: `Napiši odstavek o vlogi in vedenju v timu. Kakšna je njena vloga, kako prispeva, kaj pričakuje od kolegov.\n\n${context}`,
    okol: `Napiši odstavek o idealnem delovnem okolju. Kaj jo motivira, kakšni pogoji ji ustrezajo, kaj jo ovira.\n\n${context}`,
    motiv: `Napiši odstavek o motivaciji. Kaj jo žene, kateri dosežki so ji pomembni, kako ostaja motivirana.\n\n${context}`,
    kom: `Napiši odstavek o komunikacijskih preferencah. Kako želi biti nagovorjena, kateri stil ji ustreza, kaj jo odbija.\n\n${context}`,
    razv: `Napiši seznam 4-5 konkretnih razvojnih predlogov v obliki: **Akcija** - En stavek zakaj in kako. Praktično, ne generično.\n\n${context}`,
    naspr: `Napiši odstavek o nasprotnem tipu — kakšen tip bi bil nasprotje tej osebi in kako bi delali skupaj. Kaj bi se naučila od nasprotnega tipa.\n\n${context}`,
    prod_uvod: `Napiši odstavek o prodajnem slogu te osebe. Kako pristopa k prodajnemu procesu, kakšen je njen naravni stil.\n\n${context}`,
    prod_mocne: `Napiši seznam 4-5 prodajnih močnih točk v obliki: **Naziv** - En stavek. Specifično za ta tip.\n\n${context}`,
    prod_slepe: `Napiši seznam 3-4 slepih peg v prodajnem kontekstu: **Naziv** - En stavek.\n\n${context}`,
    prod_tip: `Napiši odstavek o tem, kako prilagoditi prodajni pristop glede na tip kupca. Kateri kupci ji ustrezajo, pri katerih mora biti previdna.\n\n${context}`,
  }
  return map[key] || `Napiši sekcijo "${title}" za ta profil:\n\n${context}`
}

export async function generateSection(sectionKey, profile, apiKey) {
  const { system, user } = buildPrompt(sectionKey, profile)

  const res = await fetch('/api/claude', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'x-api-key': apiKey } : {})
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      system,
      messages: [{ role: 'user', content: user }]
    })
  })

  const data = await res.json()
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error))
  return data.content?.[0]?.text || ''
}
