# BALASHA.RO — Ghid Deployment Complet

## Structura proiectului

```
balasha/
├── public/
│   └── index.html          ← Frontend complet (BALASHA.RO)
├── api/
│   └── server.js           ← Backend Node.js (Vercel Serverless)
├── vercel.json             ← Configurare Vercel
├── package.json
└── README.md
```

---

## PASUL 1 — Obtine cheile API (toate gratuite la inceput)

### A) API-Football (api-football.com)
1. Mergi la https://dashboard.api-football.com/register
2. Creaza cont gratuit → 100 requests/zi gratis
3. Copiaza **API Key** din dashboard

### B) Football-Data.org (gratuit complet pentru ligi mari)
1. Mergi la https://www.football-data.org/client/register
2. Confirma email → primesti cheia instant
3. Copiaza **Auth Token**

### C) Anthropic Claude API (chatbot AI)
1. Mergi la https://console.anthropic.com
2. Creeaza cont → Settings → API Keys → Create Key
3. Copiaza cheia `sk-ant-api03-...`
4. Adauga credite (minim $5 — ajunge pentru luni de utilizare la acest volum)

---

## PASUL 2 — Deploy pe Vercel (GRATUIT)

### Optiunea A — GitHub + Vercel (RECOMANDAT)

1. **Creeaza repository pe GitHub:**
   ```bash
   git init
   git add .
   git commit -m "BALASHA.RO initial"
   git remote add origin https://github.com/TU/balasha-ro.git
   git push -u origin main
   ```

2. **Conecteaza la Vercel:**
   - Mergi la https://vercel.com → Import Project
   - Selecteaza repository-ul `balasha-ro`
   - Framework Preset: **Other**
   - Root Directory: `.` (radacina)
   - Click **Deploy**

3. **Adauga Environment Variables in Vercel:**
   - Dashboard → Project → Settings → Environment Variables
   - Adauga fiecare:
     ```
     API_FOOTBALL_KEY    = cheia_ta_de_la_api-football.com
     FOOTBALL_DATA_KEY   = cheia_ta_de_la_football-data.org
     ANTHROPIC_API_KEY   = sk-ant-api03-...
     ALLOWED_ORIGIN      = https://balasha.ro
     ```
   - Click **Save** → **Redeploy**

### Optiunea B — Vercel CLI (direct din terminal)

```bash
npm install -g vercel
vercel login
vercel --prod
# la intrebari: framework = Other, root = .
```

---

## PASUL 3 — Actualizeaza URL-ul in frontend

Dupa deploy, Vercel iti da un URL de forma:
`https://balasha-ro-xyz.vercel.app`

Deschide `public/index.html` si schimba linia:
```javascript
const API_BASE = 'https://balasha-ro.vercel.app/api';
// cu
const API_BASE = 'https://balasha-ro-xyz.vercel.app/api'; // URL-ul tau real
```

Apoi fa push din nou pe GitHub → Vercel redeploy automat.

---

## PASUL 4 — Conecteaza domeniu BALASHA.RO

In Vercel Dashboard:
1. Project → Settings → Domains
2. Adauga `balasha.ro` si `www.balasha.ro`
3. Vercel iti arata 2 DNS records de adaugat la registrar (unde ai cumparat domeniul):
   ```
   A     @    76.76.21.21
   CNAME www  cname.vercel-dns.com
   ```
4. Asteapta 5-30 minute → SSL automat activat ✅

Dupa conectarea domeniului, schimba si:
```
ALLOWED_ORIGIN = https://balasha.ro
```
si
```javascript
const API_BASE = 'https://balasha.ro/api';
```

---

## Endpoints API disponibile

| Endpoint | Metoda | Parametri | Descriere |
|----------|--------|-----------|-----------|
| `/api/health` | GET | — | Status server |
| `/api/matches` | GET | `league`, `date`, `source` | Meciuri zilei |
| `/api/standings` | GET | `league`, `source` | Clasament liga |
| `/api/stats` | GET | `fixture` (ID) | Statistici meci |
| `/api/chat` | POST | `{ messages: [] }` | Claude AI chatbot |

### Exemple:
```
GET /api/matches?league=PL&date=2025-04-15
GET /api/matches?league=CL&source=fd
GET /api/standings?league=BL1
GET /api/stats?fixture=1030551
POST /api/chat  { "messages": [{"role":"user","content":"Analizeaza Real Madrid"}] }
```

### League codes:
| Cod | Liga |
|-----|------|
| PL  | Premier League |
| PD  | La Liga |
| SA  | Serie A |
| BL1 | Bundesliga |
| FL1 | Ligue 1 |
| CL  | Champions League |

---

## Costuri estimate

| Serviciu | Plan gratuit | Plan platit |
|----------|-------------|-------------|
| Vercel Hosting | Gratuit (hobby) | $20/luna (pro) |
| API-Football | 100 req/zi | $12/luna (nelimitat) |
| Football-Data.org | Gratuit (ligi mari) | €10/luna (premium) |
| Anthropic Claude | $5 credite | ~$0.01/conversatie |

**Total minim pentru start: $0** (cu limitele free tier)
**Total pentru productie completa: ~$25-35/luna**

---

## Actualizare automata date

Datele se refresh-uiesc automat la fiecare **5 minute** din browser.
Pentru refresh mai frecvent, schimba in `index.html`:
```javascript
setInterval(loadLeague, 5 * 60 * 1000); // 5 minute
// schimba la:
setInterval(loadLeague, 1 * 60 * 1000); // 1 minut
```

---

## Troubleshooting

**Chatbotul nu raspunde:**
- Verifica ca `ANTHROPIC_API_KEY` e setat corect in Vercel
- Verifica ca `API_BASE` in `index.html` pointeaza la URL-ul corect
- Testeaza: `curl https://balasha.ro/api/health`

**Nu apar meciuri:**
- Verifica `API_FOOTBALL_KEY` in Vercel env vars
- Free tier: 100 requests/zi — poti atinge limita
- Fallback: football-data.org nu are limita pentru ligi mari

**CORS errors:**
- Asigura-te ca `ALLOWED_ORIGIN=https://balasha.ro` e setat
- In dezvoltare locala foloseste `ALLOWED_ORIGIN=*`
