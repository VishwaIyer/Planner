'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { focusProgress, getFocus, subscribeFocus } from '@/lib/focus/deepFocus';

/** Everything here is placed in the pixels of trinity-sunrise.webp, so it stays on the figures at any size. */
const W = 1920;
const H = 1080;
const SUN = { x: 1263, y: 247, r: 177 };
const FLUTE = { x: 806, y: 374 };
const BOW = { x: 1818, y: 440 };
const TRIDENT = [[1349, 160], [1367, 150], [1386, 160]] as const;
const FRAME_MS = 1000 / 30;
const ARROW_S = 1.3;

const VERTEX = 'attribute vec2 a; varying vec2 v; void main(){ v = vec2(a.x, -a.y) * .5 + .5; gl_Position = vec4(a, 0., 1.); }';

/**
 * Redraws the same picture with its own cloth, clouds, river, mist and light in motion.
 * Silhouettes are kept out of the mist by their darkness, so the figures stay crisp.
 */
const FRAGMENT = `
precision highp float;
varying vec2 v;
uniform sampler2D art;
uniform vec4 view;
uniform float t, light, focus;
const vec2 S = vec2(${W}., ${H}.);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 19.) * .15; }
float spot(vec2 p, vec2 c, vec2 r){ return 1. - smoothstep(.25, 1., length((p - c) / r)); }
vec3 pic(vec2 p){ return texture2D(art, clamp(p / S, .001, .999)).rgb; }
vec2 wave(vec2 p, float k){ return vec2(sin(p.x * .035 + p.y * .022 - t * 2.1 + k), cos(p.x * .028 - t * 1.7 + k) * .8); }
void main(){
  vec2 p = v * view.xy + view.zw;
  float lum = dot(pic(p), vec3(.3, .59, .11));
  float bow = smoothstep(14., 40., abs(p.x - (1825. - .0008 * (p.y - 440.) * (p.y - 440.))));
  vec2 d = wave(p, 0.) * 6. * spot(p, vec2(1095, 585), vec2(75, 105));
  d += wave(p, 2.) * 4. * spot(p, vec2(885, 580), vec2(40, 105));
  d += wave(p, 4.) * 8. * bow * spot(p, vec2(1850, 610), vec2(150, 135));
  d += wave(p, 1.) * 5. * spot(p, vec2(1403, 680), vec2(38, 60));
  d += wave(p, 3.) * 3. * spot(p, vec2(1335, 290), vec2(38, 70));
  d += wave(p * .5, 5.) * 4. * spot(p, vec2(1026, 236), vec2(42, 40));
  float river = spot(p, vec2(735, 690), vec2(200, 130)) * smoothstep(.5, .72, lum);
  d.x += sin(p.y * .4 + t * 2.4) * 2. * river;
  vec3 c = pic(p + d);

  float sky = max(smoothstep(950., 800., p.x) * smoothstep(235., 150., p.y),
    max(smoothstep(62., 30., p.y), smoothstep(1480., 1590., p.x) * smoothstep(160., 105., p.y)));
  if (sky > 0.) {
    float a = fract(t / 22.), b = fract(a + .5);
    vec2 drift = vec2(64., 6. * sin(p.x * .01));
    c = mix(c, mix(pic(p - drift * (a - .5)), pic(p - drift * (b - .5)), abs(a * 2. - 1.)), sky);
  }

  float behind = mix(1., smoothstep(.16, .42, lum), smoothstep(620., 820., p.x));
  float mist = smoothstep(.42, .82, fbm(vec2(p.x * .0034 - t * .05, p.y * .0095 + t * .012)));
  mist *= smoothstep(420., 580., p.y) * smoothstep(1080., 900., p.y) * mix(1., .45, smoothstep(700., 1000., p.x)) * behind;
  c = 1. - (1. - c) * (1. - vec3(1., .7, .4) * mist * .36);

  float h = hash(floor(p / vec2(9., 4.)));
  c += vec3(1., .88, .58) * river * step(.72, h) * pow(max(0., sin(t * (1. + h * 2.) + h * 60.)), 10.) * .7;

  float falls = max(spot(p, vec2(307, 692), vec2(17, 54)), spot(p, vec2(176, 852), vec2(22, 50)));
  c += vec3(1., .86, .66) * falls * (noise(vec2(p.x * .45, p.y * .11 - t * 6.)) - .35) * .45;

  float r = length(p - vec2(${SUN.x}, ${SUN.y}));
  float open = smoothstep(.3, .6, lum);
  c += vec3(1., .78, .4) * open * smoothstep(760., 190., r) * (sin(r * .035 - t * 1.5) * .5 + .5) * (.05 + .05 * focus);
  c += light * .2 * c * (1. - c);
  gl_FragColor = vec4(c, 1.);
}`;

type Draw = (view: [number, number, number, number], t: number, light: number, focus: number) => void;

/** Sets up the moving picture, or returns null where the graphics chip can't do it. */
function createPainter(canvas: HTMLCanvasElement, image: HTMLImageElement): { draw: Draw; dispose: () => void } | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [view, time, light, focus] = [at('view'), at('t'), at('light'), at('focus')];
  return {
    draw: (box, t, lit, focusing) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4f(view, ...box);
      gl.uniform1f(time, t);
      gl.uniform1f(light, lit);
      gl.uniform1f(focus, focusing);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose: () => {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; note: boolean }

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, `rgba(255,214,118,${alpha})`);
  g.addColorStop(0.35, `rgba(255,160,50,${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(255,130,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number) {
  glow(ctx, x, y, size, alpha);
  ctx.strokeStyle = `rgba(255,236,170,${alpha})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.lineTo(x + size, y);
  ctx.moveTo(x, y - size * 1.5);
  ctx.lineTo(x, y + size * 1.5);
  ctx.stroke();
}

/** A flock crosses the sky, then the sky rests for a while. */
function birds(ctx: CanvasRenderingContext2D, t: number) {
  const along = (t % 46) / 26;
  if (along > 1) return;
  const round = Math.floor(t / 46);
  ctx.strokeStyle = 'rgba(52,22,8,0.82)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1;
    const row = Math.ceil(i / 2);
    const x = -120 + along * (W + 400) - row * 34;
    const y = 190 + (round % 3) * 24 - along * 110 + side * row * 15 + Math.sin(t * 0.9 + i) * 5;
    const span = 11 - row * 0.8;
    const flap = Math.sin(t * 7 + i * 1.3) * span * 0.75;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - span, y - flap);
    ctx.quadraticCurveTo(x - span * 0.4, y - span * 0.25, x, y);
    ctx.quadraticCurveTo(x + span * 0.4, y - span * 0.25, x + span, y - flap);
    ctx.stroke();
  }
}

/** Karna's arrow: from the bow, over the crown, into the sun. */
function arrowAt(k: number) {
  const [cx, cy] = [1600, -40];
  const q = 1 - k;
  return {
    x: q * q * BOW.x + 2 * q * k * cx + k * k * SUN.x,
    y: q * q * BOW.y + 2 * q * k * cy + k * k * SUN.y,
  };
}

interface Props {
  src: string;
  light: number;
  /** Tasks and habits finished today. Each new one sends an arrow into the sun. */
  finished: number;
  /** Where the birds, melody and arrows are drawn. */
  air: RefObject<HTMLDivElement | null>;
}

/** The sunrise picture, alive. Stays still under reduced motion and stops when the tab is hidden. */
export function LivingScene({ src, light, finished, air: airHost }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ light, arrows: [] as number[] });
  const before = useRef(finished);
  live.current.light = light;

  useEffect(() => {
    if (finished > before.current && host.current?.dataset.live !== 'still') {
      live.current.arrows.push(performance.now());
      if (host.current) host.current.dataset.arrows = String(Number(host.current.dataset.arrows ?? 0) + 1);
    }
    before.current = finished;
  }, [finished]);

  useEffect(() => {
    const box = host.current;
    const over = airHost.current;
    if (!box || !over) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sky = document.createElement('canvas'); // the picture itself
    const air = document.createElement('canvas'); // birds, melody, arrows
    sky.className = air.className = 'absolute inset-0 h-full w-full';
    box.append(sky);
    over.append(air);
    sky.style.opacity = '0';
    const ctx = air.getContext('2d');
    const image = new Image();
    let painter: ReturnType<typeof createPainter> = null;
    let sparks: Spark[] = [];
    let [width, height, scale, left, top] = [0, 0, 1, 0, 0];
    let [frame, last, t, lit, quality, slow, frames, emit] = [0, 0, 0, live.current.light, 1, 0, 0, 0];

    const resize = () => {
      width = box.clientWidth;
      height = box.clientHeight;
      if (!width || !height) return;
      // The same fit as object-fit: cover with the picture's own object-position.
      const still = box.parentElement?.querySelector('img');
      const [px = 0.5, py = 0.5] = (still ? getComputedStyle(still).objectPosition : '50% 50%').split(' ').map((n) => parseFloat(n) / 100);
      scale = Math.max(width / W, height / H);
      left = (width - W * scale) * px;
      top = (height - H * scale) * py;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const detail = Math.min(ratio, W / width) * quality;
      sky.width = Math.round(width * detail);
      sky.height = Math.round(height * detail);
      air.width = Math.round(width * ratio);
      air.height = Math.round(height * ratio);
      ctx?.setTransform(scale * ratio, 0, 0, scale * ratio, left * ratio, top * ratio);
    };

    const stopPainting = () => {
      painter?.dispose();
      painter = null;
      sky.style.opacity = '0'; // The still picture is underneath.
      if (box.dataset.live === 'full') box.dataset.live = 'light';
    };

    const scene = (dt: number, now: number) => {
      if (!ctx) return;
      ctx.clearRect(-left / scale, -top / scale, width / scale, height / scale);
      birds(ctx, t + 40); // The first flock arrives a few seconds after you open the planner.
      ctx.globalCompositeOperation = 'lighter';
      const focus = getFocus();
      const focusing = focus.status === 'running';

      // Krishna's melody drifts from the flute, stronger while you focus.
      ctx.globalCompositeOperation = 'source-over'; // Adding light to light would turn the gold white.
      emit += dt * (focusing ? 13 : 7);
      for (; emit >= 1; emit--) {
        sparks.push({
          x: FLUTE.x, y: FLUTE.y, vx: -26 - Math.random() * 22, vy: -10 - Math.random() * 18,
          age: 0, life: 4.5 + Math.random() * 2, size: 2.5 + Math.random() * 2.5, note: Math.random() < 0.3,
        });
      }
      sparks = sparks.filter((s) => (s.age += dt) < s.life);
      for (const s of sparks) {
        s.x += s.vx * dt;
        s.y += (s.vy + Math.sin(s.age * 2.2) * 26) * dt;
        const alpha = Math.min(1, s.age * 0.9) * (1 - s.age / s.life);
        glow(ctx, s.x, s.y, s.size * (s.note ? 8 : 5), alpha);
        if (s.note) {
          ctx.fillStyle = ctx.strokeStyle = `rgba(255,208,112,${alpha})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, 7, 5.2, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(s.x + 6.4, s.y - 1);
          ctx.lineTo(s.x + 6.4, s.y - 27);
          ctx.quadraticCurveTo(s.x + 17, s.y - 21, s.x + 14, s.y - 11);
          ctx.stroke();
        }
      }

      ctx.globalCompositeOperation = 'lighter';

      // Light runs over the trident's tips, and the crescent breathes.
      TRIDENT.forEach(([x, y], i) => {
        const k = ((t - i * 0.22) % 8) / 0.9;
        if (k > 0 && k < 1) star(ctx, x, y, 34, Math.sin(k * Math.PI));
      });
      glow(ctx, 1238, 212, 34, 0.16 + 0.12 * Math.sin(t * 1.3));

      // While you focus, a ring of light closes around the sun.
      if (focus.status !== 'idle') {
        const end = -Math.PI / 2 + focusProgress(focus) * Math.PI * 2;
        ctx.lineCap = 'round';
        for (const [thick, alpha] of [[16, 0.16], [4, 0.9]] as const) {
          ctx.lineWidth = thick;
          ctx.strokeStyle = `rgba(255,236,170,${focusing ? alpha : alpha * 0.5})`;
          ctx.beginPath();
          ctx.arc(SUN.x, SUN.y, SUN.r + 20, -Math.PI / 2, end);
          ctx.stroke();
        }
        star(ctx, SUN.x + Math.cos(end) * (SUN.r + 20), SUN.y + Math.sin(end) * (SUN.r + 20), 20, focusing ? 0.7 + 0.3 * Math.sin(t * 3) : 0.4);
      }

      live.current.arrows = live.current.arrows.filter((at) => now - at < 3200);
      for (const at of live.current.arrows) {
        const age = (now - at) / 1000;
        const k = Math.min(1, age / ARROW_S);
        const fade = age < ARROW_S ? 1 : Math.max(0, 1 - (age - ARROW_S) * 3);
        for (let i = 0; i < 16 && fade > 0; i++) {
          const tail = arrowAt(Math.max(0, k - i * 0.012));
          glow(ctx, tail.x, tail.y, 20 - i, fade * (1 - i / 16) * 0.8);
        }
        if (age < ARROW_S) {
          const [tip, back] = [arrowAt(k), arrowAt(Math.max(0, k - 0.05))];
          ctx.strokeStyle = 'rgba(255,250,230,0.95)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(back.x, back.y);
          ctx.lineTo(tip.x, tip.y);
          ctx.stroke();
        } else {
          const burst = (age - ARROW_S) / 1.9;
          const reach = 1 - (1 - burst) ** 3;
          ctx.strokeStyle = `rgba(255,226,140,${(1 - burst) * 0.8})`;
          ctx.lineWidth = 10 * (1 - burst) + 1;
          ctx.beginPath();
          ctx.arc(SUN.x, SUN.y, SUN.r + reach * 200, 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 26; i++) {
            const angle = i * 2.4;
            const far = SUN.r + reach * (110 + (i % 5) * 55);
            glow(ctx, SUN.x + Math.cos(angle) * far, SUN.y + Math.sin(angle) * far + burst * burst * 60, 9, 1 - burst);
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < FRAME_MS - 2) return;
      const gap = last ? now - last : 0;
      const dt = Math.min(0.1, gap / 1000);
      last = now;
      t += dt;
      lit += (live.current.light - lit) * Math.min(1, dt * 3);
      if (painter) {
        painter.draw([width / scale, height / scale, -left / scale, -top / scale], t, lit, getFocus().status === 'running' ? 1 : 0);
        // On a slow graphics chip, draw less detail; if that isn't enough, keep the still picture.
        slow += Math.min(gap, 250);
        frames++;
        const struggling = frames >= 8 && slow / frames > 150;
        if (struggling || frames === 40) {
          if (slow / frames > 75) {
            if (quality > 0.5) {
              quality = 0.5;
              resize();
            } else stopPainting();
          }
          slow = frames = 0;
        }
      }
      scene(dt, now);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      const still = reduced.matches;
      box.dataset.live = still ? 'still' : painter ? 'full' : 'light';
      sky.style.opacity = painter && !still ? '1' : '0';
      air.style.opacity = still ? '0' : '1';
      if (!still && !document.hidden) frame = requestAnimationFrame(draw);
    };

    image.onload = () => {
      if (!reduced.matches) painter = createPainter(sky, image);
      sync();
    };
    const onMotion = () => {
      if (!reduced.matches && !painter && image.complete && image.naturalWidth) painter = createPainter(sky, image);
      sync();
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      stopPainting();
    };
    image.src = src;
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    resize();
    sync();
    const leaveFocus = subscribeFocus(() => {});
    sky.addEventListener('webglcontextlost', onLost);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', onMotion);
    return () => {
      cancelAnimationFrame(frame);
      image.onload = null;
      observer.disconnect();
      leaveFocus();
      sky.removeEventListener('webglcontextlost', onLost);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', onMotion);
      painter?.dispose();
      sky.remove();
      air.remove();
    };
  }, [src, airHost]);

  return <div ref={host} data-testid="living-scene" className="absolute inset-0" />;
}
