import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Decor } from '../decor/decor';
import { HintModal } from '../hint/hint-modal';
import { LETTER_PHOTOS } from '../photos';
import { SoundToggle } from '../sound/sound-toggle';
import { SoundService } from '../sound/sound.service';
import { DEDICATION } from './dedication';

type BlockKind = 'title' | 'paragraph' | 'signature';

interface LetterBlock {
  kind: BlockKind;
  text: string;
  chars: string[];
  start: number;
  end: number;
}

interface VisibleBlock {
  kind: BlockKind;
  text: string;
  active: boolean;
}

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter('es', { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function buildLetterBlocks(): LetterBlock[] {
  const raw: { kind: BlockKind; text: string }[] = [];
  const title = DEDICATION.to.trim();
  if (title) raw.push({ kind: 'title', text: title });

  const paragraphs = DEDICATION.body
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean);

  for (const text of paragraphs) {
    raw.push({ kind: 'paragraph', text });
  }

  const from = DEDICATION.from.trim();
  if (from) raw.push({ kind: 'signature', text: from });

  let offset = 0;
  return raw.map((item) => {
    const chars = splitGraphemes(item.text);
    const start = offset;
    offset += chars.length;
    return { ...item, chars, start, end: offset };
  });
}

@Component({
  selector: 'app-letter',
  imports: [RouterLink, SoundToggle, Decor, HintModal],
  templateUrl: './letter.html',
  host: { class: 'block' }
})
export class Letter implements OnInit, OnDestroy {
  protected readonly sound = inject(SoundService);
  protected readonly dedication = DEDICATION;

  protected readonly blocks: readonly LetterBlock[] = buildLetterBlocks();
  private readonly totalChars = this.blocks.at(-1)?.end ?? 0;

  protected readonly envelopeOpen = signal(false);
  protected readonly typingStarted = signal(false);
  protected readonly done = signal(false);
  private readonly typedCount = signal(0);

  /** Bloques visibles conforme avanza el efecto máquina de escribir. */
  protected readonly visibleBlocks = computed<VisibleBlock[]>(() => {
    const count = this.typedCount();
    const started = this.typingStarted();
    const finished = this.done();
    const result: VisibleBlock[] = [];

    for (let idx = 0; idx < this.blocks.length; idx++) {
      const b = this.blocks[idx];
      if (count <= b.start) {
        if (idx === 0 && (started || count === 0)) {
          result.push({ kind: b.kind, text: '', active: !finished });
        }
        break;
      }
      const sliceEnd = Math.min(b.chars.length, count - b.start);
      const text = b.chars.slice(0, sliceEnd).join('');
      const isLastVisible = count <= b.end || idx === this.blocks.length - 1;
      result.push({ kind: b.kind, text, active: !finished && isLastVisible });
    }
    return result;
  });

  /** El botón "ya te vas" hace un berrinche mientras suena el trombón triste. */
  protected readonly leaving = signal(false);
  /** Ventana con Tubo y la pista del regalo. */
  protected readonly showHint = signal(false);

  private readonly cursorEl = viewChild<ElementRef<HTMLElement>>('cursor');

  /**
   * Fotos dispersas alrededor de la carta (ver photos.ts)
   * (left/right calculados según el margen lateral disponible, top en %,
   * rot = giro, scale = tamaño relativo, delay = retraso de aparición).
   */
  protected readonly frames = [
    { side: 'left' as const, inset: 0.1, top: '6%', rot: '-7deg', scale: 1.02, delay: '1.0s', emoji: '🎈' },
    { side: 'left' as const, inset: 0.72, top: '24.5%', rot: '5deg', scale: 0.96, delay: '1.2s', emoji: '🎁' },
    { side: 'left' as const, inset: 0.14, top: '43%', rot: '-4deg', scale: 1.04, delay: '1.4s', emoji: '🥳' },
    { side: 'left' as const, inset: 0.75, top: '61.5%', rot: '7deg', scale: 0.96, delay: '1.6s', emoji: '🍰' },
    { side: 'left' as const, inset: 0.16, top: '80%', rot: '-8deg', scale: 1.0, delay: '1.8s', emoji: '🎉' },
    { side: 'right' as const, inset: 0.14, top: '5%', rot: '6deg', scale: 0.98, delay: '1.1s', emoji: '🎂' },
    { side: 'right' as const, inset: 0.72, top: '23.5%', rot: '-5deg', scale: 1.04, delay: '1.3s', emoji: '✨' },
    { side: 'right' as const, inset: 0.1, top: '42%', rot: '7deg', scale: 0.96, delay: '1.5s', emoji: '🎊' },
    { side: 'right' as const, inset: 0.7, top: '60.5%', rot: '-7deg', scale: 1.02, delay: '1.7s', emoji: '🎈' },
    { side: 'right' as const, inset: 0.16, top: '79%', rot: '5deg', scale: 0.98, delay: '1.9s', emoji: '🎁' }
  ].map((f, i) => {
    const offset = `calc(14px + max(0px, 50vw - 368px - var(--w)) * ${f.inset})`;
    return {
      ...f,
      left: f.side === 'left' ? offset : null,
      right: f.side === 'right' ? offset : null,
      src: LETTER_PHOTOS[i]
    };
  });

  /**
   * Frases de los globos que suben desde abajo.
   * ✏️ EDITA O AGREGA MÁS FRASES AQUÍ: los colores, posiciones y tiempos se asignan automáticamente.
   */
  private readonly balloonPhrases: readonly string[] = [
    'Que es una pendejada!',
    '¿Como asi? 🍰',
    'Mi nombre es Paola, no paula',
    'Que me cae mal la gente sapa 🐸',
    'Mmm Pollo spicy 🤤',
    'Yo hablo si me hablan 💅🏽',
    '¡Feliz Cumpleaños, Pao Margarita! ✨',
    'No me pasa nada 🫩',
    'Nunca decis nada 😡',
    '¿Que recibo? 😳',
    'Ya me caiste mal',
    'ah?',
    'Mi favorito arroz con pollo 🤤',
    '¡Yo seguire adelante!',
    // ✏️ Nuevos globos: cambia o agrega aquí todas las frases que quieras
    'Soy pobre 💵 😢',
    'Ya te vas? 😭',
    'Es que solo yo veo que estas raro 😡',
    'Se me va caer la pierna 😢',
    'O sea no te salio del corazon? 😡',
    'A mi me alimentan 🤩',
    'Soy una modelo 😶‍🌫️🫢',
    'Brillas con luz propia 🌟',
    '¡A disfrutar tu día, Pao! 🎈',
    'Te quiero un montón 💕✨'
  ];

  /** Globos generados a partir de `balloonPhrases` distribuidos en ambos lados de la carta. */
  protected readonly balloons = (() => {
    const colors = [
      '#ef4444',
      '#f59e0b',
      '#10b981',
      '#3b82f6',
      '#ec4899',
      '#8b5cf6',
      '#14b8a6',
      '#f97316',
      '#e11d48',
      '#06b6d4',
      '#d946ef',
      '#eab308',
      '#6366f1',
      '#84cc16'
    ];
    const leftLanes = [2, 12, 6, 16, 4, 14, 9, 18];
    const rightLanes = [80, 90, 76, 86, 93, 78, 88, 83];
    const scales = [1.08, 1.0, 1.12, 0.98, 1.05, 1.1, 0.96, 1.02];
    const durs = [18, 21, 17, 22, 19, 20, 16, 23];

    return this.balloonPhrases.map((text, i) => {
      const isLeft = i % 2 === 0;
      const laneIdx = Math.floor(i / 2);
      const xs = isLeft ? leftLanes[laneIdx % leftLanes.length] : rightLanes[laneIdx % rightLanes.length];
      const x = 4 + ((i * 19) % 88);
      return {
        text,
        color: colors[i % colors.length],
        x,
        xs,
        s: scales[i % scales.length],
        dur: durs[i % durs.length],
        delay: +(0.6 + i * 1.05).toFixed(2)
      };
    });
  })();

  protected readonly failed = signal<ReadonlySet<string>>(new Set());

  protected markFailed(src: string): void {
    this.failed.update((s) => new Set(s).add(src));
  }

  private readonly timers: ReturnType<typeof setTimeout>[] = [];
  private typingTimer?: ReturnType<typeof setTimeout>;
  private lastCursorDocBottom = 0;

  ngOnInit(): void {
    // La música se vuelve suave (caja de música) mientras se lee la carta.
    this.sound.setMood('tender');
    // 1) se abre el sobre, 2) sale la carta, 3) se escribe el texto
    this.timers.push(
      setTimeout(() => {
        this.envelopeOpen.set(true);
        this.sound.whoosh();
        this.sound.paper();
      }, 200)
    );
    this.timers.push(setTimeout(() => this.sound.sparkle(), 800));
    this.timers.push(setTimeout(() => this.startTyping(), 1800));
  }

  ngOnDestroy(): void {
    this.timers.forEach(clearTimeout);
    clearTimeout(this.typingTimer);
    this.sound.setMood('party');
  }

  /** "Ya te vas": trombón triste y, enseguida, aparece Tubo con la pista del regalo. */
  protected leave(): void {
    if (this.leaving() || this.showHint()) return;
    this.leaving.set(true);
    this.sound.sadTrombone();
    this.sound.drumroll(0.9);
    this.timers.push(
      setTimeout(() => {
        this.leaving.set(false);
        this.sound.setMood('secret');
        this.showHint.set(true);
      }, 1000)
    );
  }

  protected closeHint(): void {
    this.showHint.set(false);
    this.sound.setMood('tender');
  }

  /** Un clic en la carta muestra todo el texto de inmediato. */
  protected skip(): void {
    if (this.done()) return;
    clearTimeout(this.typingTimer);
    this.typingStarted.set(true);
    this.typedCount.set(this.totalChars);
    this.finish();
  }

  private finish(): void {
    this.done.set(true);
    this.sound.tada();
    // El botón aparece con un "pling" un momento después de la fanfarria.
    this.timers.push(setTimeout(() => this.sound.chime(), 700));
  }

  private startTyping(): void {
    this.typingStarted.set(true);
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.skip();
      return;
    }
    this.stepTyping();
  }

  private stepTyping(): void {
    const next = this.typedCount() + 1;
    this.typedCount.set(next);

    const block = this.blocks.find((b) => next > b.start && next <= b.end);
    const char = block ? block.chars[next - block.start - 1] : '';
    const blockEnded = block ? next === block.end : false;

    if (char.trim()) this.sound.tick();
    this.followReadingCursor();

    if (next >= this.totalChars) {
      this.finish();
      return;
    }

    let delay = 38;
    if (blockEnded) {
      delay = 420;
    } else if (char === '.' || char === '!' || char === '?') {
      delay = 220;
    } else if (char === ',' || char === ';' || char === ':') {
      delay = 110;
    }

    this.typingTimer = setTimeout(() => this.stepTyping(), delay);
  }

  /** Acompaña suavemente la lectura si la línea actual se acerca al borde inferior. */
  private followReadingCursor(): void {
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
    requestAnimationFrame(() => {
      if (this.done()) return;
      const el = this.cursorEl()?.nativeElement;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const docBottom = Math.round(rect.bottom + window.scrollY);
      if (docBottom <= this.lastCursorDocBottom + 8) return;
      this.lastCursorDocBottom = docBottom;

      const vh = window.innerHeight;
      if (rect.bottom > vh - 110 && rect.bottom < vh + 130) {
        window.scrollBy({
          top: rect.bottom - (vh - 150),
          behavior: 'smooth'
        });
      }
    });
  }
}
