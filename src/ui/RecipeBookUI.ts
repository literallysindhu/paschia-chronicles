import rashiaSoupJson from '../data/quests/rashiaSoup.json';
import cookSoupJson from '../data/quests/cookSoup.json';
import { allIngredientsGathered, flags, ForestIngredientFlagKey } from '../data/flags';
import { AudioManager } from '../game/Audio';

interface RecipeIngredientEntry {
  id: string;
  flagKey: ForestIngredientFlagKey;
  label: string;
  note: string;
}

/**
 * Interactive 2-page parchment Recipe Book UI (openable with B or from the Save Directory).
 * Page 1 lists the 5 forest ingredients with live checkboxes and unlocks the 9 cooking steps
 * with live ticks once the Grinch enters Rashia's kitchen with all ingredients.
 * Page 2 holds the Shopkeeper's keepsake note.
 */
export class RecipeBookUI {
  private readonly modal: HTMLElement;
  private readonly bookSpread: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly stepsWrapEl: HTMLElement;
  private readonly stepsNoteEl: HTMLElement;
  private readonly stepsEl: HTMLElement;
  private readonly noteHeadingEl: HTMLElement;
  private readonly noteQuoteEl: HTMLElement;
  private readonly noteSignEl: HTMLElement;
  private readonly pageFlipBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;

  private openState = false;
  private flippedToNote = false;
  private cookingStep = 0;
  private stepsUnlocked = false;
  onClose?: () => void;

  constructor(private readonly audio: AudioManager) {
    this.modal = document.querySelector<HTMLElement>('#recipe-book-modal')!;
    this.bookSpread = this.modal.querySelector<HTMLElement>('.recipe-spread')!;
    this.titleEl = this.modal.querySelector<HTMLElement>('#recipe-title')!;
    this.listEl = this.modal.querySelector<HTMLElement>('#recipe-ingredients')!;
    this.stepsWrapEl = this.modal.querySelector<HTMLElement>('.recipe-steps-wrap')!;
    this.stepsNoteEl = this.modal.querySelector<HTMLElement>('#recipe-steps-note')!;
    this.stepsEl = this.modal.querySelector<HTMLElement>('#recipe-steps')!;
    this.noteHeadingEl = this.modal.querySelector<HTMLElement>('#recipe-note-heading')!;
    this.noteQuoteEl = this.modal.querySelector<HTMLElement>('#recipe-note-quote')!;
    this.noteSignEl = this.modal.querySelector<HTMLElement>('#recipe-note-sign')!;
    this.pageFlipBtn = this.modal.querySelector<HTMLButtonElement>('#recipe-flip-btn')!;
    this.closeBtn = this.modal.querySelector<HTMLButtonElement>('#recipe-close-btn')!;

    this.renderFromData();

    this.pageFlipBtn.addEventListener('click', () => this.togglePage());
    this.closeBtn.addEventListener('click', () => this.close());
    this.modal.addEventListener('click', e => {
      if (e.target === this.modal) this.close();
    });

    addEventListener('keydown', e => {
      if (!this.openState) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft' || e.code === 'Space') {
        e.preventDefault();
        this.togglePage();
      }
    });
  }

  refresh(cookingStep?: number, stepsUnlocked?: boolean) {
    if (typeof cookingStep === 'number') this.cookingStep = cookingStep;
    if (typeof stepsUnlocked === 'boolean') this.stepsUnlocked = stepsUnlocked;
    this.renderFromData();
  }

  private renderFromData() {
    const rb = rashiaSoupJson.recipeBook;
    const unlocked = this.stepsUnlocked || this.cookingStep >= 1 || allIngredientsGathered(flags);
    this.titleEl.textContent = rb.page1Title;

    this.listEl.innerHTML = '';
    (rb.ingredients as RecipeIngredientEntry[]).forEach(item => {
      const gathered = Boolean(flags[item.flagKey]);
      const li = document.createElement('li');
      li.className = gathered ? 'gathered' : '';

      const check = document.createElement('span');
      check.className = 'recipe-check';
      check.textContent = gathered ? '☑' : '☐';

      const body = document.createElement('div');
      body.className = 'recipe-item-body';
      const title = document.createElement('strong');
      title.textContent = item.label;
      const note = document.createElement('small');
      note.textContent = item.note;
      body.append(title, note);

      li.append(check, body);
      this.listEl.appendChild(li);
    });

    this.stepsWrapEl.classList.toggle('unlocked', unlocked);
    this.stepsEl.innerHTML = '';
    if (!unlocked) {
      this.stepsNoteEl.textContent = `${rb.lockedStepsHint} ${rb.brothNote}`;
      const lockedSteps = [
        '1. Rinse the winter herbs and root vegetables gently...',
        '2. Simmer a fragrant winter broth over a warm hearth...',
        '3. Ladle warm soup into a bowl and bring it to Rashia...'
      ];
      lockedSteps.forEach(stepText => {
        const li = document.createElement('li');
        li.textContent = stepText;
        this.stepsEl.appendChild(li);
      });
    } else {
      this.stepsNoteEl.textContent = 'Cooking Steps (Unlocked):';
      cookSoupJson.stepLabels.forEach((label, idx) => {
        const stepNum = idx + 1;
        const done = this.cookingStep > stepNum;
        const current = this.cookingStep === stepNum;
        const li = document.createElement('li');
        li.className = done ? 'step-done' : current ? 'step-current' : '';
        li.textContent = `${done ? '☑' : '☐'} ${stepNum}. ${label}`;
        this.stepsEl.appendChild(li);
      });
    }

    this.noteHeadingEl.textContent = rb.page2Title;
    this.noteQuoteEl.textContent = `"${rb.page2Quote}"`;
    this.noteSignEl.textContent = rb.page2Signature;
  }

  isOpen(): boolean {
    return this.openState;
  }

  togglePage() {
    this.flippedToNote = !this.flippedToNote;
    this.bookSpread.classList.toggle('flipped', this.flippedToNote);
    this.pageFlipBtn.textContent = this.flippedToNote ? '<- Turn to Page 1 (Recipe)' : 'Turn to Page 2 (Note) ->';
    this.audio.playPageFlip();
  }

  open(cookingStep?: number, stepsUnlocked?: boolean) {
    if (typeof cookingStep === 'number') this.cookingStep = cookingStep;
    if (typeof stepsUnlocked === 'boolean') this.stepsUnlocked = stepsUnlocked;
    if (this.openState) {
      this.renderFromData();
      return;
    }
    this.openState = true;
    this.flippedToNote = false;
    this.bookSpread.classList.remove('flipped');
    this.pageFlipBtn.textContent = 'Turn to Page 2 (Note) ->';
    this.renderFromData();
    if (document.pointerLockElement) document.exitPointerLock();
    this.modal.classList.add('visible');
    this.audio.playPageFlip();
  }

  close() {
    if (!this.openState) return;
    this.openState = false;
    this.modal.classList.remove('visible');
    this.onClose?.();
  }

  toggle(cookingStep?: number, stepsUnlocked?: boolean) {
    if (this.openState) this.close();
    else this.open(cookingStep, stepsUnlocked);
  }
}
