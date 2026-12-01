import { animate } from 'animejs';

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const $ = (sel, root = document) => root.querySelector(sel);

export function lineStyle(line) {
  return `--c:${line.color};--t:${line.text}`;
}

export function lineBadge(code, line) {
  return `<span class="line-badge" style="${lineStyle(line)}">${esc(line.name)}</span>`;
}

// Arcade-key squash and spring back on every button press.
export function initButtonSquash() {
  if (reducedMotion) return;
  document.addEventListener('pointerup', (e) => {
    const btn = e.target.closest('.arcade-btn, .chip-btn, .ghost-btn, .icon-btn, .seg-btn, .catch-btn');
    if (!btn) return;
    animate(btn, { scale: [0.94, 1], duration: 650, ease: 'outElastic(1, .45)' });
  });
}

let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

const CONFETTI = ['#FF3D81', '#FF7A1A', '#FFC93C', '#00C9A7', '#3FA9F5', '#FFF3DC'];
export function confetti(x, y, count = 26) {
  if (reducedMotion) return;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'confetti';
    p.style.background = CONFETTI[i % CONFETTI.length];
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    document.body.appendChild(p);
    const angle = Math.random() * Math.PI * 2;
    const dist = 60 + Math.random() * 140;
    animate(p, {
      x: Math.cos(angle) * dist,
      y: [{ to: Math.sin(angle) * dist - 60, duration: 450, ease: 'outQuad' }, { to: Math.sin(angle) * dist + 140, duration: 650, ease: 'inQuad' }],
      rotate: Math.random() * 720 - 360,
      opacity: [{ to: 1, duration: 700 }, { to: 0, duration: 400 }],
      duration: 1100,
      onComplete: () => p.remove(),
    });
  }
}

export function stamp(text, styleVars = '') {
  const el = document.createElement('div');
  el.className = 'stamp';
  el.textContent = text;
  el.setAttribute('style', styleVars);
  document.body.appendChild(el);
  if (reducedMotion) {
    el.style.transform = 'translate(-50%, -50%) rotate(-6deg)';
    setTimeout(() => el.remove(), 1400);
    return;
  }
  animate(el, {
    translateX: ['-50%', '-50%'],
    translateY: ['-50%', '-50%'],
    scale: [{ from: 3, to: 1, duration: 260, ease: 'inQuad' }, { to: 1, duration: 900 }, { to: 0.6, duration: 260 }],
    rotate: [{ from: -20, to: -6, duration: 260 }],
    opacity: [{ from: 0, to: 1, duration: 120 }, { to: 1, duration: 1040 }, { to: 0, duration: 260 }],
    onComplete: () => el.remove(),
  });
}

export function tickNumber(el, to) {
  const from = Number(el.textContent) || 0;
  if (reducedMotion || from === to) {
    el.textContent = to;
    return;
  }
  const obj = { v: from };
  animate(obj, {
    v: to,
    duration: 600,
    ease: 'outExpo',
    onUpdate: () => (el.textContent = Math.round(obj.v)),
  });
  animate(el, { scale: [1.5, 1], duration: 600, ease: 'outElastic(1, .5)' });
}

// Flip-style digit change for the countdown.
export function flipText(el, text) {
  if (el.textContent === text) return;
  if (reducedMotion || !el.textContent) {
    el.textContent = text;
    return;
  }
  animate(el, {
    rotateX: [0, 90],
    duration: 140,
    ease: 'inQuad',
    onComplete: () => {
      el.textContent = text;
      animate(el, { rotateX: [-90, 0], duration: 260, ease: 'outBack(2)' });
    },
  });
}

export function openModal(dialog, lenis) {
  if (!dialog.open) dialog.showModal();
  lenis?.stop();
  if (!reducedMotion) animate(dialog.querySelector('.modal-card'), { scale: [0.85, 1], opacity: [0, 1], duration: 450, ease: 'outBack(1.6)' });
}

export function initModals(getLenis) {
  document.querySelectorAll('dialog.modal').forEach((d) => {
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
    d.addEventListener('close', () => getLenis()?.start());
  });
}

export function scrollToEl(el, lenis) {
  if (lenis) lenis.scrollTo(el, { offset: -12, duration: 1.1 });
  else el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
}

export function fitText(el, min = 28) {
  if (!el.clientWidth) return;
  const fits = () => el.scrollWidth <= el.clientWidth;
  const shrink = () => {
    el.style.fontSize = '';
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (!fits() && size > min) {
      size = Math.max(min, size - 2);
      el.style.fontSize = `${size}px`;
    }
  };
  el.style.whiteSpace = 'nowrap';
  shrink();
  if (fits()) return;
  // Still too long at the minimum: allow wrapping between words, never inside one.
  el.style.whiteSpace = '';
  shrink();
}
