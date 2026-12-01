import { fmtTime } from './engine.js';
import { esc, $ } from './ui.js';

const MIN_GAP_MS = 4000;

export function createOnTrain({ engine, data, getClock }) {
  const body = $('#ontrain-body');
  let watchId = null;
  let fixes = [];

  function stop() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }

  function scanning(msg) {
    body.innerHTML = `
      <div class="radar-ping" aria-hidden="true"><span class="sweep"></span></div>
      <p class="ontrain-status">${esc(msg)}</p>
      <div class="ontrain-actions"><button class="chip-btn small" type="button" data-close>Stop</button></div>`;
  }

  function trainLine(c) {
    return `${fmtTime(c.departed)} ${c.terminus} ${c.fast ? 'fast' : 'slow'} (${c.trainNumber})`;
  }

  function showResult() {
    const g = engine.onTrainGuess(fixes, getClock());
    if (g.status === 'off-track') {
      body.innerHTML = `<div class="msg-card"><div><strong>You don't seem to be on a railway line.</strong>${g.meters ? ` The nearest track is about ${(g.meters / 1000).toFixed(1)} km away.` : ''} Try again once the train is moving.</div></div>${actions()}`;
      return;
    }
    if (g.status === 'no-match') {
      body.innerHTML = `<div class="msg-card"><div><strong>No timetabled train matches right now.</strong> You look to be on the ${esc(data.lines[g.segment.line].name)} line between ${esc(g.segment.from)} and ${esc(g.segment.to)}, but no train should be there at this minute. It may be running late. Honest answer: we can't tell which one you're on.</div></div>${actions()}`;
      return;
    }
    const b = g.best;
    const L = data.lines[b.line];
    body.innerHTML = `
      <div class="guess-card">
        <p class="eyebrow">Best guess</p>
        <p class="big">You are probably on the ${esc(trainLine(b))}.</p>
        ${b.nextStop ? `<p>Next stop: <strong>${esc(b.nextStop)}</strong> in about ${b.nextIn} min.</p>` : ''}
        <p class="small-print">${esc(L.name)} line, between ${esc(g.segment.from)} and ${esc(g.segment.to)}.</p>
      </div>
      ${g.others.length ? `<p class="subhead">Could also be</p><div class="guess-others">${g.others.map((o) => `<div>${esc(trainLine(o))}${o.nextStop ? ` · next ${esc(o.nextStop)} in ${o.nextIn} min` : ''}</div>`).join('')}</div>` : ''}
      <p class="small-print">Still tracking. The guess updates as you move.</p>
      ${actions()}`;
  }

  function actions() {
    return `<div class="ontrain-actions" style="margin-top:12px"><button class="chip-btn small" type="button" data-close>Stop</button></div>`;
  }

  function onFix(p) {
    const fix = { lat: p.coords.latitude, lng: p.coords.longitude, t: p.timestamp || Date.now() };
    const last = fixes[fixes.length - 1];
    if (last && fix.t - last.t < MIN_GAP_MS) return;
    fixes.push(fix);
    if (fixes.length > 6) fixes.shift();
    if (fixes.length < 2) scanning('Got one fix. Waiting for a second to work out your direction...');
    else showResult();
  }

  function onError(err) {
    stop();
    const msg = err && err.code === 1 ? 'Location permission was denied, so we can\'t guess your train. You can allow it in your browser settings.' : 'Couldn\'t get a GPS fix. Try near a window or once you are out of the tunnel.';
    body.innerHTML = `<div class="msg-card error"><div><strong>No signal from the sky.</strong> ${esc(msg)}</div></div>`;
  }

  function start() {
    fixes = [];
    if (!('geolocation' in navigator)) {
      onError({ code: 2 });
      return;
    }
    scanning('Listening to the satellites. Keep the page open for a few seconds...');
    stop();
    watchId = navigator.geolocation.watchPosition(onFix, onError, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  }

  $('#ontrain-modal').addEventListener('close', stop);

  return { start, stop };
}
