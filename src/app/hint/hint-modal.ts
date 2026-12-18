import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  output,
  signal
} from '@angular/core';
import { HINT_PHOTOS } from '../photos';
import { SoundService } from '../sound/sound.service';
import { GIFT_HINT } from './hint';

interface Star {
  nx: number;
  ny: number;
  r: number;
  phase: number;
  speed: number;
}

interface TrailPoint {
  x: number;
  y: number;
}

interface TextPayload {
  lines: string[];
  palette: string[];
  glow: string;
}

interface Rocket {
  startX: number;
  startY: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  color: string;
  trail: TrailPoint[];
  kind: 'normal' | 'text';
  textPayload?: TextPayload;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: number;
  gravity: number;
  color: string;
  size: number;
  alpha: number;
  decay: number;
  phase: number;
  trail: TrailPoint[];
}

interface TextSpark {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  phase: number;
  releaseDelay: number;
  alpha: number;
}

interface TextBurst {
  cx: number;
  cy: number;
  age: number;
  holdEnd: number;
  maxAge: number;
  lines: string[];
  fontSize: number;
  lineHeight: number;
  glow: string;
  sparks: TextSpark[];
}

interface Flash {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

const FIREWORK_PALETTES: readonly (readonly string[])[] = [
  ['#fde047', '#fbbf24', '#fff7cc', '#fb923c'],
  ['#f472b6', '#ec4899', '#fbcfe8', '#fde047'],
  ['#67e8f9', '#38bdf8', '#e0f2fe', '#c084fc'],
  ['#c084fc', '#a855f7', '#f472b6', '#ffffff'],
  ['#86efac', '#34d399', '#fde047', '#ecfdf5'],
  ['#fb7185', '#f43f5e', '#fde047', '#ffe4e6']
];

const PHOTO_CLICK_MESSAGES: readonly string[] = [
  'Ves, tu vida sí importa',
  'Pao, has cambiado mucho y eso me pone feliz',
  'Quiero que sigas a mi lado',
  '¿Ves? Todo salió bien. ¿Me crees ahora?',
  'Te quiero de verdad, soy tomate 😳',
  'Te gusta el tamarindo? 🫖 (era té)',
  'Ves yo siempre cumplo lo que digo 😉',
  'Esto sirvio para convencerte? 🤣',
  'Ya no hay duvalines 😢',
  'Espero que no te me quedes callada nunca mas 🥹'
];

const TEXT_MESSAGES: readonly TextPayload[] = [
  {
    lines: ['¡Feliz Cumpleaños!'],
    palette: ['#fde047', '#fbbf24', '#f472b6', '#ff85c0', '#fff7cc'],
    glow: '#f472b6'
  },
  {
    lines: ['Te quiero mucho', 'Pao Margarita'],
    palette: ['#ff6ec7', '#fde047', '#67e8f9', '#c084fc', '#fff1f2'],
    glow: '#fde047'
  }
];

/**
 * Modal festivo de pista del regalo:
 * - Cielo estrellado con fuegos artificiales (incluidos fuegos que forman
 *   "¡Feliz Cumpleaños!" y "Te quiero mucho, Pao Margarita").
 * - Foto gigante enmarcada en un marco metálico de tubo.
 * - Cartel informativo abajo con la pista del regalo escoltado por los dos perritos corceles.
 */
@Component({
  selector: 'app-hint-modal',
  templateUrl: './hint-modal.html',
  host: { class: 'contents' }
})
export class HintModal implements OnInit, AfterViewInit, OnDestroy {
  protected readonly sound = inject(SoundService);
  private readonly zone = inject(NgZone);

  protected readonly hint = GIFT_HINT;
  protected readonly photos = HINT_PHOTOS;

  /** Se emite cuando la ventana termina de cerrarse. */
  readonly closed = output<void>();

  @ViewChild('okBtn') private okBtn?: ElementRef<HTMLButtonElement>;
  @ViewChild('stageRef') private stageRef?: ElementRef<HTMLElement>;
  @ViewChild('skyRef') private skyRef?: ElementRef<HTMLElement>;
  @ViewChild('fireworksCanvas') private canvasRef?: ElementRef<HTMLCanvasElement>;

  /** 0 = entrando, 1 = escena visible, 2 = cartel activo. */
  protected readonly stage = signal(0);
  protected readonly shownSteps = signal(0);
  protected readonly done = signal(false);
  protected readonly closing = signal(false);
  protected readonly reducedMotion = signal(false);
  protected readonly valveSpin = signal(false);
  protected readonly activePhotoMsg = signal<{ id: number; text: string } | null>(null);

  private readonly timers: ReturnType<typeof setTimeout>[] = [];
  private photoMsgTimer?: ReturnType<typeof setTimeout>;
  private photoClickCount = 0;
  private rafId?: number;
  private resizeObserver?: ResizeObserver;
  private offscreen?: HTMLCanvasElement;

  private width = 0;
  private height = 0;
  private skyHeight = 200;
  private dpr = 1;
  private lastTs = 0;
  private elapsed = 0;
  private nextAmbientAt = 0.25;
  private nextTextAt = 0.35;
  private textIndex = 0;

  private readonly stars: Star[] = Array.from({ length: 64 }, () => ({
    nx: Math.random(),
    ny: Math.random(),
    r: 0.65 + Math.random() * 1.45,
    phase: Math.random() * Math.PI * 2,
    speed: 1.4 + Math.random() * 2.4
  }));
  private readonly rockets: Rocket[] = [];
  private readonly sparks: Spark[] = [];
  private readonly textBursts: TextBurst[] = [];
  private readonly flashes: Flash[] = [];

  ngOnInit(): void {
    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.reducedMotion.set(prefersReduced);

    const at = (ms: number, fn: () => void) => this.timers.push(setTimeout(fn, ms));

    this.sound.pipe();
    at(140, () => this.stage.set(1));
    at(680, () => {
      this.stage.set(2);
      this.sound.paper();
    });

    if (prefersReduced) {
      this.shownSteps.set(this.hint.steps.length);
      this.done.set(true);
      return;
    }

    const total = this.hint.steps.length;
    for (let i = 0; i < total; i++) {
      at(1350 + i * 850, () => {
        if (this.shownSteps() < i + 1) {
          this.shownSteps.set(i + 1);
          this.sound.pop();
        }
      });
    }
    at(1350 + total * 850 + 250, () => {
      if (!this.done()) {
        this.done.set(true);
        this.sound.reveal();
        this.okBtn?.nativeElement.focus();
      }
    });
  }

  ngAfterViewInit(): void {
    if (typeof window === 'undefined' || this.reducedMotion()) return;
    this.syncCanvasSize();

    const stageEl = this.stageRef?.nativeElement;
    if (stageEl && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
      this.resizeObserver.observe(stageEl);
    }

    this.zone.runOutsideAngular(() => {
      this.lastTs = performance.now();
      // Salva inicial de celebración
      this.launchAmbientRocket(0.16, 0.32);
      this.launchAmbientRocket(0.84, 0.28);
      const loop = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
        this.lastTs = now;
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    });
  }

  ngOnDestroy(): void {
    this.timers.forEach(clearTimeout);
    clearTimeout(this.photoMsgTimer);
    if (this.rafId !== undefined) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
  }

  /** Revela todos los pasos de la pista de inmediato al tocar el cartel. */
  protected revealAllSteps(): void {
    if (this.done()) return;
    this.shownSteps.set(this.hint.steps.length);
    this.done.set(true);
    this.sound.reveal();
  }

  /** Muestra el siguiente mensajito secreto por 3 segundos y lanza fuegos artificiales al tocar la foto. */
  protected celebratePhoto(): void {
    const text = PHOTO_CLICK_MESSAGES[this.photoClickCount % PHOTO_CLICK_MESSAGES.length];
    this.photoClickCount++;
    this.activePhotoMsg.set({ id: this.photoClickCount, text });
    clearTimeout(this.photoMsgTimer);
    this.photoMsgTimer = setTimeout(() => this.activePhotoMsg.set(null), 3000);

    this.valveSpin.set(true);
    this.timers.push(setTimeout(() => this.valveSpin.set(false), 650));
    this.sound.firework(true);
    if (this.reducedMotion() || this.width <= 0) return;
    this.zone.runOutsideAngular(() => {
      this.launchAmbientRocket(0.14 + Math.random() * 0.14, 0.2 + Math.random() * 0.22);
      this.launchAmbientRocket(0.72 + Math.random() * 0.14, 0.2 + Math.random() * 0.22);
      const hasActiveText = this.textBursts.length > 0 || this.rockets.some((r) => r.kind === 'text');
      if (!hasActiveText) {
        this.launchTextRocket();
        this.nextTextAt = this.elapsed + 5.2;
      } else {
        this.explodeNormal(this.width * (0.2 + Math.random() * 0.6), this.skyHeight * 0.48, 'heart');
      }
    });
  }

  protected onSkyClick(event: MouseEvent): void {
    if (this.reducedMotion() || !this.stageRef) return;
    const rect = this.stageRef.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (y > this.skyHeight + 40) return;
    this.sound.firework(false);
    this.zone.runOutsideAngular(() => {
      this.explodeNormal(x, y, Math.random() < 0.35 ? 'heart' : 'peony');
    });
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    if (this.closing()) return;
    this.closing.set(true);
    this.sound.pop();
    this.timers.push(setTimeout(() => this.closed.emit(), 260));
  }

  // ---------- Motor de fuegos artificiales ----------

  private syncCanvasSize(): void {
    const stageEl = this.stageRef?.nativeElement;
    const canvas = this.canvasRef?.nativeElement;
    if (!stageEl || !canvas) return;
    const rect = stageEl.getBoundingClientRect();
    const skyRect = this.skyRef?.nativeElement.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.skyHeight = skyRect ? Math.max(92, Math.round(skyRect.height)) : 140;
    if (w === this.width && h === this.height) return;

    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * this.dpr);
    canvas.height = Math.round(h * this.dpr);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    if (this.elapsed >= this.nextAmbientAt && this.width > 0) {
      this.launchAmbientRocket();
      this.nextAmbientAt = this.elapsed + 0.85 + Math.random() * 0.65;
    }

    if (
      this.elapsed >= this.nextTextAt &&
      this.width > 0 &&
      this.textBursts.length === 0 &&
      !this.rockets.some((r) => r.kind === 'text')
    ) {
      this.launchTextRocket();
      this.nextTextAt = this.elapsed + 5.0;
    }

    // Cohetes ascendiendo
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt;
      const p = Math.min(1, r.t / r.dur);
      const ease = 1 - (1 - p) * (1 - p);
      const arc = Math.sin(p * Math.PI) * (r.kind === 'text' ? 0 : (r.tx - r.startX) * 0.14);
      r.x = r.startX + (r.tx - r.startX) * ease + arc;
      r.y = r.startY + (r.ty - r.startY) * ease;
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 9) r.trail.shift();

      if (p >= 1) {
        if (r.kind === 'text' && r.textPayload) {
          this.explodeText(r.tx, r.ty, r.textPayload);
        } else {
          const styles: ('peony' | 'ring' | 'willow' | 'heart')[] = ['peony', 'ring', 'willow', 'heart'];
          const style = styles[Math.floor(Math.random() * styles.length)];
          this.explodeNormal(r.tx, r.ty, style);
        }
        this.rockets.splice(i, 1);
      }
    }

    // Chispas regulares
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 6) s.trail.shift();
      const dragPow = Math.pow(s.drag, dt * 60);
      s.vx *= dragPow;
      s.vy = s.vy * dragPow + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.alpha -= s.decay * dt;
      if (s.alpha <= 0) this.sparks.splice(i, 1);
    }

    // Fuegos artificiales de texto
    for (let i = this.textBursts.length - 1; i >= 0; i--) {
      const b = this.textBursts[i];
      b.age += dt;
      const bloomDur = 0.62;

      for (const p of b.sparks) {
        p.px = p.x;
        p.py = p.y;
        if (b.age < bloomDur) {
          const u = Math.min(1, b.age / bloomDur);
          const ease = 1 - Math.pow(1 - u, 3);
          p.x = p.sx + (p.tx - p.sx) * ease;
          p.y = p.sy + (p.ty - p.sy) * ease;
          p.alpha = Math.min(1, u * 2.4);
        } else if (b.age < b.holdEnd + p.releaseDelay) {
          p.x = p.tx + Math.sin(b.age * 9 + p.phase) * 0.45;
          p.y = p.ty + Math.cos(b.age * 8 + p.phase) * 0.45;
          p.alpha = 0.72 + 0.28 * Math.sin(b.age * 11 + p.phase);
          if (Math.random() < 0.0028) {
            this.sparks.push({
              x: p.x,
              y: p.y,
              vx: (Math.random() - 0.5) * 18,
              vy: 14 + Math.random() * 26,
              drag: 0.96,
              gravity: 48,
              color: p.color,
              size: 1.25,
              alpha: 0.75,
              decay: 1.15,
              phase: Math.random() * 6,
              trail: []
            });
          }
        } else {
          const fallAge = b.age - (b.holdEnd + p.releaseDelay);
          p.vy += 64 * dt;
          p.vx *= Math.pow(0.985, dt * 60);
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.alpha = Math.max(0, 1 - fallAge / 1.35);
        }
      }

      if (b.age >= b.maxAge) {
        this.textBursts.splice(i, 1);
      }
    }

    // Destellos de explosión
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.alpha -= f.decay * dt;
      f.radius += 110 * dt;
      if (f.alpha <= 0) this.flashes.splice(i, 1);
    }
  }

  private render(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || this.width <= 0 || this.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Estrellas titilantes en el cielo nocturno
    for (const s of this.stars) {
      const a = 0.22 + 0.65 * (0.5 + 0.5 * Math.sin(this.elapsed * s.speed + s.phase));
      ctx.fillStyle = `rgba(255, 250, 235, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.nx * this.width, s.ny * this.height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'lighter';

    // 2. Destellos suaves de explosión
    for (const f of this.flashes) {
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
      g.addColorStop(0, `rgba(255, 255, 255, ${(f.alpha * 0.85).toFixed(3)})`);
      g.addColorStop(0.4, this.hexWithAlpha(f.color, f.alpha * 0.45));
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Cohetes subiendo con estela luminosa
    for (const r of this.rockets) {
      if (r.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(r.trail[0].x, r.trail[0].y);
        for (let i = 1; i < r.trail.length; i++) ctx.lineTo(r.trail[i].x, r.trail[i].y);
        ctx.strokeStyle = this.hexWithAlpha(r.color, 0.72);
        ctx.lineWidth = r.kind === 'text' ? 2.6 : 2;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.kind === 'text' ? 3.2 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Chispas de fuegos artificiales clásicos
    for (const s of this.sparks) {
      const flicker = 0.75 + 0.25 * Math.sin(this.elapsed * 22 + s.phase);
      const a = Math.max(0, Math.min(1, s.alpha * flicker));
      if (s.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(s.trail[0].x, s.trail[0].y);
        for (let i = 1; i < s.trail.length; i++) ctx.lineTo(s.trail[i].x, s.trail[i].y);
        ctx.strokeStyle = this.hexWithAlpha(s.color, a * 0.65);
        ctx.lineWidth = s.size * 0.9;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.fillStyle = this.hexWithAlpha(s.color, a);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
      if (a > 0.45) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(a * 0.65).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Fuegos artificiales que forman oraciones ("¡Feliz Cumpleaños!", "Te quiero mucho Pao Margarita")
    for (const b of this.textBursts) {
      // Halo luminoso sutil del texto durante el sostenimiento para lectura perfecta
      if (b.age > 0.35 && b.age < b.holdEnd + 0.5) {
        const fadeIn = Math.min(1, (b.age - 0.35) / 0.45);
        const fadeOut = b.age > b.holdEnd - 0.35 ? Math.max(0, 1 - (b.age - (b.holdEnd - 0.35)) / 0.85) : 1;
        const glowAlpha = fadeIn * fadeOut * 0.34;
        if (glowAlpha > 0.01) {
          ctx.save();
          ctx.font = `900 ${b.fontSize}px "Segoe UI", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = b.glow;
          ctx.shadowBlur = 22;
          ctx.fillStyle = `rgba(255, 250, 235, ${glowAlpha.toFixed(3)})`;
          const totalH = (b.lines.length - 1) * b.lineHeight;
          b.lines.forEach((line, idx) => {
            ctx.fillText(line, b.cx, b.cy - totalH / 2 + idx * b.lineHeight);
          });
          ctx.restore();
        }
      }

      const blooming = b.age < 0.65;
      for (const p of b.sparks) {
        if (p.alpha <= 0.01) continue;
        if (blooming) {
          ctx.beginPath();
          ctx.moveTo(p.px, p.py);
          ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = this.hexWithAlpha(p.color, p.alpha * 0.55);
          ctx.lineWidth = p.size * 0.85;
          ctx.stroke();
        }
        ctx.fillStyle = this.hexWithAlpha(p.color, p.alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        if (p.alpha > 0.55) {
          ctx.fillStyle = `rgba(255, 255, 255, ${(p.alpha * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  private launchAmbientRocket(nx?: number, ny?: number): void {
    if (this.width <= 0 || this.height <= 0) return;
    let tx: number;
    let ty: number;

    if (nx !== undefined && ny !== undefined) {
      tx = nx * this.width;
      ty = ny * this.height;
    } else if (this.width >= 760 && Math.random() < 0.68) {
      // Laterales abiertos a izquierda y derecha de la foto gigante
      const leftSide = Math.random() < 0.5;
      tx = leftSide ? this.width * (0.06 + Math.random() * 0.19) : this.width * (0.75 + Math.random() * 0.19);
      ty = this.height * (0.14 + Math.random() * 0.44);
    } else {
      // Cielo superior (esquinas izquierda y derecha para no estorbar al texto central)
      const leftCorner = Math.random() < 0.5;
      tx = leftCorner ? this.width * (0.08 + Math.random() * 0.24) : this.width * (0.68 + Math.random() * 0.24);
      ty = 18 + Math.random() * Math.max(36, this.skyHeight - 36);
    }

    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    this.rockets.push({
      startX: tx + (Math.random() - 0.5) * 90,
      startY: this.height + 10,
      x: tx,
      y: this.height + 10,
      tx,
      ty,
      t: 0,
      dur: 0.55 + Math.random() * 0.3,
      color: palette[0],
      trail: [],
      kind: 'normal'
    });
  }

  private launchTextRocket(): void {
    if (this.width <= 0) return;
    const payload = TEXT_MESSAGES[this.textIndex % TEXT_MESSAGES.length];
    this.textIndex++;

    const cx = this.width * 0.5;
    const cy = Math.max(48, this.skyHeight * 0.52);

    this.rockets.push({
      startX: cx + (Math.random() - 0.5) * 80,
      startY: this.height + 12,
      x: cx,
      y: this.height + 12,
      tx: cx,
      ty: cy,
      t: 0,
      dur: 0.68,
      color: '#fde047',
      trail: [],
      kind: 'text',
      textPayload: payload
    });
  }

  private explodeNormal(x: number, y: number, style: 'peony' | 'ring' | 'willow' | 'heart'): void {
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    this.flashes.push({ x, y, radius: 18, color: palette[0], alpha: 0.9, decay: 2.8 });

    if (style === 'heart') {
      const count = 56;
      const scale = Math.min(this.width, 900) * 0.0082 + 2.8;
      for (let i = 0; i < count; i++) {
        const t = (i / count) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        this.sparks.push({
          x,
          y,
          vx: hx * scale * (0.94 + Math.random() * 0.12),
          vy: hy * scale * (0.94 + Math.random() * 0.12),
          drag: 0.94,
          gravity: 34,
          color: i % 3 === 0 ? '#fde047' : '#f472b6',
          size: 2.1,
          alpha: 1,
          decay: 0.58 + Math.random() * 0.2,
          phase: Math.random() * 6,
          trail: []
        });
      }
      return;
    }

    const count = style === 'willow' ? 48 : 58;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      let speed = 85 + Math.random() * 140;
      if (style === 'ring') speed = i % 2 === 0 ? 155 : 88;
      if (style === 'willow') speed = 60 + Math.random() * 95;

      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        drag: style === 'willow' ? 0.96 : 0.945,
        gravity: style === 'willow' ? 92 : 52,
        color: style === 'willow' ? (i % 4 === 0 ? '#fff7cc' : '#fde047') : palette[i % palette.length],
        size: style === 'willow' ? 1.8 : 1.7 + Math.random() * 1.1,
        alpha: 1,
        decay: style === 'willow' ? 0.45 + Math.random() * 0.2 : 0.62 + Math.random() * 0.3,
        phase: Math.random() * 6,
        trail: []
      });
    }
  }

  private explodeText(cx: number, cy: number, payload: TextPayload): void {
    this.sound.firework(true);
    this.flashes.push({ x: cx, y: cy, radius: 34, color: payload.glow, alpha: 1, decay: 2.4 });

    // Anillo festivo periférico para acentuar el estallido
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2;
      const speed = 130 + Math.random() * 85;
      this.sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        drag: 0.94,
        gravity: 48,
        color: payload.palette[i % payload.palette.length],
        size: 1.9,
        alpha: 0.92,
        decay: 0.85 + Math.random() * 0.3,
        phase: Math.random() * 6,
        trail: []
      });
    }

    // Divide en 2 líneas en pantallas angostas para que las letras sigan siendo grandes y nítidas
    const lines =
      this.width < 500 && payload.lines.length === 1 && payload.lines[0].includes(' ')
        ? payload.lines[0].split(' ')
        : payload.lines;

    const skyW = Math.max(240, this.width - 32);
    const skyH = Math.max(82, this.skyHeight - 10);

    if (!this.offscreen) this.offscreen = document.createElement('canvas');
    const off = this.offscreen;
    off.width = Math.round(skyW);
    off.height = Math.round(skyH);
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!octx) return;

    let fontSize = Math.min(skyH * (lines.length === 1 ? 0.52 : 0.39), 58);
    octx.font = `900 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
    const maxLineW = Math.max(...lines.map((l) => octx.measureText(l).width));
    if (maxLineW > skyW * 0.88) {
      fontSize = Math.max(18, Math.floor(fontSize * ((skyW * 0.88) / maxLineW)));
    }
    const lineHeight = fontSize * 1.14;

    octx.clearRect(0, 0, off.width, off.height);
    octx.font = `900 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillStyle = '#ffffff';

    const totalH = (lines.length - 1) * lineHeight;
    lines.forEach((line, idx) => {
      octx.fillText(line, off.width / 2, off.height / 2 - totalH / 2 + idx * lineHeight);
    });

    const data = octx.getImageData(0, 0, off.width, off.height).data;
    let step = Math.max(2, Math.round(fontSize / 14));
    let points: { x: number; y: number }[] = [];

    for (let attempt = 0; attempt < 5; attempt++) {
      points = [];
      for (let py = 0; py < off.height; py += step) {
        for (let px = 0; px < off.width; px += step) {
          if (data[(py * off.width + px) * 4 + 3] > 115) {
            points.push({ x: px, y: py });
          }
        }
      }
      if (points.length <= 920) break;
      step++;
    }

    const offsetX = cx - off.width / 2;
    const offsetY = cy - off.height / 2;

    const sparks: TextSpark[] = points.map((pt) => {
      const colorIdx = Math.floor((pt.x / Math.max(1, off.width)) * payload.palette.length) % payload.palette.length;
      const color = Math.random() < 0.18 ? '#ffffff' : payload.palette[colorIdx];
      return {
        sx: cx,
        sy: cy,
        tx: offsetX + pt.x,
        ty: offsetY + pt.y,
        x: cx,
        y: cy,
        px: cx,
        py: cy,
        vx: (Math.random() - 0.5) * 32,
        vy: -8 + Math.random() * 24,
        color,
        size: fontSize > 36 ? 1.85 + Math.random() * 0.7 : 1.45 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        releaseDelay: Math.random() * 0.42,
        alpha: 0
      };
    });

    const holdEnd = lines.length > 1 ? 3.5 : 3.1;
    this.textBursts.push({
      cx,
      cy,
      age: 0,
      holdEnd,
      maxAge: holdEnd + 1.55,
      lines,
      fontSize,
      lineHeight,
      glow: payload.glow,
      sparks
    });
  }

  private hexWithAlpha(hex: string, alpha: number): string {
    const a = Math.max(0, Math.min(1, alpha));
    if (!hex.startsWith('#') || hex.length !== 7) return `rgba(255,255,255,${a.toFixed(3)})`;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  }
}
