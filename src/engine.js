// Pure timetable logic. No DOM access here.

const IST = 'Asia/Kolkata';
const WEEKDAYS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

const istFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});

export function istClock(date = new Date()) {
  const p = {};
  for (const part of istFormatter.formatToParts(date)) p[part.type] = part.value;
  return {
    ymd: `${p.year}${p.month}${p.day}`,
    weekday: WEEKDAYS[p.weekday],
    min: Number(p.hour) * 60 + Number(p.minute) + Number(p.second) / 60,
  };
}

// "2026-12-01T09:00" interpreted as IST wall time.
export function clockFromIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || '');
  if (!m) return null;
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - 330 * 60000);
  return istClock(date);
}

export function shiftYmd(ymd, days) {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) + days * 86400000);
  const ymd2 = d.toISOString().slice(0, 10).replace(/-/g, '');
  return { ymd: ymd2, weekday: (d.getUTCDay() + 6) % 7 };
}

// Clock for a service-day minute (240..1500) relative to the service day of `base`.
export function clockAtServiceMinute(base, serviceMin) {
  const serviceDay = base.min < 240 ? shiftYmd(base.ymd, -1) : { ymd: base.ymd, weekday: base.weekday };
  if (serviceMin >= 1440) return { ...shiftYmd(serviceDay.ymd, 1), min: serviceMin - 1440 };
  return { ...serviceDay, min: serviceMin };
}

export function serviceMinute(clock) {
  return clock.min < 240 ? clock.min + 1440 : clock.min;
}

export function serviceActive(service, yyyymmdd, weekday) {
  if (yyyymmdd < service.start || yyyymmdd > service.end) return false;
  if (service.added.includes(yyyymmdd)) return true;
  if (service.removed.includes(yyyymmdd)) return false;
  return service.days[weekday] === 1;
}

export function fmtTime(min) {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function normalize(s) {
  return String(s)
    .toLowerCase()
    .replace(/['’`.\-()]/g, '')
    .replace(/\b(road|rd|junction|jn|station|stn)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const ALIASES = {
  CSMT: ['VT', 'CST', 'Victoria Terminus', 'Bombay VT', 'CSTM', 'Chhatrapati Shivaji Terminus'],
  MMCT: ['Bombay Central', 'BCT'],
  KCE: ['Kings Circle'],
  BSR: ['Vasai'],
  BEPR: ['Belapur'],
  SWDV: ['Seawoods', 'Nerul Seawoods'],
  GTBN: ['GTB Nagar'],
  KYN: ['Kalyan'],
  DIVA: ['Diva'],
  MM: ['Mahim'],
  PL: ['Elphinstone', 'Elphinstone Road'],
  PBHD: ['Elphinstone Road'],
  CLA: ['Coorla'],
  NRL: ['Neral'],
  VDLR: ['Wadala'],
};

export function shortName(name) {
  return name === 'Chhatrapati Shivaji Maharaj Terminus' ? 'CSMT' : name;
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

function isSubsequence(q, s) {
  let i = 0;
  for (const ch of s) if (ch === q[i]) i++;
  return i === q.length;
}

export function createEngine(data) {
  const { stations, trips, services, routes, lines } = data;

  const byName = new Map();
  stations.forEach((s, i) => {
    if (!byName.has(s.name)) byName.set(s.name, []);
    byName.get(s.name).push(i);
  });

  const stationGroups = [...byName.entries()].map(([name, idxs]) => {
    const lineSet = new Set();
    idxs.forEach((i) => stations[i].lines.forEach((l) => lineSet.add(l)));
    const codes = idxs.map((i) => stations[i].code);
    const keys = [name, ...codes];
    codes.forEach((c) => (ALIASES[c] || []).forEach((a) => keys.push(a)));
    return {
      name,
      short: shortName(name),
      idxs,
      codes,
      lines: ['W', 'C', 'H', 'T', 'P'].filter((l) => lineSet.has(l)),
      lat: idxs.reduce((a, i) => a + stations[i].lat, 0) / idxs.length,
      lng: idxs.reduce((a, i) => a + stations[i].lng, 0) / idxs.length,
      keys: keys.map(normalize).filter(Boolean),
      codeKeys: codes.map((c) => c.toLowerCase()),
    };
  });
  const groupByName = new Map(stationGroups.map((g) => [g.name, g]));

  const tripLine = (trip) => routes[trip[0]].line;
  const lastStop = (trip) => trip[5][trip[5].length - 2];

  const runningCache = new Map();
  function runningTrips(clock) {
    const key = clock.ymd;
    if (runningCache.has(key)) return runningCache.get(key);
    const y = shiftYmd(clock.ymd, -1);
    const todayActive = services.map((s) => serviceActive(s, clock.ymd, clock.weekday));
    const yActive = services.map((s) => serviceActive(s, y.ymd, y.weekday));
    const list = [];
    trips.forEach((trip, ti) => {
      const stops = trip[5];
      if (todayActive[trip[2]]) list.push({ ti, trip, offset: 0 });
      if (yActive[trip[2]] && stops[stops.length - 1] >= 1440) list.push({ ti, trip, offset: -1440 });
    });
    runningCache.set(key, list);
    return list;
  }

  function describeTrip(run) {
    const { trip } = run;
    const route = routes[trip[0]];
    return {
      key: `${run.ti}:${run.offset}`,
      trainNumber: trip[1],
      line: route.line,
      lineName: lines[route.line].name,
      ac: route.ac,
      fast: trip[4] === 1,
      direction: trip[3],
      terminus: shortName(stations[lastStop(trip)].name),
      origin: shortName(stations[trip[5][0]].name),
      route: route.name,
    };
  }

  function stopsOf(run) {
    const s = run.trip[5];
    const out = [];
    for (let i = 0; i < s.length; i += 2) out.push({ idx: s[i], name: shortName(stations[s[i]].name), time: s[i + 1] + run.offset });
    return out;
  }

  function departures(stationName, clock, n = Infinity) {
    const group = groupByName.get(stationName);
    if (!group) return [];
    const set = new Set(group.idxs);
    const nowMin = clock.min;
    const out = [];
    for (const run of runningTrips(clock)) {
      const s = run.trip[5];
      for (let i = 0; i < s.length - 2; i += 2) {
        if (!set.has(s[i])) continue;
        const time = s[i + 1] + run.offset;
        if (time >= nowMin - 1) out.push({ ...describeTrip(run), run, time, minsAway: Math.max(0, Math.ceil(time - nowMin)) });
      }
    }
    out.sort((a, b) => a.time - b.time || a.trainNumber.localeCompare(b.trainNumber) || a.lineName.localeCompare(b.lineName));
    return out.slice(0, n);
  }

  function boardGroups(stationName, clock, perGroup = 4, fastOnly = false) {
    const all = departures(stationName, clock).filter((d) => !fastOnly || d.fast);
    const groups = new Map();
    for (const d of all) {
      const k = `${d.line}${d.direction}`;
      if (!groups.has(k)) groups.set(k, { line: d.line, direction: d.direction, termini: new Map(), trains: [] });
      const g = groups.get(k);
      g.termini.set(d.terminus, (g.termini.get(d.terminus) || 0) + 1);
      if (g.trains.length < perGroup) g.trains.push(d);
    }
    return [...groups.values()]
      .map((g) => {
        const names = [...g.termini.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
        return { ...g, label: `Towards ${names.slice(0, 3).join(', ')}${names.length > 3 ? '...' : ''}` };
      })
      .sort((a, b) => 'WCHTP'.indexOf(a.line) - 'WCHTP'.indexOf(b.line) || b.direction - a.direction);
  }

  function position(run, nowMin) {
    const s = run.trip[5];
    const off = run.offset;
    if (nowMin < s[1] + off || nowMin > s[s.length - 1] + off) return null;
    for (let i = 0; i < s.length; i += 2) {
      const ta = s[i + 1] + off;
      if (Math.abs(nowMin - ta) < 1e-9) return { at: s[i], stopIndex: i / 2 };
      if (i + 2 < s.length) {
        const tb = s[i + 3] + off;
        if (nowMin > ta && nowMin < tb) return { from: s[i], to: s[i + 2], fraction: (nowMin - ta) / (tb - ta), stopIndex: i / 2 };
      }
    }
    return { at: s[s.length - 2], stopIndex: s.length / 2 - 1 };
  }

  function wherePhrase(pos) {
    if (!pos) return '';
    if (pos.at !== undefined) return `now at ${shortName(stations[pos.at].name)}`;
    return `now between ${shortName(stations[pos.from].name)} and ${shortName(stations[pos.to].name)}`;
  }

  function approaching(stationName, clock, windowMin = 15) {
    const group = groupByName.get(stationName);
    if (!group) return [];
    const set = new Set(group.idxs);
    const nowMin = clock.min;
    const out = [];
    for (const run of runningTrips(clock)) {
      const pos = position(run, nowMin);
      if (!pos) continue;
      const s = run.trip[5];
      const nextI = pos.at !== undefined ? pos.stopIndex + 1 : pos.stopIndex + 1;
      for (let i = nextI * 2; i < s.length; i += 2) {
        const t = s[i + 1] + run.offset;
        const isNext = i === nextI * 2;
        if (!isNext && t > nowMin + windowMin) break;
        if (set.has(s[i])) {
          out.push({ ...describeTrip(run), run, pos, time: t, reachesIn: Math.max(0, Math.ceil(t - nowMin)), where: wherePhrase(pos), terminates: i === s.length - 2 });
          break;
        }
      }
    }
    return out.sort((a, b) => a.time - b.time);
  }

  // Pattern for a line around a station: prefer ones containing the south terminus, then longest.
  function patternFor(line, stationName) {
    const L = lines[line];
    const group = stationName ? groupByName.get(stationName) : null;
    const cands = L.patterns.filter((p) => !group || p.some((i) => group.idxs.includes(i)));
    const pool = cands.length ? cands : L.patterns;
    const hasSouth = (p) => p.some((i) => shortName(stations[i].name) === L.south || stations[i].code === L.south || stations[i].name === L.south);
    return [...pool].sort((a, b) => hasSouth(b) - hasSouth(a) || b.length - a.length)[0];
  }

  const orientCache = new Map();
  // +1 if direction-1 trips move towards higher pattern indices, -1 if towards lower.
  function patternOrientation(line, pattern) {
    const key = pattern.join(',');
    if (orientCache.has(key)) return orientCache.get(key);
    const pos = new Map(pattern.map((s, i) => [s, i]));
    let score = 0;
    for (const trip of trips) {
      if (tripLine(trip) !== line) continue;
      const seq = [];
      for (let i = 0; i < trip[5].length; i += 2) if (pos.has(trip[5][i])) seq.push(pos.get(trip[5][i]));
      if (seq.length < 2) continue;
      const sign = Math.sign(seq[seq.length - 1] - seq[0]);
      score += trip[3] === 1 ? sign : -sign;
      if (Math.abs(score) > 20) break;
    }
    const o = score >= 0 ? 1 : -1;
    orientCache.set(key, o);
    return o;
  }

  function nextStation(stationName, line, direction, clock) {
    const pattern = patternFor(line, stationName);
    const group = groupByName.get(stationName);
    if (!pattern || !group) return null;
    const here = pattern.findIndex((i) => group.idxs.includes(i));
    if (here < 0) return null;
    const step = patternOrientation(line, pattern) * (direction === 1 ? 1 : -1);
    const ni = pattern[here + step];
    if (ni === undefined) return null;
    const name = stations[ni].name;
    const trains = [];
    if (clock) {
      for (const run of runningTrips(clock)) {
        if (tripLine(run.trip) !== line || run.trip[3] !== direction) continue;
        const s = run.trip[5];
        for (let i = 0; i < s.length; i += 2) {
          if (s[i] !== ni) continue;
          const t = s[i + 1] + run.offset;
          if (t >= clock.min - 1 && t <= clock.min + 5) {
            trains.push({ ...describeTrip(run), run, time: t, atNow: t <= clock.min, inMin: Math.max(0, Math.ceil(t - clock.min)), terminates: i === s.length - 2 });
          }
        }
      }
      trains.sort((a, b) => a.time - b.time);
    }
    return { idx: ni, name, short: shortName(name), trains: trains.slice(0, 3) };
  }

  function nearestStations(lat, lng, k = 3) {
    return stationGroups
      .map((g) => {
        const meters = Math.min(...g.idxs.map((i) => haversineM(lat, lng, stations[i].lat, stations[i].lng)));
        return { group: g, name: g.name, meters, walkMin: Math.max(1, Math.round(meters / 80)) };
      })
      .sort((a, b) => a.meters - b.meters)
      .slice(0, k);
  }

  // Trains on the line diagram: x is a float pattern index.
  function radarTrains(line, pattern, clock, direction) {
    const pos = new Map(pattern.map((s, i) => [s, i]));
    const out = [];
    for (const run of runningTrips(clock)) {
      if (tripLine(run.trip) !== line) continue;
      if (direction !== undefined && run.trip[3] !== direction) continue;
      const p = position(run, clock.min);
      if (!p) continue;
      let x;
      if (p.at !== undefined) {
        if (!pos.has(p.at)) continue;
        x = pos.get(p.at);
      } else {
        if (!pos.has(p.from) || !pos.has(p.to)) continue;
        x = pos.get(p.from) + (pos.get(p.to) - pos.get(p.from)) * p.fraction;
      }
      out.push({ ...describeTrip(run), run, pos: p, x, where: wherePhrase(p) });
    }
    return out;
  }

  function onTrainGuess(fixes, clock) {
    if (!fixes || fixes.length < 2) return { status: 'need-fixes' };
    const first = fixes[0];
    const last = fixes[fixes.length - 1];
    const kx = Math.cos((last.lat * Math.PI) / 180);
    const segs = [];
    const seen = new Set();
    for (const line of Object.keys(lines)) {
      for (const pattern of lines[line].patterns) {
        for (let i = 0; i < pattern.length - 1; i++) {
          const a = stations[pattern[i]];
          const b = stations[pattern[i + 1]];
          const key = `${line}:${pattern[i]}:${pattern[i + 1]}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const ax = a.lng * kx, ay = a.lat, bx = b.lng * kx, by = b.lat;
          const px = last.lng * kx, py = last.lat;
          const dx = bx - ax, dy = by - ay;
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
          const meters = haversineM(last.lat, last.lng, a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t);
          segs.push({ line, a: pattern[i], b: pattern[i + 1], t, meters });
        }
      }
    }
    segs.sort((x, y) => x.meters - y.meters);
    const best = segs[0];
    if (!best || best.meters > 1500) return { status: 'off-track', meters: best ? best.meters : null };
    const close = segs.filter((s) => s.meters < best.meters + 150).slice(0, 6);

    const candidates = [];
    for (const seg of close) {
      const A = stations[seg.a], B = stations[seg.b];
      const dB0 = haversineM(first.lat, first.lng, B.lat, B.lng);
      const dB1 = haversineM(last.lat, last.lng, B.lat, B.lng);
      const dA0 = haversineM(first.lat, first.lng, A.lat, A.lng);
      const dA1 = haversineM(last.lat, last.lng, A.lat, A.lng);
      const moved = haversineM(first.lat, first.lng, last.lat, last.lng);
      let towards = null;
      if (moved > 25) towards = dB1 - dB0 < dA1 - dA0 ? seg.b : seg.a;
      for (const run of runningTrips(clock)) {
        if (tripLine(run.trip) !== seg.line) continue;
        const s = run.trip[5];
        let bestErr = Infinity, bestInfo = null;
        for (let dt = -2; dt <= 2; dt += 0.5) {
          const p = position(run, clock.min + dt);
          if (!p) continue;
          const segStop = (idx) => {
            for (let i = 0; i < s.length; i += 2) if (s[i] === idx) return i / 2;
            return -1;
          };
          let frac = null, dirTo = null;
          if (p.at !== undefined && (p.at === seg.a || p.at === seg.b)) {
            frac = p.at === seg.a ? 0 : 1;
          } else if (p.from !== undefined) {
            if (p.from === seg.a && p.to === seg.b) { frac = p.fraction; dirTo = seg.b; }
            else if (p.from === seg.b && p.to === seg.a) { frac = 1 - p.fraction; dirTo = seg.a; }
            else if (segStop(seg.a) < 0 || segStop(seg.b) < 0) {
              // fast train skipping one end of the segment: accept if its leg spans the segment
              const fs = stations[p.from], ts = stations[p.to];
              const legLen = haversineM(fs.lat, fs.lng, ts.lat, ts.lng);
              const dFrom = haversineM(fs.lat, fs.lng, last.lat, last.lng);
              const dTo = haversineM(ts.lat, ts.lng, last.lat, last.lng);
              if (dFrom + dTo < legLen * 1.15 + 300) {
                const err = Math.abs(dFrom / legLen - p.fraction);
                if (err < bestErr) { bestErr = err + Math.abs(dt) * 0.05; bestInfo = { p, dirTo: p.to }; }
              }
              continue;
            }
          }
          if (frac === null) continue;
          if (towards !== null && dirTo !== null && dirTo !== towards) continue;
          const err = Math.abs(frac - seg.t) + Math.abs(dt) * 0.05;
          if (err < bestErr) { bestErr = err; bestInfo = { p, dirTo }; }
        }
        if (!bestInfo) continue;
        if (towards !== null && bestInfo.dirTo !== null && bestInfo.dirTo !== towards && !(bestInfo.p.to && haversineM(stations[bestInfo.p.to].lat, stations[bestInfo.p.to].lng, last.lat, last.lng) < haversineM(stations[bestInfo.p.to].lat, stations[bestInfo.p.to].lng, first.lat, first.lng))) continue;
        const now = position(run, clock.min) || bestInfo.p;
        let nextIdx = null, nextTime = null;
        const startI = (now.stopIndex + 1) * 2;
        if (startI < s.length) { nextIdx = s[startI]; nextTime = s[startI + 1] + run.offset; }
        candidates.push({ ...describeTrip(run), run, score: bestErr + seg.meters / 5000, departed: s[1] + run.offset, nextStop: nextIdx !== null ? shortName(stations[nextIdx].name) : null, nextIn: nextTime !== null ? Math.max(0, Math.round(nextTime - clock.min)) : null });
      }
    }
    const uniq = new Map();
    candidates.sort((a, b) => a.score - b.score).forEach((c) => { if (!uniq.has(c.key)) uniq.set(c.key, c); });
    const list = [...uniq.values()];
    const segInfo = { line: best.line, from: shortName(stations[best.a].name), to: shortName(stations[best.b].name) };
    if (!list.length) return { status: 'no-match', segment: segInfo };
    return { status: 'ok', best: list[0], others: list.slice(1, 3), segment: segInfo };
  }

  function search(query, limit = 8) {
    const q = normalize(query);
    if (!q) return [];
    const raw = String(query).trim().toLowerCase();
    const scored = [];
    for (const g of stationGroups) {
      let score = 0;
      if (g.codeKeys.includes(raw)) score = 120;
      for (const k of g.keys) {
        if (k === q) score = Math.max(score, 100);
        else if (k.startsWith(q)) score = Math.max(score, 85 - (k.length - q.length) * 0.5);
        else if (k.includes(q)) score = Math.max(score, 60);
        else if (q.length >= 4 && editDistance(q, k.slice(0, q.length)) <= (q.length > 6 ? 2 : 1)) score = Math.max(score, 45);
        else if (q.length >= 3 && isSubsequence(q, k) && k[0] === q[0]) score = Math.max(score, 30);
      }
      if (score > 0) scored.push({ group: g, score });
    }
    return scored.sort((a, b) => b.score - a.score || a.group.name.localeCompare(b.group.name)).slice(0, limit).map((s) => s.group);
  }

  function tripStops(run) {
    return stopsOf(run);
  }

  return {
    stationGroups,
    group: (name) => groupByName.get(name),
    runningTrips,
    describeTrip,
    departures,
    boardGroups,
    position,
    wherePhrase,
    approaching,
    patternFor,
    patternOrientation,
    nextStation,
    nearestStations,
    radarTrains,
    onTrainGuess,
    search,
    tripStops,
  };
}
