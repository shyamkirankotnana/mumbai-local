const SOURCES = [
  '../assets/mumbai-locals.json',
  'https://cdn.jsdelivr.net/gh/shyamkirankotnana/shyamkotnana.com@main/tools/assets/mumbai-locals.json',
];

let cached = null;

function isValid(d) {
  return d && d.meta && d.lines && Array.isArray(d.stations) && Array.isArray(d.trips) && Array.isArray(d.services) && Array.isArray(d.routes);
}

export async function loadData() {
  if (cached) return cached;
  let lastErr;
  for (const url of SOURCES) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!isValid(json)) throw new Error('Unexpected timetable format');
      cached = json;
      return cached;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Timetable unavailable');
}
