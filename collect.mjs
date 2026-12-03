// Runs every 15 minutes in GitHub Actions. No AI involved.
// Reads the "Questors" tab of the America House Google Sheet and writes questors.json,
// which america.co/quests shows as Live Questors. (Views come from the AH view tracker.)
import fs from 'node:fs';

const SHEET_ID = process.env.SHEET_ID || '';
const now = new Date();

function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
// Only write when something other than the timestamp changed, so the repo isn't committed every 15 minutes.
function writeJson(file, data) {
  const prev = readJson(file, null), same = prev && JSON.stringify({ ...prev, updatedAt: 0 }) === JSON.stringify({ ...data, updatedAt: 0 });
  if (!same) fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  return !same;
}

function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head = [], ...body] = rows.filter(r => r.some(v => v.trim()));
  const keys = head.map(h => h.trim().toLowerCase());
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}

async function sheet(tab) {
  if (!SHEET_ID) throw Error('SHEET_ID is not set');
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(SHEET_ID)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`;
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error(`Sheet tab "${tab}" unavailable (${r.status}). Is the sheet shared as "Anyone with the link can view"?`);
  return parseCsv(await r.text());
}

// Find a column by name. Exact header wins, then a header that contains the word;
// `skip` stops e.g. "questors name" from being read as the quest column.
const pick = (row, names, skip = []) => {
  const keys = Object.keys(row).filter(k => k && !skip.some(s => k.includes(s)));
  for (const n of names) { const k = keys.find(k => k === n); if (k) return row[k]; }
  for (const n of names) { const k = keys.find(k => k.includes(n)); if (k) return row[k]; }
  return '';
};
const yes = v => !/^(no|n|false|0|hide|hidden)$/i.test(String(v || '').trim());
const handleOf = v => String(v || '').trim().replace(/^https?:\/\/(www\.)?(instagram|tiktok|youtube)\.com\/@?/i, '').replace(/^@+/, '').replace(/[/?#].*$/, '').toLowerCase();
function isoDate(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), y, mo, d;
  if (m) [, y, mo, d] = m; else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, mo, d, y] = m; else return null;
  const out = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return new Date(out + 'T00:00:00Z').toISOString().slice(0, 10) === out ? out : null;
}

// ---- Questors ----
async function questors() {
  const rows = await sheet('Questors'), out = [], problems = [];
  for (const [i, r] of rows.entries()) {
    if (!yes(pick(r, ['show']))) continue;
    const q = { name: pick(r, ['name']), handle: handleOf(pick(r, ['instagram', 'handle'])), platform: 'instagram', quest: pick(r, ['quest', 'doing'], ['name']).replace(/^day\s*(\d+|x|n)?\s*of\s*/i, ''), startDate: isoDate(pick(r, ['day 1', 'start'])) };
    if (!q.name || !/^[a-z0-9._]{1,30}$/.test(q.handle) || !q.quest || !q.startDate) { problems.push(`Questors row ${i + 2}`); continue; }
    out.push(q);
  }
  if (problems.length) console.warn('Skipped (missing name, handle, quest or Day 1 date):', problems.join(', '));
  return { schemaVersion: 1, updatedAt: now.toISOString(), questors: out };
}

let failed = false;
try { const q = await questors(); console.log(writeJson('questors.json', q) ? `questors.json updated: ${q.questors.length} questors` : 'questors.json unchanged'); } catch (e) { failed = true; console.error('Questors:', e.message); }
if (failed) process.exitCode = 1;
