import { Component, inject } from '@angular/core';
import { SoundService } from './sound.service';

@Component({
  selector: 'app-sound-toggle',
  template: `
    <div
      class="fixed top-[calc(0.75rem_+_env(safe-area-inset-top))] right-[calc(0.75rem_+_env(safe-area-inset-right))] z-20 flex gap-2"
    >
      <button
        type="button"
        class="h-[2.8rem] w-[2.8rem] cursor-pointer rounded-full border-2 border-solid border-[#fde047]/55 bg-[#150834]/65 text-[1.3rem] shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-[8px] [transition:transform_0.2s,background-color_0.2s,border-color_0.2s] hover:border-[#fde047] hover:bg-[#2f1564]/80 [&:hover]:[transform:scale(1.12)]"
        (click)="sound.toggleMusic()"
        [attr.aria-pressed]="sound.musicEnabled()"
        [attr.aria-label]="sound.musicEnabled() ? 'Silenciar música' : 'Activar música'"
        [title]="sound.musicEnabled() ? 'Música: activada' : 'Música: desactivada'"
      >
        {{ sound.musicEnabled() ? '🎵' : '🔕' }}
      </button>
      <button
        type="button"
        class="h-[2.8rem] w-[2.8rem] cursor-pointer rounded-full border-2 border-solid border-[#fde047]/55 bg-[#150834]/65 text-[1.3rem] shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-[8px] [transition:transform_0.2s,background-color_0.2s,border-color_0.2s] hover:border-[#fde047] hover:bg-[#2f1564]/80 [&:hover]:[transform:scale(1.12)]"
        (click)="sound.toggle()"
        [attr.aria-pressed]="sound.enabled()"
        [attr.aria-label]="sound.enabled() ? 'Silenciar efectos' : 'Activar efectos'"
        [title]="sound.enabled() ? 'Efectos: activados' : 'Efectos: desactivados'"
      >
        {{ sound.enabled() ? '🔊' : '🔇' }}
      </button>
    </div>
  `
})
export class SoundToggle {
  protected readonly sound = inject(SoundService);
}
