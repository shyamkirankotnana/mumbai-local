import { clockFromIso, fmtTime } from './engine.js';

const CASES = [
  {
    at: '2026-12-01T09:00',
    station: 'Andheri',
    expect: [
      '09:00 90236 Western slow Churchgate',
      '09:01 92059 Western fast Borivali',
      '09:02 90199 Western slow Goregaon',
      '09:02 98724 Harbour slow CSMT',
      '09:02 98724 Western fast Mumbai Central',
      '09:03 90238 Western fast Churchgate',
    ],
    fmt: (d) => `${fmtTime(d.time)} ${d.trainNumber} ${d.lineName} ${d.fast ? 'fast' : 'slow'} ${d.terminus}`,
  },
  {
    at: '2026-12-25T23:55',
    station: 'Dadar',
    line: 'C',
    expect: ['23:56 97437 Thane', '00:00 96653 Titwala', '00:01 96520 CSMT', '00:04 97439 Thane'],
    fmt: (d) => `${fmtTime(d.time)} ${d.trainNumber} ${d.terminus}`,
  },
  {
    at: '2026-12-06T00:30',
    station: 'Churchgate',
    expect: ['00:31 91047 Bandra', '00:38 91049 Borivali', '00:43 91051 Bhayandar'],
    fmt: (d) => `${fmtTime(d.time)} ${d.trainNumber} ${d.terminus}`,
  },
];

export function runSelfTest(engine, data) {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok, detail });

  check('stations.length === 123', data.stations.length === 123, data.stations.length);
  check('trips.length === 3255', data.trips.length === 3255, data.trips.length);

  for (const c of CASES) {
    const clock = clockFromIso(c.at);
    const got = engine
      .departures(c.station, clock)
      .filter((d) => d.time >= clock.min && (!c.line || d.line === c.line))
      .slice(0, c.expect.length)
      .map(c.fmt);
    const ok = got.length === c.expect.length && got.every((g, i) => g === c.expect[i]);
    check(`${c.station} @ ${c.at}`, ok, ok ? '' : `got [${got.join(' | ')}]`);
  }

  const passed = results.filter((r) => r.ok).length;
  const summary = passed === results.length ? `SELFTEST PASS ${passed}/${results.length}` : `SELFTEST FAIL ${passed}/${results.length}`;
  console.log(summary);
  results.filter((r) => !r.ok).forEach((r) => console.warn('FAIL', r.name, r.detail));
  return { summary, results, passed: passed === results.length };
}
