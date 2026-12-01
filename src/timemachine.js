import { clockAtServiceMinute, serviceMinute, fmtTime } from './engine.js';
import { $ } from './ui.js';

export function createTimeMachine({ getBaseClock, onChange }) {
  const range = $('#machine-range');
  const timeEl = $('#machine-time');
  const stateEl = $('#machine-state');
  const playBtn = $('#machine-play');
  const banner = $('#machine-banner');
  let travelMin = null;
  let playTimer = null;

  function clock() {
    const base = getBaseClock();
    return travelMin === null ? base : clockAtServiceMinute(base, travelMin);
  }

  function paint() {
    const base = getBaseClock();
    const sm = travelMin ?? Math.min(1500, Math.max(240, serviceMinute(base)));
    if (document.activeElement !== range || travelMin === null) range.value = String(Math.round(sm));
    timeEl.textContent = fmtTime(travelMin ?? base.min);
    stateEl.textContent = travelMin === null ? 'LIVE' : 'TIME TRAVEL';
    stateEl.classList.toggle('travel', travelMin !== null);
    banner.hidden = travelMin === null;
    if (travelMin !== null) {
      banner.innerHTML = `<span>Time machine: showing trains at ${fmtTime(travelMin)}</span><button class="chip-btn small lagoon" type="button" data-machine-now>Back to now</button>`;
    }
  }

  function set(min, source) {
    travelMin = min;
    paint();
    onChange(source);
  }

  function stopPlay() {
    clearInterval(playTimer);
    playTimer = null;
    playBtn.textContent = 'PLAY';
  }

  range.addEventListener('input', () => {
    stopPlay();
    set(Number(range.value), 'scrub');
  });

  document.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-machine]');
    if (chip) {
      stopPlay();
      set(Number(chip.dataset.machine), 'jump');
      return;
    }
    if (e.target.closest('#machine-now, [data-machine-now]')) {
      stopPlay();
      set(null, 'jump');
    }
  });

  playBtn.addEventListener('click', () => {
    if (playTimer) return stopPlay();
    if (travelMin === null) travelMin = Math.max(240, Math.min(1500, serviceMinute(getBaseClock())));
    playBtn.textContent = 'PAUSE';
    playTimer = setInterval(() => {
      const next = travelMin + 0.25;
      if (next > 1500) return stopPlay();
      set(next, 'play');
    }, 120);
  });

  paint();
  return { clock, paint, get active() { return travelMin !== null; } };
}
