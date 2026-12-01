import type { VoiceManager } from '../game/VoiceManager';

export type ChoiceTone = 'kind' | 'vague' | 'bitter';

export interface DialogueChoiceOption {
  text: string;
  tone: ChoiceTone;
  next: string;
}

export interface DialogueChoiceNode {
  id: string;
  speaker: string;
  expression?: string;
  line: string;
  options: DialogueChoiceOption[];
}

/**
 * Reusable numbered dialogue choice UI.
 * Displays speaker line + 2-3 numbered option buttons selectable via keys 1-3 or mouse click.
 * Releases pointer lock while open, blocks hold-E skipping, and NEVER exposes `tone` to players
 * (unless the F3 debug tone-print flag is toggled on).
 */
export class DialogueChoices {
  private readonly root: HTMLElement;
  private readonly speakerEl: HTMLElement;
  private readonly lineEl: HTMLElement;
  private readonly optionsEl: HTMLElement;
  private active = false;
  private activeOptions: DialogueChoiceOption[] = [];
  private resolver: ((choice: DialogueChoiceOption) => void) | null = null;
  private debugPrintTone = false;

  constructor(private readonly voice?: VoiceManager) {
    this.root = document.querySelector<HTMLElement>('#choice-box')!;
    this.speakerEl = this.root.querySelector<HTMLElement>('.choice-speaker')!;
    this.lineEl = this.root.querySelector<HTMLElement>('.choice-line')!;
    this.optionsEl = this.root.querySelector<HTMLElement>('.choice-options')!;

    addEventListener('keydown', e => {
      if (!this.active) return;
      // Choices cannot be skipped with E!
      if (e.code === 'KeyE') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        e.preventDefault();
        this.pick(0);
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        e.preventDefault();
        this.pick(1);
      } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
        e.preventDefault();
        this.pick(2);
      }
    }, true);
  }

  isOpen(): boolean {
    return this.active;
  }

  setDebugPrintTone(enabled: boolean) {
    this.debugPrintTone = enabled;
  }

  getDebugPrintTone(): boolean {
    return this.debugPrintTone;
  }

  /** Shows a single choice node and resolves with the chosen option. */
  prompt(node: DialogueChoiceNode): Promise<DialogueChoiceOption> {
    this.active = true;
    this.activeOptions = node.options;
    this.speakerEl.textContent = node.speaker;
    this.lineEl.textContent = node.line;
    this.optionsEl.innerHTML = '';
    this.voice?.speak({ speaker: node.speaker, text: node.line });

    // Release pointer lock so the player can click comfortably with a visible cursor
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    return new Promise<DialogueChoiceOption>(resolve => {
      this.resolver = resolve;

      node.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        btn.tabIndex = 0;

        const num = document.createElement('span');
        num.className = 'choice-num';
        num.textContent = String(idx + 1);

        const label = document.createElement('span');
        label.className = 'choice-text';
        label.textContent = this.debugPrintTone ? `${opt.text} [${opt.tone}]` : opt.text;

        btn.append(num, label);
        btn.addEventListener('click', e => {
          e.stopPropagation();
          this.pick(idx);
        });
        this.optionsEl.appendChild(btn);
      });

      this.root.classList.add('visible');
      const firstBtn = this.optionsEl.querySelector<HTMLButtonElement>('button');
      firstBtn?.focus();
    });
  }

  private pick(index: number) {
    if (!this.active || index < 0 || index >= this.activeOptions.length) return;
    const chosen = this.activeOptions[index];
    const res = this.resolver;
    this.close();
    res?.(chosen);
  }

  close() {
    this.active = false;
    this.activeOptions = [];
    this.resolver = null;
    this.voice?.stop(0.22);
    this.root.classList.remove('visible');
    this.optionsEl.innerHTML = '';
  }
}

