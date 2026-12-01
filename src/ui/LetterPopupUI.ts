import { AudioManager } from '../game/Audio';
import type { VoiceManager } from '../game/VoiceManager';

const LETTER_SECTIONS: ReadonlyArray<string> = [
  'Dear Grinch,\n\nI know what you intend to do this Christmas.',
  'You may take the presents.\nYou may silence the bells.\nYou may even steal the star.',
  'But I wonder...\n\nCan you steal what lives within their hearts?',
  "Perhaps this winter, you'll discover that Christmas was never yours to take.\n\nSome things can only be found when you stop looking for them.",
  "Good luck, Grinch.\n\nYou'll need it."
];

export class LetterPopupUI {
  private readonly modal: HTMLElement;
  private readonly card: HTMLElement;
  private readonly envelopeStage: HTMLElement;
  private readonly readBtn: HTMLButtonElement;
  private readonly sheet: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly continueBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly audio: AudioManager;
  private readonly voice?: VoiceManager;

  private openState = false;
  private sectionIndex = 0;
  private typingTimer?: number;
  private unfoldTimer?: number;
  private closeTimer?: number;
  private isTyping = false;
  private committedText = '';
  private currentSectionText = '';
  private resolveOpen?: () => void;

  constructor(audio: AudioManager, voice?: VoiceManager) {
    this.audio = audio;
    this.voice = voice;
    this.modal = document.querySelector<HTMLElement>('#letter-intro-modal')!;
    this.card = this.modal.querySelector<HTMLElement>('.letter-popup-card')!;
    this.envelopeStage = document.querySelector<HTMLElement>('#letter-envelope-stage')!;
    this.readBtn = document.querySelector<HTMLButtonElement>('#letter-read-btn')!;
    this.sheet = document.querySelector<HTMLElement>('#letter-parchment-sheet')!;
    this.bodyEl = document.querySelector<HTMLElement>('#letter-parchment-body')!;
    this.continueBtn = document.querySelector<HTMLButtonElement>('#letter-continue-btn')!;
    this.closeBtn = document.querySelector<HTMLButtonElement>('#letter-close-btn')!;

    this.readBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.handleReadLetter();
    });
    this.continueBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.handleContinue();
    });
    this.closeBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.handleClose();
    });
    // Prevent clicks inside the modal from triggering pointer lock in main.ts
    this.modal.addEventListener('click', e => e.stopPropagation());
  }

  isOpen(): boolean {
    return this.openState;
  }

  /** Shows the letter introduction popup and resolves when the player finishes reading and closes it. */
  show(): Promise<void> {
    this.forceClose();
    this.openState = true;
    this.sectionIndex = 0;
    this.committedText = '';
    this.currentSectionText = '';
    this.isTyping = false;
    this.card.dataset.mode = 'intro';
    this.envelopeStage.classList.remove('unfolding');
    this.readBtn.disabled = false;
    this.bodyEl.textContent = '';
    this.continueBtn.hidden = false;
    this.closeBtn.hidden = true;
    this.modal.classList.remove('closing');
    this.modal.setAttribute('aria-hidden', 'false');
    // Force layout before adding .open for clean scale/fade animation
    void this.modal.offsetWidth;
    this.modal.classList.add('open');

    return new Promise<void>(resolve => {
      this.resolveOpen = resolve;
    });
  }

  /** Immediately closes and cleans up all timers (used on game reset / save load). */
  forceClose() {
    clearInterval(this.typingTimer);
    clearTimeout(this.unfoldTimer);
    clearTimeout(this.closeTimer);
    this.typingTimer = undefined;
    this.unfoldTimer = undefined;
    this.closeTimer = undefined;
    this.isTyping = false;
    this.openState = false;
    this.voice?.stop(0.32);
    this.modal.classList.remove('open', 'closing');
    this.modal.setAttribute('aria-hidden', 'true');
    const res = this.resolveOpen;
    this.resolveOpen = undefined;
    res?.();
  }

  private handleReadLetter() {
    if (!this.openState || this.readBtn.disabled) return;
    this.readBtn.disabled = true;
    this.audio.playIntroPaperFold();
    this.envelopeStage.classList.add('unfolding');

    this.unfoldTimer = window.setTimeout(() => {
      if (!this.openState) return;
      this.card.dataset.mode = 'reading';
      this.startTypingSection(0);
    }, 460);
  }

  private startTypingSection(index: number) {
    clearInterval(this.typingTimer);
    this.sectionIndex = index;
    this.currentSectionText = LETTER_SECTIONS[index] ?? '';
    this.isTyping = true;
    let charPos = 0;
    const prefix = this.committedText ? `${this.committedText}\n\n` : '';
    this.voice?.speak({
      speaker: 'Elfie',
      text: this.currentSectionText.replace(/\n+/g, ' '),
      voiceId: `elfie_popup_${String(index + 1).padStart(2, '0')}`
    });

    this.typingTimer = window.setInterval(() => {
      if (!this.openState) {
        clearInterval(this.typingTimer);
        return;
      }
      charPos += 1;
      this.bodyEl.textContent = prefix + this.currentSectionText.slice(0, charPos);
      this.sheet.scrollTop = this.sheet.scrollHeight;
      if (charPos >= this.currentSectionText.length) {
        this.finishCurrentSection();
      }
    }, 26);
  }

  private finishCurrentSection() {
    clearInterval(this.typingTimer);
    this.typingTimer = undefined;
    this.isTyping = false;
    const prefix = this.committedText ? `${this.committedText}\n\n` : '';
    this.committedText = prefix + this.currentSectionText;
    this.bodyEl.textContent = this.committedText;
    this.sheet.scrollTop = this.sheet.scrollHeight;

    if (this.sectionIndex >= LETTER_SECTIONS.length - 1) {
      this.continueBtn.hidden = true;
      this.closeBtn.hidden = false;
    } else {
      this.continueBtn.hidden = false;
      this.closeBtn.hidden = true;
    }
  }

  private handleContinue() {
    if (!this.openState) return;
    this.audio.playTitleButtonClick();
    if (this.isTyping) {
      this.finishCurrentSection();
      return;
    }
    if (this.sectionIndex < LETTER_SECTIONS.length - 1) {
      this.startTypingSection(this.sectionIndex + 1);
    }
  }

  private handleClose() {
    if (!this.openState || this.modal.classList.contains('closing')) return;
    this.voice?.stop(0.38);
    this.audio.playIntroPaperFold();
    this.modal.classList.add('closing');
    this.modal.classList.remove('open');
    this.closeTimer = window.setTimeout(() => {
      this.forceClose();
    }, 360);
  }
}
