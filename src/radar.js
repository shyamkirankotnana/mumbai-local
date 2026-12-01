import { gsap } from 'gsap';
import { fmtTime, shortName } from './engine.js';
import { esc, lineStyle, reducedMotion, $ } from './ui.js';

const LANES = [104, 62, 20];

export function createRadar({ engine, data, onTrip }) {
  const scroller = $('#radar-scroll');
  const track = $('#radar-track');
  const nextEl = $('#next-sticker');
  const countEl = $('#radar-count');
  let cfg = null;
  const chips = new Map();
  let trainsByKey = new Map();

  function spacing() {
    return window.innerWidth >= 720 ? 84 : 64;
  }

  function setup({ station, line, direction }) {
    const pattern = engine.patternFor(line, station);
    const orient = engine.patternOrientation(line, pattern);
    const n = pattern.length;
    const sp = spacing();
    const pad = 56;
    const group = engine.group(station);
    const youIdx = pattern.findIndex((i) => group.idxs.includes(i));
    const next = engine.nextStation(station, line, direction);
    const disp = (x) => (orient === 1 ? n - 1 - x : x);
    const px = (x) => pad + disp(x) * sp;

    chips.forEach((c) => c.remove());
    chips.clear();
    const L = data.lines[line];
    track.setAttribute('style', `${lineStyle(L)};width:${pad * 2 + (n - 1) * sp + 60}px`);
    let html = `<div class="radar-rail" style="left:${pad - 8}px;width:${(n - 1) * sp + 16}px"></div>`;
    pattern.forEach((si, i) => {
      const cls = i === youIdx ? ' you' : next && si === next.idx ? ' next' : '';
      html += `<div class="radar-stn${cls}" style="left:${px(i)}px"><span class="dot"></span><span class="lbl">${esc(shortName(data.stations[si].name))}</span></div>`;
    });
    if (youIdx >= 0) html += `<span class="you-flag" style="left:${px(youIdx)}px">YOU</span>`;
    track.innerHTML = html;

    // Travel direction in screen space: direction-1 trains head left (city terminus on the left).
    cfg = { station, line, direction, pattern, px, headsLeft: direction === 1, youX: youIdx >= 0 ? px(youIdx) : null };

    if (cfg.youX !== null) {
      requestAnimationFrame(() => {
        scroller.scrollLeft = Math.max(0, cfg.youX - scroller.clientWidth / 2);
      });
    }
  }

  function update(clock, duration = 1) {
    const instant = duration === 0;
    if (!cfg) return;
    const trains = engine.radarTrains(cfg.line, cfg.pattern, clock, cfg.direction);
    trainsByKey = new Map(trains.map((t) => [t.key, t]));
    const placed = trains.map((t) => ({ t, x: cfg.px(t.x) })).sort((a, b) => a.x - b.x);
    let lastX = [-1e9, -1e9, -1e9];
    const approachingKeys = new Set(engine.approaching(cfg.station, clock).filter((a) => a.line === cfg.line && a.direction === cfg.direction).slice(0, 2).map((a) => a.key));

    const live = new Set();
    for (const { t, x } of placed) {
      let lane = lastX.findIndex((lx) => x - lx > 80);
      if (lane < 0) lane = 0;
      lastX[lane] = x;
      live.add(t.key);
      let chip = chips.get(t.key);
      const fresh = !chip;
      if (fresh) {
        chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `train-chip${cfg.headsLeft ? ' flip' : ''}${t.fast ? ' fast' : ''}`;
        chip.dataset.key = t.key;
        chip.innerHTML = `<span class="num">${esc(t.trainNumber)}</span><svg aria-hidden="true"><use href="#sym-train" /></svg>`;
        chip.setAttribute('aria-label', `Train ${t.trainNumber} to ${t.terminus}, ${t.where}`);
        track.appendChild(chip);
        chips.set(t.key, chip);
      }
      chip.classList.toggle('mine', approachingKeys.has(t.key));
      const y = LANES[lane];
      if (fresh || instant || reducedMotion) {
        gsap.set(chip, { x, y });
        if (fresh && !instant && !reducedMotion) gsap.from(chip, { scale: 0, duration: 0.4, ease: 'back.out(2)' });
      } else {
        gsap.to(chip, { x, y, duration, ease: duration < 1 ? 'power1.out' : 'none', overwrite: 'auto' });
      }
    }
    chips.forEach((chip, key) => {
      if (live.has(key)) return;
      chips.delete(key);
      if (reducedMotion || instant) chip.remove();
      else gsap.to(chip, { scale: 0, opacity: 0, duration: 0.3, onComplete: () => chip.remove() });
    });

    const L = data.lines[cfg.line];
    countEl.textContent = `${trains.length} ${L.name} train${trains.length === 1 ? '' : 's'} running this way at ${fmtTime(clock.min)}. Green tags reach you next.`;
    renderNext(clock);
  }

  function renderNext(clock) {
    const next = engine.nextStation(cfg.station, cfg.line, cfg.direction, clock);
    if (!next) {
      nextEl.innerHTML = `<h4>END OF THE LINE</h4><p>Trains this way terminate here.</p>`;
      return;
    }
    const at = next.trains.filter((t) => t.atNow);
    const coming = next.trains.filter((t) => !t.atNow);
    const item = (t) => `<li><strong>${esc(t.trainNumber)}</strong> ${esc(t.terminus)} ${t.fast ? 'fast' : 'slow'}${t.atNow ? '' : ` in ${t.inMin} min`}</li>`;
    nextEl.innerHTML = `
      <h4>${at.length ? `AT ${esc(next.short.toUpperCase())} NOW` : `NEXT STOP: ${esc(next.short.toUpperCase())}`}</h4>
      ${at.length ? `<ul>${at.map(item).join('')}</ul>` : ''}
      ${coming.length ? `${at.length ? '<p>Then:</p>' : '<p>Arriving there:</p>'}<ul>${coming.map(item).join('')}</ul>` : ''}
      ${!next.trains.length ? `<p>Nothing due at ${esc(next.short)} in the next 5 minutes.</p>` : ''}`;
  }

  track.addEventListener('click', (e) => {
    const chip = e.target.closest('.train-chip');
    if (chip && trainsByKey.get(chip.dataset.key)) onTrip(trainsByKey.get(chip.dataset.key).run);
  });

  return { setup, update, get config() { return cfg; } };
}

export function renderTripCard({ engine, data, run, station, clock }) {
  const info = engine.describeTrip(run);
  const stops = engine.tripStops(run);
  const pos = engine.position(run, clock.min);
  const L = data.lines[info.line];
  const group = station ? engine.group(station) : null;
  const yours = group ? stops.find((s) => group.idxs.includes(s.idx)) : null;
  const yoursIsLast = yours && yours === stops[stops.length - 1];

  let where;
  if (pos) where = `${info.trainNumber} is ${engine.wherePhrase(pos)}.`;
  else if (clock.min < stops[0].time) where = `Not running yet. Starts from ${stops[0].name} at ${fmtTime(stops[0].time)}.`;
  else where = `Finished its run at ${stops[stops.length - 1].name} at ${fmtTime(stops[stops.length - 1].time)}.`;

  let yourLine = '';
  if (station && group) {
    const nm = shortName(station);
    if (!yours) yourLine = `Does not stop at ${nm}.`;
    else if (yours.time >= clock.min - 0.5) yourLine = `${yoursIsLast ? 'Ends' : 'Reaches'} at ${nm} at ${fmtTime(yours.time)}${yours.time > clock.min ? ` (in ${Math.ceil(yours.time - clock.min)} min)` : ' (now)'}.`;
    else yourLine = `Already left ${nm} at ${fmtTime(yours.time)}.`;
  }

  const hereStop = pos ? (pos.at !== undefined ? pos.stopIndex : null) : null;
  const items = stops
    .map((s, i) => {
      const cls = [];
      if (s.time < clock.min && i !== hereStop) cls.push('past');
      if (i === hereStop || (pos && pos.at === undefined && i === pos.stopIndex)) cls.push('here');
      if (yours === s) cls.push('you');
      return `<li class="${cls.join(' ')}"><span>${esc(s.name)}</span><span class="t">${fmtTime(s.time)}</span></li>`;
    })
    .join('');

  return `
    <p class="eyebrow">Train ${esc(info.trainNumber)}</p>
    <h2 class="trip-title" id="train-modal-title">${fmtTime(stops[0].time)} ${esc(info.terminus)} ${info.fast ? 'fast' : 'slow'}</h2>
    <div class="trip-head">
      <span class="line-badge" style="${lineStyle(L)}">${esc(L.name)}</span>
      <span class="tag ${info.fast ? 'fast' : 'slow'}">${info.fast ? 'FAST' : 'SLOW'}</span>
      ${info.ac ? '<span class="tag ac">AC</span>' : ''}
      <span class="tag ends">${esc(info.origin)} to ${esc(info.terminus)}</span>
    </div>
    <div class="trip-callout">${esc(where)}${yourLine ? `<br />${esc(yourLine)}` : ''}</div>
    <ul class="stops" style="${lineStyle(L)}">${items}</ul>
    <p class="small-print" style="margin-top:12px">From the timetable, not live tracking.</p>`;
}
