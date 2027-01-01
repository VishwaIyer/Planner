'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import type { Settings } from '@/lib/schemas';
import { LivingScene } from './LivingScene';

const ART: Record<'sunrise' | 'art' | 'sunset', string> = {
  sunrise: '/backgrounds/trinity-sunrise.webp',
  art: '/backgrounds/trinity-flame.webp',
  sunset: '/backgrounds/trinity-sunset.webp',
};

const EMBER_COUNT = 70;
const FRAME_MS = 1000 / 30;

interface Ember {
  x: number;
  y: number;
  size: number;
  speed: number;
  sway: number;
  phase: number;
}

function spawn(width: number, height: number, anywhere: boolean): Ember {
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : height + 8,
    size: 0.8 + Math.random() * 1.9,
    speed: 12 + Math.random() * 30,
    sway: 6 + Math.random() * 16,
    phase: Math.random() * Math.PI * 2,
  };
}

/** Rising sparks. Stops when the tab is hidden and never starts under reduced motion. */
function EmberCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0;
    let height = 0;
    let embers: Ember[] = [];
    let frame = 0;
    let last = 0;
    const pointer = { x: -999, y: -999 };
    const onPointer = (e: PointerEvent) => Object.assign(pointer, { x: e.clientX, y: e.clientY });

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      embers = Array.from({ length: EMBER_COUNT }, () => spawn(width, height, true));
    };

    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      if (time - last < FRAME_MS) return;
      const dt = last ? Math.min(0.1, (time - last) / 1000) : 0;
      last = time;
      ctx.clearRect(0, 0, width, height);
      embers.forEach((e, i) => {
        e.y -= e.speed * dt;
        // Sparks part around the cursor.
        const [dx, dy] = [e.x - pointer.x, e.y - pointer.y];
        const near = Math.hypot(dx, dy);
        if (near > 0 && near < 130) {
          e.x += (dx / near) * (130 - near) * 1.6 * dt;
          e.y += (dy / near) * (130 - near) * 1.6 * dt;
        }
        if (e.y < -8) embers[i] = spawn(width, height, false);
        const flicker = 0.55 + 0.35 * Math.sin(time / 420 + e.phase);
        ctx.globalAlpha = flicker * Math.min(1, Math.max(0, e.y / (height * 0.45)));
        ctx.fillStyle = i % 3 ? '#FFC870' : '#FF8A2A';
        ctx.beginPath();
        ctx.arc(e.x + Math.sin(time / 1900 + e.phase) * e.sway, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (reduced.matches) ctx.clearRect(0, 0, width, height);
      else if (!document.hidden) frame = requestAnimationFrame(draw);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    sync();
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/** `light` runs from 0 (first light, nothing finished) to 1 (full sun, everything finished). */
export function LiveBackdrop({ settings, light, finished }: { settings: Settings; light: number; finished: number }) {
  const { dashboardBackground: kind, customBackgroundUrl } = settings;
  const air = useRef<HTMLDivElement>(null);
  if (kind === 'plain') return null;
  const src = kind === 'custom' ? customBackgroundUrl : ART[kind];

  return (
    <div
      aria-hidden="true"
      data-testid="backdrop"
      data-scene={kind}
      data-light={light.toFixed(2)}
      style={{ '--day-light': light } as CSSProperties}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {src && (
        <div className="dash-backdrop-image absolute inset-x-0 top-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- may be any address the owner enters */}
          <img src={src} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />
          {/* The same picture added to itself: the sun and sky brighten, the silhouettes stay black. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" referrerPolicy="no-referrer" className="dash-backdrop-bright absolute inset-0 h-full w-full object-cover" />
          {kind === 'sunrise' && <LivingScene src={src} light={light} finished={finished} air={air} />}
          {kind === 'sunrise' && <div className="dash-backdrop-rays" />}
        </div>
      )}
      <div className="dash-backdrop-night absolute inset-0" />
      <div className="dash-backdrop-dawn absolute inset-0" />
      <div className="dash-backdrop-light absolute inset-0" />
      <div className="dash-backdrop-shade absolute inset-0" />
      {/* Birds, melody and arrows: above the shadow, drifting in step with the picture. */}
      {kind === 'sunrise' && <div ref={air} className="dash-backdrop-image absolute inset-x-0 top-0" data-testid="living-air" />}
      <EmberCanvas />
    </div>
  );
}
