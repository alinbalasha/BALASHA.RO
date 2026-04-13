/**
 * BALASHA.RO — Backend API (Vercel Serverless / Node.js)
 * 
 * Endpoints:
 *   GET  /api/matches?league=PL&date=today    → meciuri live/upcoming
 *   GET  /api/standings?league=PL             → clasament liga
 *   GET  /api/stats?fixture=12345             → statistici meci
 *   POST /api/chat                            → proxy Claude AI
 *   GET  /api/health                          → status
 *
 * ENV vars (set in Vercel dashboard or .env):
 *   API_FOOTBALL_KEY   — de la api-football.com
 *   FOOTBALL_DATA_KEY  — de la football-data.org
 *   ANTHROPIC_API_KEY  — de la console.anthropic.com
 *   ALLOWED_ORIGIN     — ex: https://balasha.ro (CORS)
 */

const LEAGUE_MAP = {
  PL:   { apif: 39,  fd: 'PL',  name: 'Premier League' },
  PD:   { apif: 140, fd: 'PD',  name: 'La Liga' },
  SA:   { apif: 135, fd: 'SA',  name: 'Serie A' },
  BL1:  { apif: 78,  fd: 'BL1', name: 'Bundesliga' },
  FL1:  { apif: 61,  fd: 'FL1', name: 'Ligue 1' },
  CL:   { apif: 2,   fd: 'CL',  name: 'Champions League' },
};

// ── helpers ──────────────────────────────────────────────────────────────────

function today() {
  return new Date().toISOString().split('T')[0]; // YYYY-MM-DD
}

function cors(res, origin) {
  const allowed = process.env.ALLOWED_ORIGIN || '*';
  res.setHeader('Access-Control-Allow-Origin', allowed);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=60');
}

function json(res, data, status = 200) {
  res.status(status).json(data);
}

// ── API-Football wrapper ─────────────────────────────────────────────────────

async function apifFootball(path) {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error('API_FOOTBALL_KEY not set');
  const url = `https://v3.football.api-sports.io${path}`;
  const r = await fetch(url, {
    headers: { 'x-apisports-key': key }
  });
  if (!r.ok) throw new Error(`API-Football ${r.status}`);
  const d = await r.json();
  if (d.errors && Object.keys(d.errors).length)
    throw new Error(JSON.stringify(d.errors));
  return d.response;
}

// ── Football-Data.org wrapper ────────────────────────────────────────────────

async function footballData(path) {
  const key = process.env.FOOTBALL_DATA_KEY;
  if (!key) throw new Error('FOOTBALL_DATA_KEY not set');
  const url = `https://api.football-data.org/v4${path}`;
  const r = await fetch(url, { headers: { 'X-Auth-Token': key } });
  if (!r.ok) throw new Error(`Football-Data ${r.status}`);
  return r.json();
}

// ── Route handlers ───────────────────────────────────────────────────────────

async function handleMatches(req, res) {
  const { league = 'PL', date = today(), source = 'apif' } = req.query;
  const leagueInfo = LEAGUE_MAP[league] || LEAGUE_MAP.PL;

  try {
    if (source === 'fd') {
      // Football-Data.org
      const data = await footballData(`/competitions/${leagueInfo.fd}/matches?dateFrom=${date}&dateTo=${date}`);
      const matches = (data.matches || []).map(m => ({
        id: m.id,
        homeTeam: m.homeTeam.shortName || m.homeTeam.name,
        awayTeam: m.awayTeam.shortName || m.awayTeam.name,
        homeScore: m.score.fullTime.home,
        awayScore: m.score.fullTime.away,
        status: m.status,
        utcDate: m.utcDate,
        league: leagueInfo.name,
        minute: null,
      }));
      return json(res, { source: 'football-data.org', league: leagueInfo.name, date, matches });
    }

    // API-Football (default)
    const fixtures = await apifFootball(`/fixtures?league=${leagueInfo.apif}&date=${date}&timezone=Europe/Bucharest`);
    const matches = fixtures.map(f => ({
      id: f.fixture.id,
      homeTeam: f.teams.home.name,
      awayTeam: f.teams.away.name,
      homeLogo: f.teams.home.logo,
      awayLogo: f.teams.away.logo,
      homeScore: f.goals.home,
      awayScore: f.goals.away,
      status: f.fixture.status.short,      // NS, 1H, HT, 2H, FT, etc.
      statusLong: f.fixture.status.long,
      minute: f.fixture.status.elapsed,
      utcDate: f.fixture.date,
      venue: f.fixture.venue.name,
      league: f.league.name,
      leagueLogo: f.league.logo,
      round: f.league.round,
    }));
    return json(res, { source: 'api-football.com', league: leagueInfo.name, date, matches });

  } catch (err) {
    // Fallback: return demo data so UI never breaks
    console.error('[matches]', err.message);
    return json(res, {
      source: 'demo',
      league: leagueInfo.name,
      date,
      error: err.message,
      matches: getDemoMatches(leagueInfo.name),
    });
  }
}

async function handleStandings(req, res) {
  const { league = 'PL', source = 'fd' } = req.query;
  const leagueInfo = LEAGUE_MAP[league] || LEAGUE_MAP.PL;

  try {
    if (source === 'fd') {
      const data = await footballData(`/competitions/${leagueInfo.fd}/standings`);
      const table = data.standings?.[0]?.table || [];
      const standings = table.map(t => ({
        position: t.position,
        team: t.team.shortName || t.team.name,
        crest: t.team.crest,
        played: t.playedGames,
        won: t.won,
        draw: t.draw,
        lost: t.lost,
        gf: t.goalsFor,
        ga: t.goalsAgainst,
        gd: t.goalDifference,
        points: t.points,
        form: t.form,
      }));
      return json(res, { source: 'football-data.org', league: leagueInfo.name, standings });
    }

    const data = await apifFootball(`/standings?league=${leagueInfo.apif}&season=2024`);
    const table = data[0]?.league?.standings?.[0] || [];
    const standings = table.map(t => ({
      position: t.rank,
      team: t.team.name,
      logo: t.team.logo,
      played: t.all.played,
      won: t.all.win,
      draw: t.all.draw,
      lost: t.all.lose,
      gf: t.all.goals.for,
      ga: t.all.goals.against,
      gd: t.goalsDiff,
      points: t.points,
      form: t.form,
    }));
    return json(res, { source: 'api-football.com', league: leagueInfo.name, standings });

  } catch (err) {
    console.error('[standings]', err.message);
    return json(res, { source: 'demo', league: leagueInfo.name, error: err.message, standings: [] });
  }
}

async function handleStats(req, res) {
  const { fixture } = req.query;
  if (!fixture) return json(res, { error: 'fixture param required' }, 400);

  try {
    const [statsRaw, eventsRaw, lineupsRaw] = await Promise.all([
      apifFootball(`/fixtures/statistics?fixture=${fixture}`),
      apifFootball(`/fixtures/events?fixture=${fixture}`),
      apifFootball(`/fixtures/lineups?fixture=${fixture}`),
    ]);

    const buildTeamStats = (raw) => {
      const stats = {};
      (raw.statistics || []).forEach(s => { stats[s.type] = s.value; });
      return { team: raw.team.name, logo: raw.team.logo, stats };
    };

    return json(res, {
      fixtureId: fixture,
      statistics: statsRaw.map(buildTeamStats),
      events: eventsRaw.map(e => ({
        time: e.time.elapsed,
        team: e.team.name,
        player: e.player?.name,
        assist: e.assist?.name,
        type: e.type,   // Goal, Card, subst
        detail: e.detail,
        comments: e.comments,
      })),
      lineups: lineupsRaw.map(l => ({
        team: l.team.name,
        logo: l.team.logo,
        formation: l.formation,
        startXI: l.startXI.map(p => ({ name: p.player.name, number: p.player.number, pos: p.player.pos })),
        substitutes: l.substitutes.map(p => ({ name: p.player.name, number: p.player.number })),
      })),
    });
  } catch (err) {
    console.error('[stats]', err.message);
    return json(res, { error: err.message }, 500);
  }
}

async function handleChat(req, res) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json(res, { error: 'ANTHROPIC_API_KEY not set on server' }, 500);

  const { messages, systemExtra = '' } = req.body || {};
  if (!messages || !Array.isArray(messages))
    return json(res, { error: 'messages array required' }, 400);

  const SYSTEM = `Esti BALASHA AI — asistentul virtual al influencerului sportiv BALASHA de pe TikTok si BALASHA.RO.

Raspunzi INTOTDEAUNA in limba romana. Esti expert in fotbal, prietenos, direct si entuziast.

Cunostinte complete:
- Predictii fotbal: Premier League, La Liga, Serie A, Bundesliga, Champions League, Ligue 1
- Statistici avansate: xG, posesie, cornere, forma echipe, head-to-head, accidentati, ratinguri jucatori
- Date live integrate din: API-Football, Football-Data.org, Sofascore, Flashscore
- Pachete BALASHA.RO:
    * 🧤 Parada Portarilor — 20 lei/zi (portari fara gol primit)
    * ⚽ Marcatorii Zilei — 20 lei/zi (jucatori care vor marca)
    * 🎯 Cota 2 a Zilei — 10 lei/zi (o selectie cota minima 2.00)
    * 🎟️ Biletul Zilei — 25 lei/zi (bilet combinat 4-5 meciuri, cota 3.0-6.0)
    * 💣 Biletul Bomba — 30 lei/zi (bilet premium 5-7 meciuri, cota 8.0-20.0)
- Contact: Telegram @balasha_predictii, TikTok @balasha.ro, Instagram @balasha.oficial, balasha.ro
- Statistici BALASHA: 87% rata succes, 500+ bilete publicate, 12K+ followeri TikTok

Comportament:
- Raspunde ca un expert real in fotbal cu personalitate proprie
- Ofera analize concrete cu argumente statistice (xG, forma, H2H, accidentati)
- Foloseste emoji sportive natural si ocazional
- Promoveaza natural pachetele cand e relevant
- Fii conversational, nu robotizat
- Cand analizezi un meci, mentioneaza factori concreti: forma last-5, xG mediu, accidentati importanti, cota recomandata
- Nu garantezi niciodata rezultate, dar esti increzator si bazat pe date
- Mentioneaza pariere responsabila cand e contextual potrivit
${systemExtra}`;

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 900,
        system: SYSTEM,
        messages: messages.slice(-12), // keep last 12 turns to manage tokens
      }),
    });

    if (!r.ok) {
      const err = await r.json();
      return json(res, { error: err.error?.message || 'Anthropic error' }, r.status);
    }

    const d = await r.json();
    const reply = d.content?.[0]?.text || '';
    return json(res, {
      reply,
      inputTokens: d.usage?.input_tokens,
      outputTokens: d.usage?.output_tokens,
    });
  } catch (err) {
    console.error('[chat]', err.message);
    return json(res, { error: err.message }, 500);
  }
}

// ── Demo data fallback ────────────────────────────────────────────────────────

function getDemoMatches(league) {
  return [
    { id: 1, homeTeam: 'Arsenal', awayTeam: 'Chelsea', homeScore: null, awayScore: null, status: 'NS', minute: null, utcDate: new Date().toISOString(), league, prediction: 'Arsenal Castiga', predClass: 'pw' },
    { id: 2, homeTeam: 'Real Madrid', awayTeam: 'Atletico', homeScore: null, awayScore: null, status: 'NS', minute: null, utcDate: new Date().toISOString(), league, prediction: 'GG Ambele Marcheaza', predClass: 'pg' },
    { id: 3, homeTeam: 'Bayern', awayTeam: 'Dortmund', homeScore: null, awayScore: null, status: 'NS', minute: null, utcDate: new Date().toISOString(), league, prediction: 'Over 2.5', predClass: 'po' },
  ];
}

// ── Vercel entry point ───────────────────────────────────────────────────────

module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const url = req.url.split('?')[0].replace(/^\/api/, '');

  try {
    if (url === '/health' || url === '/')
      return json(res, { status: 'ok', version: '2.0', timestamp: new Date().toISOString() });

    if (url === '/matches' && req.method === 'GET') return handleMatches(req, res);
    if (url === '/standings' && req.method === 'GET') return handleStandings(req, res);
    if (url === '/stats' && req.method === 'GET') return handleStats(req, res);
    if (url === '/chat' && req.method === 'POST') return handleChat(req, res);

    return json(res, { error: 'Not found' }, 404);
  } catch (err) {
    console.error('[global]', err);
    return json(res, { error: 'Internal server error' }, 500);
  }
};
