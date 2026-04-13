# Insights Discovery Profiler

## Zagon lokalno

```bash
npm install
npm run build
node server.cjs
# Odpri: http://localhost:3131/launcher
```

## Railway deployment

1. Ustvari nov projekt na Railway
2. Poveži GitHub repo
3. Nastavi environment variable: `ANTHROPIC_API_KEY=sk-ant-...`
4. Railway samodejno zazna `railway.json` in zgradi projekt

## URL-ji

- `/` — Launcher (izbira načina)
- `/oddaj` — Vprašalnik za stranke
- `/admin` — Admin panel (geslo: `insights2024`)

## Admin panel

1. Odpri `/admin`, vnesi geslo
2. Stranke izpolnijo vprašalnik na `/oddaj`
3. Profil se pojavi v seznamu
4. Klikni profil → generiraj AI sekcije (posamezno ali vse)
5. Uredi sekcije po potrebi (gumb ✏️)
6. Prenesi PDF

## API ključ

- **Railway:** nastavi `ANTHROPIC_API_KEY` kot environment variable
- **Lokalno:** vnesi v admin panelu (shrani se v localStorage)

## Stack

- React + Vite (frontend)
- Express (backend)  
- Puppeteer (PDF)
- Claude Sonnet (AI generiranje)
- profiles.json (baza podatkov)
