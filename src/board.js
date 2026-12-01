import { fmtTime } from './engine.js';
import { esc, lineStyle, flipText, $ } from './ui.js';

function countdown(dep, nowMin) {
  const m = Math.ceil(dep.time - nowMin);
  if (m <= 0) return { value: 'NOW', unit: '', now: true };
  if (m >= 60) return { value: `${Math.floor(m / 60)}H${String(m % 60).padStart(2, '0')}`, unit: 'TO GO', now: false };
  return { value: String(m), unit: 'MIN', now: false };
}

export function createBoard({ engine, data, game, onTrip }) {
  const root = $('#board');
  let signature = '';
  let deps = new Map();

  function rowHtml(dep, nowMin) {
    const L = data.lines[dep.line];
    const c = countdown(dep, nowMin);
    const caught = game.isCaught(dep);
    return `
      <div class="dep-row" style="${lineStyle(L)}" data-key="${esc(dep.key)}" role="button" tabindex="0" aria-label="${esc(`${fmtTime(dep.time)} ${dep.terminus} ${dep.fast ? 'fast' : 'slow'}, train ${dep.trainNumber}`)}">
        <div class="countdown${c.now ? ' now' : ''}"><span class="flip">${c.value}</span><span class="unit">${c.unit}</span></div>
        <div class="dep-main">
          <div class="dep-dest">${esc(dep.terminus)}</div>
          <div class="dep-meta">
            <span class="time">${fmtTime(dep.time)}</span>
            <span>#${esc(dep.trainNumber)}</span>
            <span class="tag ${dep.fast ? 'fast' : 'slow'}">${dep.fast ? 'FAST' : 'SLOW'}</span>
            ${dep.ac ? '<span class="tag ac">AC</span>' : ''}
          </div>
        </div>
        <button class="catch-btn${caught ? ' done' : ''}" type="button" data-catch="${esc(dep.key)}" ${caught ? 'disabled' : ''}>${caught ? 'CAUGHT!' : 'I caught it'}</button>
      </div>`;
  }

  function render(view, clock, force = false) {
    const groups = engine
      .boardGroups(view.station, clock, 4, view.fastOnly)
      .filter((g) => view.line === 'ALL' || g.line === view.line);
    const sig = `${view.station}|${view.line}|${view.fastOnly}|` + groups.map((g) => g.trains.map((t) => `${t.key}@${t.time}`).join(',')).join('/');

    if (!force && sig === signature) {
      root.querySelectorAll('.dep-row').forEach((row) => {
        const dep = deps.get(row.dataset.key);
        if (!dep) return;
        const c = countdown(dep, clock.min);
        const cd = row.querySelector('.countdown');
        cd.classList.toggle('now', c.now);
        flipText(cd.querySelector('.flip'), c.value);
        cd.querySelector('.unit').textContent = c.unit;
      });
      return false;
    }

    signature = sig;
    deps = new Map();
    groups.forEach((g) => g.trains.forEach((t) => deps.set(t.key, t)));

    if (!groups.length) {
      root.innerHTML = `<div class="board-empty">${view.fastOnly ? 'No fast trains coming up here. Switch off "Fast only" to see slow ones.' : 'No more trains from here on this timetable for now. The first trains start around 4 am. Try the time machine below.'}</div>`;
      return true;
    }

    root.innerHTML = groups
      .map((g) => {
        const L = data.lines[g.line];
        return `
          <section class="board-group">
            <h3><span class="line-badge" style="${lineStyle(L)}">${esc(L.name)}</span><span class="arrow">${g.direction === 1 ? '&larr;' : '&rarr;'}</span>${esc(g.label)}</h3>
            <div class="rows">${g.trains.map((t) => rowHtml(t, clock.min)).join('')}</div>
          </section>`;
      })
      .join('');
    return true;
  }

  root.addEventListener('click', (e) => {
    const catchBtn = e.target.closest('[data-catch]');
    if (catchBtn) {
      const dep = deps.get(catchBtn.dataset.catch);
      if (!dep) return;
      const r = catchBtn.getBoundingClientRect();
      if (game.catchTrain(dep, r.left + r.width / 2, r.top)) {
        catchBtn.classList.add('done');
        catchBtn.textContent = 'CAUGHT!';
        catchBtn.disabled = true;
      }
      return;
    }
    const row = e.target.closest('.dep-row');
    if (row && deps.get(row.dataset.key)) onTrip(deps.get(row.dataset.key).run);
  });
  root.addEventListener('keydown', (e) => {
    const row = e.target.closest('.dep-row');
    if (row && e.target === row && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      if (deps.get(row.dataset.key)) onTrip(deps.get(row.dataset.key).run);
    }
  });

  return { render, reset: () => (signature = '') };
}
