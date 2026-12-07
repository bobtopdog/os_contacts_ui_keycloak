#!/usr/bin/env node
/**
 * DEV ONLY — a stand-in for the corporate live contacts service.
 *
 * Returns the same JSON shapes and the same quirks as the real thing, so the
 * app's adapter, proxy routes and search rules are exercised on a laptop:
 *
 *   GET /api/v1/people?searchTerm=&organisation=&orderBy=nameAlphabetical
 *   GET /api/v1/profiles/:userId
 *   GET /api/v1/organisations
 *
 * Quirks copied from live:
 *   - /people uses "userID" + "worktelephone" + "description";
 *     /profiles uses "userId" + "workphone" + "title" + "mod_date"
 *   - no matches → { people: null, peopleCount: 0, peopletotalCount: 0 }
 *   - at most 20 people per search; peopletotalCount is the full match count
 *   - searchTerm shorter than 2 characters → 500
 *   - organisation without a searchTerm → 400
 *   - no "Authorization: Bearer …" header → 401
 *
 *   node scripts/mock-live-contacts.js            # http://localhost:3005
 *   PORT=4000 node scripts/mock-live-contacts.js
 *
 * No dependencies. Never deploy this: it has no real authentication.
 */
const http = require('http');

const PORT = Number(process.env.PORT ?? 3005);
const MAX_RESULTS = 20;

// ---- Fake data --------------------------------------------------------------

const ORGS = [
  ['11111111-1111-4111-8111-111111111111', 'Department for Example Affairs', 'DEA'],
  ['22222222-2222-4222-8222-222222222222', 'Office of Sample Regulation', 'OSR'],
  ['33333333-3333-4333-8333-333333333333', 'National Demonstration Agency', 'NDA'],
  ['44444444-4444-4444-8444-444444444444', 'Northshire County Council', 'NCC'],
  ['55555555-5555-4555-8555-555555555555', 'Institute of Placeholder Studies', 'IPS'],
].map(([id, name, short]) => ({
  id,
  name,
  iconURL: `https://example.invalid/icons/${short.toLowerCase()}.png`,
  keycloakOrgName: short.toLowerCase(),
  partnerCommunityMetaId: `meta-${short.toLowerCase()}`,
  peopleSearchOrgName: name,
  peopleSearchType: 'organisation',
}));

const FIRST = ['Bob', 'David', 'Sarah', 'Priya', 'James', 'Aisha', 'Tom', 'Megan', 'Owen', 'Fatima', 'Liam', 'Grace', 'Daniel'];
const LAST = ['Topdog','Smith', 'Jones', 'Patel', 'Williams', 'Khan', 'Taylor', 'Davies', 'Evans', 'Ahmed', 'Brown'];
const ROLES = ['Head of Policy', 'Senior Analyst', 'Programme Director', 'Private Secretary',
  'Communications Lead', 'Deputy Director', 'Policy Adviser', 'Chief of Staff'];

// 120 people: every first name × every surname. Plenty of "Smith"s to hit the 20 cap.
const PEOPLE = [];
FIRST.forEach((first, f) => {
  LAST.forEach((last, l) => {
    const n = f * LAST.length + l;
    const org = ORGS[(f + l) % ORGS.length];
    const id = `${last.toLowerCase()}${first[0]}_${10 + f}`;          // e.g. smithD_10
    PEOPLE.push({
      id,
      // Quirk seen in live data: some records carry the full name in "firstname"
      firstname: n % 17 === 0 ? `${first} ${last}` : first,
      surname: last,
      organisationId: org.id,
      organisation: org.name,
      role: ROLES[n % ROLES.length],
      email: `${first}.${last}@${org.keycloakOrgName}.example`.toLowerCase(),
      work: `020 7946 0${String(100 + n).slice(-3)}`,
      home: n % 3 === 0 ? `07700 900${String(100 + n).slice(-3)}` : '',
      modified: `2026-${String(1 + (n % 10)).padStart(2, '0')}-${String(1 + (n % 27)).padStart(2, '0')}`,
    });
  });
});

// ---- Shapes (deliberately different between /people and /profiles) ----------

const toPerson = (p) => ({
  userID: p.id,                    // capital D here…
  firstname: p.firstname,
  surname: p.surname,
  organisation: p.organisation,
  description: p.role,
  email: p.email,
  worktelephone: p.work,
  telephone: p.home,
});

const toProfile = (p) => ({
  userId: p.id,                    // …lower-case d here
  firstname: p.firstname,
  surname: p.surname,
  organisation: p.organisation,
  title: p.role,
  email: p.email,
  workphone: p.work,
  telephone: p.home,
  mod_date: p.modified,
});

// ---- Server -----------------------------------------------------------------

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname.replace(/\/+$/, '');
  const log = (status) => console.log(`${status}  ${req.method} ${url.pathname}${url.search}`);

  if (req.method !== 'GET') { log(405); return send(res, 405, { error: 'Method Not Allowed' }); }

  if (!/^Bearer\s+\S+/.test(req.headers.authorization ?? '')) {
    log(401); return send(res, 401, { error: 'Unauthorized' });
  }

  // GET /api/v1/organisations
  if (path === '/api/v1/organisations') {
    log(200);
    return send(res, 200, { organisations: ORGS, organisationcount: ORGS.length });
  }

  // GET /api/v1/profiles/:userId
  const profile = path.match(/^\/api\/v1\/profiles\/([^/]+)$/);
  if (profile) {
    const id = decodeURIComponent(profile[1]);
    const person = PEOPLE.find((p) => p.id === id);
    if (!person) { log(404); return send(res, 404, { error: 'Not Found' }); }
    log(200);
    return send(res, 200, toProfile(person));
  }

  // GET /api/v1/people
  if (path === '/api/v1/people') {
    const term = (url.searchParams.get('searchTerm') ?? '').trim().toLowerCase();
    const org = (url.searchParams.get('organisation') ?? '').trim();

    if (!term && org) { log(400); return send(res, 400, { error: 'Bad Request' }); }
    if (term.length < 2) { log(500); return send(res, 500, { error: 'Internal Server Error' }); }

    const matches = PEOPLE
      .filter((p) => !org || p.organisationId === org)
      .filter((p) => [p.firstname, p.surname, p.role, p.email].some((v) => v.toLowerCase().includes(term)))
      .sort((a, b) => a.surname.localeCompare(b.surname) || a.firstname.localeCompare(b.firstname));

    const page = matches.slice(0, MAX_RESULTS).map(toPerson);
    log(200);
    return send(res, 200, {
      people: page.length ? page : null,          // null, not [] — as live does
      peopleCount: page.length,
      peopletotalCount: matches.length,
    });
  }

  log(404);
  send(res, 404, { error: 'Not Found' });
});

server.listen(PORT, () => {
  console.log(`Mock live contacts service on http://localhost:${PORT}/api/v1`);
  console.log(`${PEOPLE.length} people, ${ORGS.length} organisations. Try a contact id such as ${PEOPLE[0].id}.`);
});
