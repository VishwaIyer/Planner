import { useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { NewYearPhase } from '../../lib/time/newYearStateMachine';

interface DriftParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  warmLight: boolean;
  phase: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  warmLight: boolean;
}

interface EmberFieldProps {
  newYearPhase: NewYearPhase;
}

const DRIFT_COUNT = 26;
const BURST_COUNT = 64;

/**
 * Faint drifting ember field rendered in Canvas 2D (no 3D library).
 * Also emits a radial ember burst from the viewport centre at 00:00 New Year.
 * Respects prefers-reduced-motion by rendering a calm static dust frame.
 */
export function EmberField({ newYearPhase }: EmberFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const burstTriggeredRef = useRef<boolean>(false);
  const burstParticlesRef = useRef<BurstParticle[]>([]);

  // Trigger a radial ember burst exactly when New Year enters 'celebrating'
  useEffect(() => {
    if (newYearPhase.kind === 'celebrating') {
      if (!burstTriggeredRef.current && !prefersReducedMotion) {
        burstTriggeredRef.current = true;
        const width = window.innerWidth;
        const height = window.innerHeight;
        const cx = width * 0.5;
        const cy = Math.min(height * 0.42, 360);

        const nextBurst: BurstParticle[] = [];
        for (let i = 0; i < BURST_COUNT; i += 1) {
          const angle = (i / BURST_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
          const speed = 75 + Math.random() * 210;
          nextBurst.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 18,
            radius: 1.2 + Math.random() * 2.2,
            life: 0,
            maxLife: 1.6 + Math.random() * 2.2,
            warmLight: i % 3 === 0,
          });
        }
        burstParticlesRef.current = nextBurst;
      }
    } else {
      burstTriggeredRef.current = false;
    }
  }, [newYearPhase.kind, prefersReducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return undefined;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const driftParticles: DriftParticle[] = Array.from(
      { length: DRIFT_COUNT },
      (_, idx) => ({
        x: ((idx * 137.5) % 100) * 0.01 * width,
        y: ((idx * 73.1) % 100) * 0.01 * height,
        vx: ((idx % 5) - 2) * 2.4,
        vy: -(7 + (idx % 6) * 2.6),
        radius: 0.9 + (idx % 3) * 0.55,
        alpha: 0.08 + (idx % 4) * 0.045,
        warmLight: idx % 3 === 0,
        phase: idx * 0.9,
      }),
    );

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of driftParticles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.warmLight
          ? `rgba(255, 176, 103, ${p.alpha.toFixed(3)})`
          : `rgba(255, 107, 26, ${p.alpha.toFixed(3)})`;
        ctx.fill();
      }
    };

    if (prefersReducedMotion) {
      drawStaticFrame();
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    let rafId = 0;
    let prevTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      ctx.clearRect(0, 0, width, height);

      // Ambient drifting forge embers
      for (const p of driftParticles) {
        p.phase += dt * 0.9;
        p.x += (p.vx + Math.sin(p.phase) * 3.5) * dt;
        p.y += p.vy * dt;

        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        const flickerAlpha = p.alpha * (0.75 + 0.25 * Math.sin(p.phase * 1.7));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.warmLight
          ? `rgba(255, 176, 103, ${flickerAlpha.toFixed(3)})`
          : `rgba(255, 107, 26, ${flickerAlpha.toFixed(3)})`;
        ctx.fill();
      }

      // 00:00 New Year ember burst
      const bursts = burstParticlesRef.current;
      if (bursts.length > 0) {
        const surviving: BurstParticle[] = [];
        for (const b of bursts) {
          b.life += dt;
          if (b.life < b.maxLife) {
            b.vx *= 1 - 0.85 * dt;
            b.vy = b.vy * (1 - 0.85 * dt) - 14 * dt; // gentle upward thermal lift
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            const remaining = 1 - b.life / b.maxLife;
            const alpha = Math.max(0, remaining * remaining * 0.88);
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius * (0.55 + 0.45 * remaining), 0, Math.PI * 2);
            ctx.fillStyle = b.warmLight
              ? `rgba(255, 176, 103, ${alpha.toFixed(3)})`
              : `rgba(255, 107, 26, ${alpha.toFixed(3)})`;
            ctx.fill();
            surviving.push(b);
          }
        }
        burstParticlesRef.current = surviving;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="ember-field-canvas"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
