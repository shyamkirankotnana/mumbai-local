import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { reducedMotion } from './ui.js';

gsap.registerPlugin(ScrollTrigger);

export function initMotion() {
  if (reducedMotion) return null;

  const lenis = new Lenis({ lerp: 0.12, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  gsap.from('.hero-copy > *', { y: 40, opacity: 0, duration: 0.8, stagger: 0.08, ease: 'back.out(1.6)', delay: 0.15 });
  gsap.from('.logo-sticker', { y: -60, rotation: -20, duration: 0.8, ease: 'back.out(2)' });

  document.querySelectorAll('.sky [data-speed]').forEach((el) => {
    const speed = Number(el.dataset.speed);
    gsap.to(el, {
      yPercent: speed * 80,
      ease: 'none',
      scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true },
    });
  });

  gsap.set('[data-pop]', { opacity: 0, y: 50, scale: 0.92 });
  ScrollTrigger.batch('[data-pop]', {
    start: 'top 90%',
    once: true,
    onEnter: (els) =>
      gsap.to(els, {
        opacity: 1,
        y: 0,
        scale: 1,
        rotation: () => gsap.utils.random(-1.2, 1.2),
        duration: 0.7,
        stagger: 0.1,
        ease: 'back.out(1.7)',
      }),
  });

  document.querySelectorAll('.guide .section-title, .faq .section-title').forEach((el) => {
    gsap.from(el, { scale: 0.6, rotation: -6, opacity: 0, duration: 0.7, ease: 'back.out(2.2)', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
  });

  const mm = gsap.matchMedia();
  mm.add('(min-width: 900px)', () => {
    const tl = gsap.timeline({
      scrollTrigger: { trigger: '#story', pin: true, start: 'top top', end: '+=1400', scrub: 0.8 },
    });
    tl.from('.story-step', { y: 160, opacity: 0, rotation: -8, stagger: 0.5, duration: 1, ease: 'back.out(1.6)' });
  });
  mm.add('(max-width: 899px)', () => {
    gsap.from('.story-step', {
      y: 60,
      opacity: 0,
      stagger: 0.15,
      duration: 0.7,
      ease: 'back.out(1.6)',
      scrollTrigger: { trigger: '#story', start: 'top 80%', once: true },
    });
  });

  return lenis;
}

export function slideInBoard() {
  if (reducedMotion) return;
  gsap.fromTo('.board-shell', { xPercent: 105, rotation: 2 }, { xPercent: 0, rotation: 0, duration: 0.75, ease: 'power3.out', overwrite: true });
  gsap.fromTo('.board .dep-row', { x: 80, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, stagger: 0.05, ease: 'back.out(1.4)', delay: 0.35, overwrite: true });
  gsap.fromTo('.station-lines .line-badge', { scale: 0 }, { scale: 1, duration: 0.5, stagger: 0.08, ease: 'back.out(3)', delay: 0.5, overwrite: true });
  gsap.fromTo(['.radar-shell', '.machine-shell'], { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.12, ease: 'power3.out', delay: 0.4, overwrite: true });
}

export function popRows() {
  if (reducedMotion) return;
  gsap.fromTo('.board .dep-row', { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, stagger: 0.03, ease: 'power2.out', overwrite: true });
}

export function refreshScroll() {
  ScrollTrigger.refresh();
}
