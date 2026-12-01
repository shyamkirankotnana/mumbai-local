import { esc, lineStyle, tickNumber, stamp, confetti, $ } from './ui.js';

const KEY = 'localRadar.v1';

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      favs: Array.isArray(s.favs) ? s.favs.filter((f) => typeof f === 'string') : [],
      caught: Number.isFinite(s.caught) ? s.caught : 0,
      lines: s.lines && typeof s.lines === 'object' ? s.lines : {},
    };
  } catch {
    return { favs: [], caught: 0, lines: {} };
  }
}

export function createGame({ data, onOpenStation }) {
  let state = read();
  const caughtToday = new Set();
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: game still works for this visit */
    }
  };

  const badge = $('#caught-badge');
  badge.textContent = state.caught;

  function isFav(name) {
    return state.favs.includes(name);
  }

  function toggleFav(name) {
    state.favs = isFav(name) ? state.favs.filter((f) => f !== name) : [name, ...state.favs].slice(0, 8);
    save();
    renderFavChips();
    return isFav(name);
  }

  function visitLine(code, delay = 500) {
    if (state.lines[code]) return;
    state.lines[code] = true;
    save();
    const L = data.lines[code];
    setTimeout(() => stamp(`${L.name.toUpperCase()} STAMPED`, lineStyle(L)), delay);
  }

  function catchTrain(dep, x, y) {
    const key = `${dep.key}:${dep.time}`;
    if (caughtToday.has(key)) return false;
    caughtToday.add(key);
    state.caught += 1;
    save();
    tickNumber(badge, state.caught);
    confetti(x, y);
    visitLine(dep.line);
    return true;
  }

  function isCaught(dep) {
    return caughtToday.has(`${dep.key}:${dep.time}`);
  }

  function renderFavChips() {
    const wrap = $('#fav-chips');
    wrap.hidden = state.favs.length === 0;
    wrap.innerHTML = state.favs
      .map((f) => `<button class="chip-btn small" type="button" data-station="${esc(f)}"><svg aria-hidden="true"><use href="#sym-star" /></svg>${esc(f === 'Chhatrapati Shivaji Maharaj Terminus' ? 'CSMT' : f)}</button>`)
      .join('');
  }

  function renderCard() {
    const body = $('#card-body');
    const codes = Object.keys(data.lines);
    const got = codes.filter((c) => state.lines[c]).length;
    body.innerHTML = `
      <p class="eyebrow">Commuter card</p>
      <h2 id="card-title" class="section-title small">MY CARD</h2>
      <div class="card-wallet">
        <p>Trains caught</p>
        <div class="big" id="card-caught">${state.caught}</div>
        <p>${state.caught === 0 ? 'Tap "I caught it" on a board row to start.' : state.caught < 10 ? 'Warming up. Keep riding.' : state.caught < 50 ? 'Seasoned pass holder.' : 'Certified Mumbai local legend.'}</p>
      </div>
      <h3 class="subhead">Line stickers ${got}/${codes.length}</h3>
      <div class="album">
        ${codes
          .map((c) => {
            const L = data.lines[c];
            return state.lines[c]
              ? `<div class="album-slot got" style="${lineStyle(L)}">${esc(L.name)}</div>`
              : `<div class="album-slot">${esc(L.name)}<br />not yet</div>`;
          })
          .join('')}
      </div>
      <h3 class="subhead">Favourite stations</h3>
      <div class="fav-list">
        ${state.favs.length ? state.favs.map((f) => `<button class="chip-btn small" type="button" data-station="${esc(f)}">${esc(f === 'Chhatrapati Shivaji Maharaj Terminus' ? 'CSMT' : f)}</button>`).join('') : '<p class="small-print">Tap the star on any station board to pin it here.</p>'}
      </div>
      <p class="small-print">Saved only in this browser. Nothing leaves your phone.</p>
      <button class="link-btn" type="button" id="card-reset">Reset my card</button>`;
  }

  $('#card-body').addEventListener('click', (e) => {
    const st = e.target.closest('[data-station]');
    if (st) {
      $('#card-modal').close();
      onOpenStation(st.dataset.station);
      return;
    }
    if (e.target.closest('#card-reset') && window.confirm('Reset favourites, trains caught and stickers?')) {
      state = { favs: [], caught: 0, lines: {} };
      save();
      badge.textContent = '0';
      renderFavChips();
      renderCard();
    }
  });

  renderFavChips();

  return { isFav, toggleFav, visitLine, catchTrain, isCaught, renderCard };
}
