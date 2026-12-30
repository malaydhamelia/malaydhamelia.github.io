// Writes busy.json: how busy each day is, and which hours are free for a meeting.
// Event titles, times, attendees and links are never written.
//
// "heat"  1 (light) to 4 (busiest) per day; a day that is not listed has nothing planned.
// "free"  from tomorrow on, the hours free for meetings, such as { "2027-01-06": [["14:00", "18:00"]] }.
//
// The heat comes from the number of events and the hours in the day: meetings + preparation + work, plus the
// busy periods and deadlines in content/schedule.json, which also holds how a day is divided.
// What an event is, is read from its title or description (neither is published):
//   title starts with "prep"                               preparation
//   title starts with "work" or "focus", or the
//   description starts with "Giant To-Do"                  own work
//   title starts with a course code such as "DES 612"      a class
//   anything else                                          a meeting
// On top of that, every hour of meetings and classes adds PREP_PER_MEETING_HOUR of preparation (default 0.5).
// A timed event counts on the day it starts, up to 12 hours. All-day events count as events, not as hours.
//
// Needs these environment variables (set as GitHub Actions secrets):
//   GOOGLE_SERVICE_ACCOUNT_JSON  full contents of the service account key file
//   CALENDAR_ID                  the email address of the calendar to count
// Optional: TIMEZONE (default Asia/Kolkata), MONTHS_BACK (12), MONTHS_AHEAD (6), OUT (busy.json),
//           SETTINGS (content/schedule.json), PREP_PER_MEETING_HOUR (0.5),
//           IGNORE_TITLES (a regular expression, default \blunch\b): events whose title matches are left out
//           altogether, so a daily lunch does not count.

import { createSign } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TIMEZONE = process.env.TIMEZONE || 'Asia/Kolkata';
const MONTHS_BACK = Number(process.env.MONTHS_BACK || 12);
const MONTHS_AHEAD = Number(process.env.MONTHS_AHEAD || 6);
const OUT = process.env.OUT || 'busy.json';
const SETTINGS = process.env.SETTINGS || 'content/schedule.json';
const PREP_PER_MEETING_HOUR = Number(process.env.PREP_PER_MEETING_HOUR ?? 0.5);
let IGNORE = /\blunch\b/i;
try { if (process.env.IGNORE_TITLES) IGNORE = new RegExp(process.env.IGNORE_TITLES, 'i'); } catch { /* keep the default */ }
// Events that are not counted: the daily lunch (by title), cancelled, declined, working location and birthdays.
const skipped = (e) =>
  !e || e.status === 'cancelled' ||
  e.eventType === 'workingLocation' || e.eventType === 'birthday' ||
  IGNORE.test(String(e.summary || '')) ||
  (Array.isArray(e.attendees) && e.attendees.some((a) => a && a.self && a.responseStatus === 'declined'));

// "class", "prep", "work" or "meeting"
function kindOf(e) {
  const title = String(e.summary || '').trim();
  if (/^prep/i.test(title)) return 'prep';
  if (/^(work|focus)/i.test(title) || /^\s*Giant To-Do\b/i.test(String(e.description || ''))) return 'work';
  if (/^[A-Z]{2,4} ?\d{3}\b/.test(title)) return 'class';
  return 'meeting';
}

const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

const pad = (n) => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return { y, m: m - 1, d }; };

export function dayOf(date) {
  const o = {};
  for (const p of dayFmt.formatToParts(date)) o[p.type] = p.value;
  return `${o.year}-${o.month}-${o.day}`;
}

export function addDays(k, n) {
  const { y, m, d } = parseKey(k);
  const t = new Date(Date.UTC(y, m, d + n));
  return key(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
}

// events: items from the Calendar API (singleEvents=true). from/to: inclusive YYYY-MM-DD.
export function countDays(events, from, to) {
  const counts = {};
  for (const e of events) {
    if (skipped(e)) continue;

    let s, t;
    if (e.start && e.start.date) {
      // All-day event: the end date is exclusive.
      s = e.start.date;
      t = e.end && e.end.date ? addDays(e.end.date, -1) : s;
      if (t < s) t = s;
    } else if (e.start && e.start.dateTime) {
      const a = new Date(e.start.dateTime);
      if (Number.isNaN(a.getTime())) continue;
      const b = e.end && e.end.dateTime ? new Date(e.end.dateTime) : a;
      s = dayOf(a);
      // An event ending exactly at midnight does not count towards the next day.
      t = b > a ? dayOf(new Date(b.getTime() - 1)) : s;
    } else {
      continue;
    }

    let d = s < from ? from : s;
    const stop = t > to ? to : t;
    for (let guard = 0; d <= stop && guard < 62; guard++, d = addDays(d, 1)) {
      counts[d] = (counts[d] || 0) + 1;
    }
  }
  return counts;
}

// events: as for countDays. Returns { "YYYY-MM-DD": [meetingHours, prepHours, workHours] } for days with any load.
export function loadDays(events, from, to, prepPerMeetingHour = PREP_PER_MEETING_HOUR) {
  const raw = {};
  for (const e of events) {
    if (skipped(e)) continue;
    if (!(e.start && e.start.dateTime)) continue;   // all-day events carry no hours
    const a = new Date(e.start.dateTime);
    const b = e.end && e.end.dateTime ? new Date(e.end.dateTime) : a;
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) continue;
    const day = dayOf(a);
    if (day < from || day > to) continue;
    const hours = Math.min(12, Math.max(0, (b - a) / 36e5));
    const slot = { prep: 1, work: 2 }[kindOf(e)] || 0;
    (raw[day] = raw[day] || [0, 0, 0])[slot] += hours;
  }
  const half = (h) => Math.round(h * 2) / 2;   // to the nearest half hour
  const out = {};
  for (const day of Object.keys(raw).sort()) {
    const [meet, prep, work] = raw[day];
    const parts = [half(meet), half(prep + meet * prepPerMeetingHour), half(work)];
    if (parts[0] + parts[1] + parts[2] > 0) out[day] = parts;
  }
  return out;
}

// ---- Free hours --------------------------------------------------------------
// Times of day are minutes since midnight; a list of [start, end] pairs is kept sorted and without overlaps.
const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const mins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const total = (list) => list.reduce((n, [a, b]) => n + b - a, 0);

function union(list) {
  const out = [];
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
function without(list, taken) {
  let out = list;
  for (const [a, b] of taken) {
    out = out.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]].filter(([p, q]) => q > p)));
  }
  return out;
}
// Splits the first `n` minutes of a list from the rest.
function split(list, n) {
  const first = [], rest = [];
  for (const [a, b] of list) {
    const cut = Math.min(b, a + Math.max(0, n));
    if (cut > a) first.push([a, cut]);
    if (cut < b) rest.push([cut, b]);
    n -= cut - a;
  }
  return { first, rest };
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const isWeekday = (day) => ![0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
const isWorkday = (day, cfg) => isWeekday(day) && !cfg.holidays.includes(day);
const periodsOn = (day, cfg) => (isWorkday(day, cfg) ? cfg.periods.filter((p) => day >= p.from && day <= p.to) : []);
// Hours of work for the deadlines ahead: 1 on the first day of the run-up, one more each day after that.
const deadlineHours = (day, cfg) => cfg.deadlines.reduce((n, due) => {
  const left = daysBetween(day, due);
  return left >= 0 && left < cfg.runUp ? n + cfg.runUp - left : n;
}, 0);
// The shade starts weeks earlier than the free hours shrink: `weeksBefore` has the hours for each week, earliest first.
const deadlineShade = (day, cfg) => cfg.deadlines.reduce((n, due) => {
  const left = daysBetween(day, due);
  if (left < 0) return n;
  const week = cfg.weeksBefore[cfg.weeksBefore.length - 1 - Math.floor(left / 7)] || 0;
  return n + Math.max(week, left < cfg.runUp ? cfg.runUp - left : 0);
}, 0);
export const plannedHours = (day, cfg) => periodsOn(day, cfg).reduce((n, p) => n + p.hours, 0) + deadlineShade(day, cfg);

// The hours of one day that are free for a meeting, in half hours. `events` are that day's timed events.
export function freeOn(day, events, cfg) {
  if (!isWorkday(day, cfg)) return [];
  const busy = { class: [], prep: [], work: [], meeting: [] };
  for (const e of events) {
    const a = mins(clockFmt.format(new Date(e.start.dateTime)));
    const length = (new Date(e.end.dateTime) - new Date(e.start.dateTime)) / 6e4;
    if (length > 0) busy[kindOf(e)].push([a, Math.min(1440, a + length)]);
  }
  const all = union(Object.values(busy).flat());
  const halfHours = (list) => list.map(([a, b]) => [Math.ceil(a / 30) * 30, Math.floor(b / 30) * 30]).filter(([a, b]) => b > a);

  // Hours promised on a weekday: only an event in them takes them away, not a deadline or a busy period.
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const fixed = cfg.fixed.find((f) => WEEKDAYS.indexOf(f.day) === weekday && day >= f.from && day <= f.to);
  if (fixed) return halfHours(without([fixed.open.map(mins)], all)).map((slot) => slot.map(hhmm));

  const classes = union(busy.class);
  const periods = periodsOn(day, cfg);
  const open = periods.map((p) => p.open).find(Boolean);
  const classDay = !open && total(classes) >= 180;
  const rule = classDay ? cfg.classDay : cfg.day;

  // Work for a deadline first fills the own-work hours; what is left over comes out of the meeting hours.
  const extra = Math.max(0, deadlineHours(day, cfg) - rule.work) * 60;
  const most = periods.length ? Math.min(...periods.map((p) => p.meetings)) : rule.meetings;
  const shortClasses = classDay ? 0 : total(classes);
  const left = most * 60 - extra - total(union(busy.meeting)) - shortClasses;

  let hours;
  if (open) {
    hours = without([open.map(mins)], all);
  } else if (classDay) {
    const after = Math.ceil(classes[classes.length - 1][1] / 30) * 30;
    hours = split(without([[after, mins(rule.until)]], all), rule.work * 60 + extra - total(busy.work)).rest;
  } else {
    const [lunch, afterLunch] = rule.lunch.map(mins);
    hours = without([[mins(rule.from), lunch], [afterLunch, mins(rule.to)]], all);
    hours = split(hours, rule.work * 60 + extra - total(busy.work)).rest;   // own work
    hours = split(hours, rule.buffer * 60).rest;                            // the buffer is not free
    hours = without(hours, [[0, mins(rule.from) + rule.work * 60]]);        // nor is the own-work block, even when empty
  }
  return split(halfHours(hours), Math.floor(left / 30) * 30).first.map((slot) => slot.map(hhmm));
}

// 0 (nothing planned) to 4 (busiest): the highest shade that the day's events or its hours reach.
export function levelOf(count, hours, cfg) {
  const reached = (steps, n) => steps.filter((step) => n >= step).length;
  return Math.max(reached(cfg.minEvents, count), reached(cfg.minHours, hours));
}

export function build(events, from, to, today, cfg) {
  const counts = countDays(events, from, to);
  const parts = loadDays(events, from, to);
  const timed = {};
  for (const e of events) {
    if (skipped(e) || e.transparency === 'transparent' || !(e.start && e.start.dateTime && e.end && e.end.dateTime)) continue;
    const day = dayOf(new Date(e.start.dateTime));
    (timed[day] = timed[day] || []).push(e);
  }
  const heat = {}, free = {};
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const hours = (parts[day] || []).reduce((a, b) => a + b, 0) + plannedHours(day, cfg);
    const level = levelOf(counts[day] || 0, hours, cfg);
    if (level) heat[day] = level;
    if (day <= today) continue;
    const slots = freeOn(day, timed[day] || [], cfg);
    if (slots.length) free[day] = slots;
  }
  return { updated: today, timeZone: TIMEZONE, from, to, heat, free };
}

function die(msg) {
  console.error(msg);
  process.exit(1);
}

const b64url = (data) => Buffer.from(data).toString('base64url');

async function getAccessToken(creds) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claim = {
    iss: creds.client_email,
    scope: 'https://www.googleapis.com/auth/calendar.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claim))}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(creds.private_key).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) die(`Could not get a Google access token: ${json.error_description || json.error || res.status}`);
  return json.access_token;
}

async function fetchEvents(token, calendarId, timeMin, timeMax) {
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  const events = [];
  let pageToken = null;
  for (let page = 0; page < 50; page++) {
    const params = new URLSearchParams({
      timeMin, timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: '2500',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${base}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    const json = await res.json().catch(() => ({}));
    if (res.status === 404) {
      die('Calendar not found. Share the calendar with the service account email ("See all event details") and check CALENDAR_ID.');
    }
    if (!res.ok) die(`Google Calendar API error ${res.status}: ${(json.error && json.error.message) || 'unknown error'}`);
    if (Array.isArray(json.items)) events.push(...json.items);
    pageToken = json.nextPageToken || null;
    if (!pageToken) break;
  }
  return events;
}

async function main() {
  const calendarId = process.env.CALENDAR_ID;
  if (!calendarId) die('CALENDAR_ID is not set.');
  let creds;
  try {
    creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '');
  } catch {
    die('GOOGLE_SERVICE_ACCOUNT_JSON is missing or is not valid JSON. Paste the whole key file as the secret.');
  }
  if (!creds.client_email || !creds.private_key) die('The service account key is missing client_email or private_key.');

  const today = parseKey(dayOf(new Date()));
  const startIdx = today.y * 12 + today.m - MONTHS_BACK;
  const endIdx = today.y * 12 + today.m + MONTHS_AHEAD;
  const fromY = Math.floor(startIdx / 12), fromM = startIdx % 12;
  const toY = Math.floor(endIdx / 12), toM = endIdx % 12;
  const lastDay = new Date(Date.UTC(toY, toM + 1, 0)).getUTCDate();
  const from = key(fromY, fromM, 1);
  const to = key(toY, toM, lastDay);

  // One day of padding either side (in UTC) so any time zone is covered; countDays clamps to from/to.
  const timeMin = new Date(Date.UTC(fromY, fromM, 1) - 864e5).toISOString();
  const timeMax = new Date(Date.UTC(toY, toM, lastDay + 1) + 864e5).toISOString();

  const token = await getAccessToken(creds);
  const events = await fetchEvents(token, calendarId, timeMin, timeMax);
  const cfg = JSON.parse(readFileSync(SETTINGS, 'utf8'));

  // `updated` is a date only, so a run that finds nothing new produces an identical file and no commit.
  const out = build(events, from, to, dayOf(new Date()), cfg);
  const text = JSON.stringify(out, null, 1) + '\n';
  if (existsSync(OUT) && readFileSync(OUT, 'utf8') === text) {
    console.log(`${OUT} is already up to date.`);
    return;
  }
  writeFileSync(OUT, text);
  console.log(`Wrote ${OUT}: ${Object.keys(out.heat).length} busy days, ${Object.keys(out.free).length} with free hours (${from} to ${to}).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => die(`Update failed: ${err && err.message ? err.message : err}`));
}
