import './style.css';
import { loadData } from './data.js';
import { createEngine, istClock, clockFromIso, shortName } from './engine.js';
import { runSelfTest } from './selftest.js';
import { createBoard } from './board.js';
import { createRadar, renderTripCard } from './radar.js';
import { createTimeMachine } from './timemachine.js';
import { createOnTrain } from './ontrain.js';
import { createGame } from './game.js';
import { initMotion, slideInBoard, popRows, refreshScroll } from './motion.js';
import { $, esc, lineStyle, reducedMotion, initButtonSquash, initModals, openModal, scrollToEl, toast, fitText } from './ui.js';

const params = new URLSearchParams(location.search);
const frozen = clockFromIso(params.get('at'));
const getBaseClock = () => (frozen ? { ...frozen } : istClock());

const lenis = initMotion();
initModals(() => lenis);
initButtonSquash();

const status = $('#hero-status');
const findBtn = $('#find-btn');
const searchInput = $('#search');
const results = $('#search-results');

const DISH_SVG = `<svg class="msg-art" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#FFC93C" stroke="#170B26" stroke-width="3"/><path d="M18 44 Q16 26 34 20 L44 40 Z" fill="#FFF3DC" stroke="#170B26" stroke-width="3" stroke-linejoin="round"/><path d="M31 32 L42 22" stroke="#170B26" stroke-width="3" stroke-linecap="round"/><circle cx="44" cy="20" r="3" fill="#FF3D81" stroke="#170B26" stroke-width="2"/><path d="M24 44 L22 52 H40 L36 44" fill="#5B2A86" stroke="#170B26" stroke-width="3" stroke-linejoin="round"/><text x="50" y="16" font-family="Bungee, sans-serif" font-size="12" fill="#170B26">?</text></svg>`;

function showLoader() {
  status.innerHTML = `<div class="loader-card"><div class="loader-track"><svg viewBox="0 0 240 90"><use href="#sym-train" /></svg></div><span>Train arriving... loading the timetable</span></div>`;
}

function showMessage(title, text, kind = '') {
  status.innerHTML = `<div class="msg-card ${kind}">${DISH_SVG}<div><strong>${esc(title)}</strong>${esc(text)}</div></div>`;
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const urls = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin) || /fonts\.(googleapis|gstatic)\.com|mumbai-locals\.json/.test(u));
        reg.active?.postMessage({ type: 'cache', urls: [location.href.split('#')[0], ...urls] });
      })
      .catch(() => {});
  });
}

function loadHero() {
  if (reducedMotion && window.innerWidth < 720) return;
  const start = () =>
    import('./hero3d.js')
      .then((m) => m.initHero3D($('#hero-3d'), { reducedMotion }))
      .catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
  else setTimeout(start, 400);
}

registerServiceWorker();
loadHero();
showLoader();

let app = null;
const ready = loadData()
  .then((data) => {
    app = buildApp(data);
    status.innerHTML = '';
    return app;
  })
  .catch(() => {
    status.innerHTML = `<div class="msg-card error">${DISH_SVG}<div><strong>The timetable missed its train.</strong>Couldn't load the schedule. Check your connection and <button class="link-btn" type="button" id="retry-btn">try again</button>.</div></div>`;
    $('#retry-btn').addEventListener('click', () => location.reload());
    return null;
  });

function fmtYmd(s) {
  const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function buildApp(data) {
  const engine = createEngine(data);
  window.__localRadar = { engine, data };

  const view = { station: null, line: 'ALL', fastOnly: false, radarLine: null, direction: 1 };

  const game = createGame({ data, onOpenStation: (name) => openStation(name) });
  const machine = createTimeMachine({ getBaseClock, onChange: onMachineChange });
  const clock = () => machine.clock();

  const showTrip = (run) => {
    $('#train-modal-body').innerHTML = renderTripCard({ engine, data, run, station: view.station, clock: clock() });
    openModal($('#train-modal'), lenis);
  };
  const board = createBoard({ engine, data, game, onTrip: showTrip });
  const radar = createRadar({ engine, data, onTrip: showTrip });
  const ontrain = createOnTrain({ engine, data, getClock: clock });

  const m = data.meta;
  const src = /^https:\/\//.test(m.source_url || '') ? m.source_url : null;
  $('#trust-meta').innerHTML = `Feed ${esc(m.feed_version)} · valid ${esc(fmtYmd(m.valid_from))} to ${esc(fmtYmd(m.valid_to))}. ${esc(m.licence)} ${src ? `<a href="${esc(src)}" target="_blank" rel="noopener">Timetable source</a>` : ''}`;

  if (params.get('selftest') === '1') {
    const res = runSelfTest(engine, data);
    const el = $('#selftest-sticker');
    el.hidden = false;
    el.classList.toggle('fail', !res.passed);
    el.innerHTML = `${esc(res.summary)}${res.passed ? '' : `<small>${res.results.filter((r) => !r.ok).map((r) => esc(`${r.name}: ${r.detail}`)).join('<br />')}</small>`}`;
  }

  function dirLabel(line, direction) {
    const L = data.lines[line];
    if (direction === 1) return `Towards ${L.south}`;
    const g = engine.boardGroups(view.station, clock()).find((x) => x.line === line && x.direction === 0);
    return g ? g.label : `Away from ${L.south}`;
  }

  function renderRadarControls() {
    const group = engine.group(view.station);
    const lineSeg = $('#radar-line-seg');
    lineSeg.hidden = group.lines.length < 2;
    lineSeg.innerHTML = group.lines
      .map((c) => `<button class="seg-btn" role="tab" type="button" data-radar-line="${c}" aria-selected="${c === view.radarLine}" style="${lineStyle(data.lines[c])}"><span class="dot"></span>${esc(data.lines[c].name)}</button>`)
      .join('');
    $('#radar-dir').innerHTML = [1, 0]
      .map((d) => `<button class="seg-btn" role="tab" type="button" data-dir="${d}" aria-selected="${d === view.direction}">${d === 1 ? '&larr;' : '&rarr;'} ${esc(dirLabel(view.radarLine, d))}</button>`)
      .join('');
  }

  function setupRadar(duration = 0) {
    renderRadarControls();
    radar.setup({ station: view.station, line: view.radarLine, direction: view.direction });
    radar.update(clock(), duration);
  }

  function openStation(name, gps = null) {
    const group = engine.group(name);
    if (!group) return;
    view.station = name;
    view.line = 'ALL';
    view.radarLine = group.lines[0];
    view.direction = 1;

    $('#station-view').hidden = false;
    $('#station-name').textContent = shortName(name);
    fitText($('#station-name'));
    $('#station-lines').innerHTML = group.lines.map((c) => `<span class="line-badge" style="${lineStyle(data.lines[c])}">${esc(data.lines[c].name)}</span>`).join('');
    const dist = $('#station-dist');
    if (gps) {
      const far = gps.meters > 3000;
      const d = gps.meters < 1000 ? `${Math.round(gps.meters / 10) * 10} m` : `${(gps.meters / 1000).toFixed(1)} km`;
      dist.textContent = far ? `Nearest station, ${d} away. That's a long walk, maybe grab an auto.` : `You're about ${d} away · ${gps.walkMin} min walk`;
    } else dist.textContent = '';
    if (!gps) $('#near-alts').hidden = true;

    const fav = $('#fav-btn');
    fav.setAttribute('aria-pressed', String(game.isFav(name)));

    const seg = $('#line-seg');
    seg.hidden = group.lines.length < 2;
    seg.innerHTML = ['ALL', ...group.lines]
      .map((c) => {
        const L = data.lines[c];
        return `<button class="seg-btn" role="tab" type="button" data-line="${c}" aria-selected="${c === view.line}" ${L ? `style="${lineStyle(L)}"` : ''}>${L ? `<span class="dot"></span>${esc(L.name)}` : 'All lines'}</button>`;
      })
      .join('');
    $('#fast-toggle').checked = view.fastOnly;

    board.render(view, clock(), true);
    setupRadar(0);
    group.lines.forEach((c, i) => game.visitLine(c, 600 + i * 1700));
    refreshScroll();
    scrollToEl($('#station-view'), lenis);
    slideInBoard();
    searchInput.value = '';
    hideResults();
  }

  function onMachineChange(source) {
    if (!view.station) return;
    const c = clock();
    if (board.render(view, c) && source === 'jump') popRows();
    radar.update(c, source === 'jump' ? 0.6 : source === 'play' ? 0.12 : 0.15);
  }

  $('#line-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-line]');
    if (!b) return;
    view.line = b.dataset.line;
    $('#line-seg').querySelectorAll('[data-line]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    board.render(view, clock(), true);
    popRows();
    if (view.line !== 'ALL' && view.line !== view.radarLine) {
      view.radarLine = view.line;
      setupRadar(0);
    }
  });
  $('#fast-toggle').addEventListener('change', (e) => {
    view.fastOnly = e.target.checked;
    board.render(view, clock(), true);
    popRows();
    toast(view.fastOnly ? 'Express mode: fast trains only.' : 'Showing every train.');
  });
  $('#radar-line-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-radar-line]');
    if (!b) return;
    view.radarLine = b.dataset.radarLine;
    setupRadar(0);
  });
  $('#radar-dir').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dir]');
    if (!b) return;
    view.direction = Number(b.dataset.dir);
    setupRadar(0);
  });
  $('#fav-btn').addEventListener('click', (e) => {
    if (!view.station) return;
    const on = game.toggleFav(view.station);
    e.currentTarget.setAttribute('aria-pressed', String(on));
    toast(on ? `${shortName(view.station)} pinned to your card.` : 'Removed from favourites.');
  });
  $('#change-btn').addEventListener('click', () => {
    scrollToEl($('#hero'), lenis);
    setTimeout(() => searchInput.focus({ preventScroll: true }), 700);
  });
  $('#near-alts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-station]');
    if (b) openStation(b.dataset.station, { meters: Number(b.dataset.m), walkMin: Number(b.dataset.w) });
  });
  $('#card-btn').addEventListener('click', () => {
    game.renderCard();
    openModal($('#card-modal'), lenis);
  });
  $('#ontrain-btn').addEventListener('click', () => {
    openModal($('#ontrain-modal'), lenis);
    ontrain.start();
  });

  let fitTimer = 0;
  const refit = () => view.station && fitText($('#station-name'));
  window.addEventListener('resize', () => {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(refit, 150);
  });
  document.fonts?.ready.then(refit);

  setInterval(() => {
    machine.paint();
    if (!view.station || machine.active) return;
    const c = clock();
    board.render(view, c);
    radar.update(c, frozen ? 0 : 1);
  }, 1000);

  return { engine, data, openStation };
}

/* ---------- Search ---------- */
let activeIdx = -1;
let currentResults = [];

function hideResults() {
  results.hidden = true;
  activeIdx = -1;
  searchInput.setAttribute('aria-expanded', 'false');
}

function renderResults() {
  if (!app) {
    results.hidden = false;
    results.innerHTML = '<li class="search-empty">Timetable still arriving... one sec.</li>';
    return;
  }
  const q = searchInput.value;
  if (!q.trim()) return hideResults();
  currentResults = app.engine.search(q);
  results.hidden = false;
  searchInput.setAttribute('aria-expanded', 'true');
  if (!currentResults.length) {
    results.innerHTML = `<li class="search-empty">No station called "${esc(q)}". Try a shorter spelling.</li>`;
    return;
  }
  results.innerHTML = currentResults
    .map(
      (g, i) => `<li role="option" aria-selected="${i === activeIdx}"><button type="button" tabindex="-1" data-station="${esc(g.name)}">
        <span>${esc(g.short)}${g.short !== g.name ? ` <span class="codes">${esc(g.name)}</span>` : ''}</span>
        <span class="codes">${g.lines.map((c) => `<span class="line-dot" style="--c:${app.data.lines[c].color};display:inline-block;width:12px;height:12px;border-width:2px"></span>`).join(' ')} ${esc(g.codes.join(' / '))}</span>
      </button></li>`
    )
    .join('');
}

searchInput.addEventListener('input', () => {
  activeIdx = -1;
  renderResults();
});
searchInput.addEventListener('keydown', (e) => {
  if (results.hidden || !currentResults.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    activeIdx = (activeIdx + (e.key === 'ArrowDown' ? 1 : -1) + currentResults.length) % currentResults.length;
    renderResults();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const g = currentResults[Math.max(0, activeIdx)];
    if (g) app.openStation(g.name);
  } else if (e.key === 'Escape') hideResults();
});
results.addEventListener('click', (e) => {
  const b = e.target.closest('[data-station]');
  if (b && app) app.openStation(b.dataset.station);
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search')) hideResults();
});
$('#fav-chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-station]');
  if (b) ready.then((a) => a && a.openStation(b.dataset.station));
});

/* ---------- GPS ---------- */
findBtn.addEventListener('click', () => {
  if (!('geolocation' in navigator)) {
    showMessage('No GPS on this browser. ', 'Type your station in the box above instead.');
    searchInput.focus();
    return;
  }
  findBtn.setAttribute('aria-busy', 'true');
  findBtn.lastChild.textContent = ' LOCATING...';
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const a = await ready;
      findBtn.removeAttribute('aria-busy');
      findBtn.lastChild.textContent = ' FIND MY STATION';
      if (!a) return;
      const near = a.engine.nearestStations(pos.coords.latitude, pos.coords.longitude, 3);
      const [first, ...rest] = near;
      a.openStation(first.name, { meters: first.meters, walkMin: first.walkMin });
      const alts = $('#near-alts');
      alts.hidden = false;
      alts.innerHTML = `<span>Not here? Try</span>${rest
        .map((n) => `<button class="chip-btn small" type="button" data-station="${esc(n.name)}" data-m="${n.meters}" data-w="${n.walkMin}">${esc(shortName(n.name))} · ${n.meters < 1000 ? `${Math.round(n.meters)} m` : `${(n.meters / 1000).toFixed(1)} km`}</button>`)
        .join('')}`;
      status.innerHTML = '';
    },
    (err) => {
      findBtn.removeAttribute('aria-busy');
      findBtn.lastChild.textContent = ' FIND MY STATION';
      if (err.code === 1) showMessage('Location is switched off for this page. ', 'No problem: type your station above and you are good to go.');
      else showMessage('GPS is hiding under the platform roof. ', 'Type your station above, or try again in a moment.');
      searchInput.focus({ preventScroll: true });
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
  );
});
