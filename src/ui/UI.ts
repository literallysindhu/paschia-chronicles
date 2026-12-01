import type { VoiceEmotion, VoiceManager } from '../game/VoiceManager';

export interface DialogueLine {
  speaker?: string;
  text: string;
  thought?: boolean;
  emotion?: VoiceEmotion;
  voiceId?: string;
  audioUrl?: string;
}

export class UI {
  menu = document.querySelector<HTMLElement>('#menu')!;
  menuText = this.menu.querySelector('section')!;
  menuTitle = this.menu.querySelector('h1')!;
  menuTagline = this.menu.querySelector<HTMLElement>('.tagline')!;
  menuActions = this.menu.querySelector<HTMLElement>('.menu-actions')!;
  prompt = document.querySelector<HTMLElement>('#prompt')!;
  controlsHint = document.querySelector<HTMLElement>('#controls-hint')!;
  treeHint = document.querySelector<HTMLElement>('#tree-hint')!;
  dialogue = document.querySelector<HTMLElement>('#dialogue')!;
  dialogueSpeaker = this.dialogue.querySelector<HTMLElement>('.speaker')!;
  dialogueText = this.dialogue.querySelector('p')!;
  golden = document.querySelector<HTMLElement>('#golden')!;
  fade = document.querySelector<HTMLElement>('#fade')!;

  typeTimer?: number;
  closeDialogue?: () => void;
  private fullText = '';
  private typing = false;
  private openedAt = 0;
  private lastClosedAt = 0;
  private controlsTimer?: number;
  private dialogueActive = false;
  private activePriority: 'gameplay' | 'cutscene' = 'gameplay';
  private activeTextKey = '';
  private pendingResolve?: () => void;
  private ambientTimer?: number;
  private lastPromptText = '';
  private lastTreeHint = '';
  private voice?: VoiceManager;
  private unsubVoice?: () => void;
  private readonly appEl = document.querySelector<HTMLElement>('#app');
  private readonly dialogueQueue: Array<{
    lines: Array<string | DialogueLine>;
    narrationMode: boolean;
    priority: 'gameplay' | 'cutscene';
    resolve: () => void;
  }> = [];

  /** Connects the centralized VoiceManager so dialogue lines speak in sync with text. */
  setVoiceManager(voice: VoiceManager) {
    this.unsubVoice?.();
    this.voice = voice;
    this.unsubVoice = voice.onSpeakingChange(speaking => {
      this.dialogue.classList.toggle('speaking', speaking);
    });
  }

  /** Returns true while any dialogue line or sequence is actively displayed. */
  isDialogueActive(): boolean {
    return this.dialogueActive || Boolean(this.closeDialogue);
  }

  /** Returns true if a dialogue was closed within windowMs (prevents double-E interaction triggers). */
  recentlyClosed(windowMs = 200): boolean {
    return performance.now() - this.lastClosedAt < windowMs;
  }

  showMenu(show: boolean) {
    this.menu.hidden = !show;
    this.menu.classList.remove('staged-title', 'staged-buttons');
    document.querySelector('#crosshair')!.classList.toggle('hidden', show);
  }

  /** Step 9 staged menu reveal: title fades in first, then buttons appear cleanly. */
  async showStagedEndMenu() {
    this.menuText.textContent = '';
    this.menu.hidden = false;
    this.menu.classList.add('staged-title');
    this.menu.classList.remove('staged-buttons');
    document.querySelector('#crosshair')!.classList.add('hidden');
    await new Promise(r => setTimeout(r, 1100));
    this.menu.classList.add('staged-buttons');
  }

  promptText(text = '') {
    if (text === this.lastPromptText) return;
    this.lastPromptText = text;
    this.prompt.textContent = text;
  }

  promptFor(label?: string) {
    this.promptText(label ? `Press E to ${label}` : '');
  }

  showControlsHint(durationMs = 9000) {
    clearTimeout(this.controlsTimer);
    this.controlsHint.classList.add('visible');
    this.controlsTimer = window.setTimeout(() => {
      this.controlsHint.classList.remove('visible');
    }, durationMs);
  }

  hideControlsHint() {
    clearTimeout(this.controlsTimer);
    this.controlsHint.classList.remove('visible');
  }

  setTreeHint(text?: string) {
    const next = text ?? '';
    if (next === this.lastTreeHint) return;
    this.lastTreeHint = next;
    this.treeHint.textContent = next;
    this.treeHint.classList.toggle('visible', Boolean(next));
  }

  say(
    input: string | DialogueLine,
    done: () => void,
    narrationMode = false,
    priority: 'gameplay' | 'cutscene' = 'gameplay'
  ) {
    const line: DialogueLine = typeof input === 'string' ? { text: input } : input;
    const key = `${line.speaker ?? ''}:${line.text}`;

    // Never allow lower-priority gameplay dialogue to overwrite active cutscene dialogue
    if (this.dialogueActive && this.activePriority === 'cutscene' && priority === 'gameplay') {
      done();
      return;
    }
    // Prevent duplicate identical dialogue spam
    if (this.dialogueActive && this.activeTextKey === key) {
      done();
      return;
    }
    // If another dialogue is active with equal priority, queue cleanly instead of overlapping
    if (this.dialogueActive && priority === 'gameplay') {
      this.dialogueQueue.push({
        lines: [line],
        narrationMode,
        priority,
        resolve: done
      });
      return;
    }
    // Explicit cutscene interruption: cleanly cancel any previous dialogue timers
    if (this.dialogueActive && priority === 'cutscene') {
      clearInterval(this.typeTimer);
      this.typing = false;
      this.closeDialogue = undefined;
      const prevRes = this.pendingResolve;
      this.pendingResolve = undefined;
      prevRes?.();
    }

    this.displayLine(line, done, narrationMode, priority);
  }

  /**
   * Displays a brief, non-blocking spoken line or inner thought in the SAME single lower-center
   * #dialogue box (replaces separate top toasts and bark boxes). Never interrupts active dialogue.
   */
  showAmbientLine(speaker: string, text: string, durationMs = 3600, thought = false) {
    if (this.dialogueActive || this.closeDialogue) return;
    clearTimeout(this.ambientTimer);
    clearInterval(this.typeTimer);
    this.typing = false;
    this.dialogue.classList.add('shown', 'ambient-line');
    this.dialogue.classList.remove('narration');
    this.dialogue.classList.toggle('thought', thought);
    this.appEl?.classList.add('dialogue-active');
    this.dialogueSpeaker.textContent = thought ? `${speaker} (inner thought)` : speaker;
    this.dialogueSpeaker.style.display = 'block';
    this.dialogueText.textContent = text;
    this.voice?.speak({ speaker, text, thought, ambient: true });
    this.ambientTimer = window.setTimeout(() => {
      if (!this.dialogueActive && !this.closeDialogue) {
        this.dialogue.classList.remove('shown', 'ambient-line', 'thought', 'speaking');
        this.appEl?.classList.remove('dialogue-active');
      }
    }, durationMs);
  }

  private displayLine(
    line: DialogueLine,
    done: () => void,
    narrationMode: boolean,
    priority: 'gameplay' | 'cutscene'
  ) {
    clearTimeout(this.ambientTimer);
    this.ambientTimer = undefined;
    this.dialogue.classList.remove('ambient-line');
    this.dialogueActive = true;
    this.activePriority = priority;
    this.activeTextKey = `${line.speaker ?? ''}:${line.text}`;
    this.pendingResolve = done;

    this.dialogue.classList.add('shown');
    this.dialogue.classList.toggle('narration', narrationMode);
    this.dialogue.classList.toggle('thought', Boolean(line.thought));
    this.appEl?.classList.add('dialogue-active');

    if (line.speaker) {
      this.dialogueSpeaker.textContent = line.thought ? `${line.speaker} (inner thought)` : line.speaker;
      this.dialogueSpeaker.style.display = 'block';
    } else {
      this.dialogueSpeaker.textContent = '';
      this.dialogueSpeaker.style.display = 'none';
    }

    this.fullText = line.text;
    this.dialogueText.textContent = '';
    this.typing = true;
    this.openedAt = performance.now();
    this.voice?.speak({
      speaker: line.speaker,
      text: line.text,
      thought: Boolean(line.thought),
      narration: narrationMode,
      emotion: line.emotion,
      voiceId: line.voiceId,
      audioUrl: line.audioUrl
    });
    let i = 0;
    clearInterval(this.typeTimer);

    this.closeDialogue = () => {
      // Prevent accidental double-advance from a single keypress/click
      if (performance.now() - this.openedAt < 140) return;
      if (this.typing) {
        clearInterval(this.typeTimer);
        this.typing = false;
        this.dialogueText.textContent = this.fullText;
        this.openedAt = performance.now();
        return;
      }
      clearInterval(this.typeTimer);
      this.voice?.stop(0.16);
      this.closeDialogue = undefined;
      this.dialogueActive = false;
      this.activeTextKey = '';
      this.lastClosedAt = performance.now();
      this.dialogue.classList.remove('shown', 'narration', 'thought', 'ambient-line', 'speaking');
      this.appEl?.classList.remove('dialogue-active');
      const finish = this.pendingResolve;
      this.pendingResolve = undefined;
      finish?.();
      this.pumpQueue();
    };

    this.typeTimer = window.setInterval(() => {
      this.dialogueText.textContent = this.fullText.slice(0, ++i);
      if (i >= this.fullText.length) {
        clearInterval(this.typeTimer);
        this.typing = false;
      }
    }, 18);
  }

  private pumpQueue() {
    if (this.dialogueActive || this.dialogueQueue.length === 0) return;
    const nextItem = this.dialogueQueue.shift()!;
    this.runSequenceNow(nextItem.lines, nextItem.narrationMode, nextItem.priority, nextItem.resolve);
  }

  private runSequenceNow(
    lines: Array<string | DialogueLine>,
    narrationMode: boolean,
    priority: 'gameplay' | 'cutscene',
    resolve: () => void
  ) {
    const next = (idx: number) => {
      if (idx >= lines.length) {
        resolve();
        this.pumpQueue();
        return;
      }
      const raw = lines[idx];
      const line: DialogueLine = typeof raw === 'string' ? { text: raw } : raw;
      this.displayLine(line, () => next(idx + 1), narrationMode, priority);
    };
    next(0);
  }

  /**
   * Displays a synchronized cinematic subtitle line in the existing polished #dialogue UI.
   * Designed for voice-synced monologues: shows one phrase at a time without blocking the center frame,
   * disappears cleanly during pauses via hideCinematicSubtitle(), and supports manual advance cleanly.
   */
  showCinematicSubtitle(line: DialogueLine, onManualAdvance?: () => void) {
    clearTimeout(this.ambientTimer);
    clearInterval(this.typeTimer);
    this.ambientTimer = undefined;
    this.typing = false;
    this.dialogueActive = true;
    this.activePriority = 'cutscene';
    this.activeTextKey = `sub:${line.speaker ?? ''}:${line.text}`;
    this.openedAt = performance.now();

    this.dialogue.classList.add('shown', 'cinematic-subtitle');
    this.dialogue.classList.remove('narration', 'ambient-line');
    this.dialogue.classList.toggle('thought', Boolean(line.thought));
    this.appEl?.classList.add('dialogue-active');

    if (line.speaker) {
      this.dialogueSpeaker.textContent = line.thought ? `${line.speaker} (inner thought)` : line.speaker;
      this.dialogueSpeaker.style.display = 'block';
    } else {
      this.dialogueSpeaker.textContent = '';
      this.dialogueSpeaker.style.display = 'none';
    }
    this.fullText = line.text;
    this.dialogueText.textContent = line.text;

    this.closeDialogue = onManualAdvance
      ? () => {
          if (performance.now() - this.openedAt < 180) return;
          onManualAdvance();
        }
      : undefined;
  }

  /** Cleanly hides the cinematic subtitle during monologue pauses or on cinematic exit/skip. */
  hideCinematicSubtitle(stopVoice = false) {
    clearInterval(this.typeTimer);
    clearTimeout(this.ambientTimer);
    this.ambientTimer = undefined;
    if (stopVoice) {
      this.voice?.stop(0.14);
    }
    this.typing = false;
    this.closeDialogue = undefined;
    this.dialogueActive = false;
    this.activeTextKey = '';
    this.lastClosedAt = performance.now();
    this.dialogue.classList.remove('shown', 'cinematic-subtitle', 'narration', 'thought', 'ambient-line', 'speaking');
    this.appEl?.classList.remove('dialogue-active');
  }

  clearDialogue() {
    clearInterval(this.typeTimer);
    clearTimeout(this.ambientTimer);
    this.ambientTimer = undefined;
    this.voice?.stop(0.28);
    this.typing = false;
    this.closeDialogue = undefined;
    this.dialogueActive = false;
    this.activeTextKey = '';
    this.lastClosedAt = performance.now();
    this.dialogue.classList.remove('shown', 'cinematic-subtitle', 'narration', 'thought', 'ambient-line', 'speaking');
    this.appEl?.classList.remove('dialogue-active');
    const prevRes = this.pendingResolve;
    this.pendingResolve = undefined;
    prevRes?.();
    while (this.dialogueQueue.length > 0) {
      const q = this.dialogueQueue.shift()!;
      q.resolve();
    }
  }

  saySequence(
    lines: Array<string | DialogueLine>,
    narrationMode = false,
    priority: 'gameplay' | 'cutscene' = 'cutscene'
  ): Promise<void> {
    if (lines.length === 0) return Promise.resolve();
    return new Promise(resolve => {
      if (this.dialogueActive) {
        if (priority === 'cutscene') {
          this.clearDialogue();
        } else {
          this.dialogueQueue.push({ lines, narrationMode, priority, resolve });
          return;
        }
      }
      this.runSequenceNow(lines, narrationMode, priority, resolve);
    });
  }

  async goldenMoment(holdMs = 2400) {
    this.golden.classList.add('shown');
    await new Promise(r => requestAnimationFrame(r));
    this.golden.classList.add('visible');
    await new Promise(r => setTimeout(r, holdMs));
    this.golden.classList.remove('visible');
    await new Promise(r => setTimeout(r, 650));
    this.golden.classList.remove('shown');
  }
}
