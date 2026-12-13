import { Component, HostListener, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import { OrbitPhotoItem } from '../photos';
import { SoundService } from '../sound/sound.service';

/**
 * Modal de recuerdo para las fotos que orbitan en /fiesta:
 * muestra la foto completa enmarcada en un tubo metálico 3D
 * junto a un pequeño letrero con un cumplido personalizado.
 */
@Component({
  selector: 'app-photo-modal',
  templateUrl: './photo-modal.html',
  host: { class: 'contents' }
})
export class PhotoModal implements OnDestroy {
  protected readonly sound = inject(SoundService);

  readonly items = input.required<readonly OrbitPhotoItem[]>();
  readonly index = input.required<number>();

  readonly indexChange = output<number>();
  readonly closed = output<void>();

  protected readonly current = computed(() => {
    const list = this.items();
    const idx = ((this.index() % list.length) + list.length) % list.length;
    return list[idx];
  });

  protected readonly closing = signal(false);
  protected readonly valveSpin = signal(false);
  protected readonly failed = signal<ReadonlySet<string>>(new Set());

  /** Estrellitas decorativas alrededor del modal. */
  protected readonly stars = [
    { x: 7, y: 14, sz: '1rem', dur: 2.2, dl: -0.4 },
    { x: 15, y: 72, sz: '0.85rem', dur: 2.8, dl: -1.2 },
    { x: 91, y: 18, sz: '1.1rem', dur: 2.5, dl: -0.9 },
    { x: 86, y: 76, sz: '0.9rem', dur: 3.0, dl: -1.7 },
    { x: 11, y: 42, sz: '0.75rem', dur: 2.1, dl: -2.0 },
    { x: 93, y: 48, sz: '0.8rem', dur: 2.6, dl: -0.5 }
  ];

  private readonly timers: ReturnType<typeof setTimeout>[] = [];

  ngOnDestroy(): void {
    this.timers.forEach(clearTimeout);
  }

  protected prev(): void {
    const len = this.items().length;
    if (len <= 1) return;
    this.sound.bloop();
    this.indexChange.emit((this.index() - 1 + len) % len);
  }

  protected next(): void {
    const len = this.items().length;
    if (len <= 1) return;
    this.sound.bloop();
    this.indexChange.emit((this.index() + 1) % len);
  }

  protected spinValve(): void {
    this.valveSpin.set(true);
    this.sound.sparkle();
    this.timers.push(setTimeout(() => this.valveSpin.set(false), 650));
  }

  protected markFailed(src: string): void {
    this.failed.update((s) => new Set(s).add(src));
  }

  @HostListener('document:keydown.arrowleft')
  protected onLeft(): void {
    this.prev();
  }

  @HostListener('document:keydown.arrowright')
  protected onRight(): void {
    this.next();
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    if (this.closing()) return;
    this.closing.set(true);
    this.sound.pop();
    this.timers.push(setTimeout(() => this.closed.emit(), 240));
  }
}
