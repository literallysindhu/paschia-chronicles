import { SaveManager, SaveRecord } from '../game/SaveManager';

export interface SaveDirectoryCallbacks {
  canSaveCurrent: () => boolean;
  onSaveNamed: (name: string) => SaveRecord;
  onLoad: (record: SaveRecord) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

/**
 * Interactive Save Directory overlay allowing players to save named files,
 * load any bookmark or checkpoint, delete saves, or export/import .paschia-save.json files.
 */
export class SaveDirectoryUI {
  readonly root = document.querySelector<HTMLElement>('#save-modal')!;
  private readonly listEl = document.querySelector<HTMLElement>('#save-list')!;
  private readonly nameInput = document.querySelector<HTMLInputElement>('#save-name-input')!;
  private readonly saveBtn = document.querySelector<HTMLButtonElement>('#save-current-btn')!;
  private readonly importInput = document.querySelector<HTMLInputElement>('#save-import-input')!;
  private readonly importBtn = document.querySelector<HTMLButtonElement>('#save-import-btn')!;
  private readonly closeBtn = document.querySelector<HTMLButtonElement>('#save-close-btn')!;
  private readonly statusEl = document.querySelector<HTMLElement>('#save-status')!;

  private openState = false;

  constructor(
    private readonly manager: SaveManager,
    private readonly callbacks: SaveDirectoryCallbacks
  ) {
    this.saveBtn.onclick = e => {
      e.stopPropagation();
      const name = this.nameInput.value.trim() || 'paschia-save';
      const saved = this.callbacks.onSaveNamed(name);
      this.nameInput.value = saved.name;
      this.statusEl.textContent = `Saved "${saved.name}" to Save Directory.`;
      this.callbacks.onNotify(`Saved file: "${saved.name}"`);
      this.render();
    };

    this.importBtn.onclick = e => {
      e.stopPropagation();
      this.importInput.click();
    };

    this.importInput.onchange = async () => {
      const file = this.importInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const imported = this.manager.importFromJson(text);
        this.statusEl.textContent = `Imported "${imported.name}" into Save Directory.`;
        this.callbacks.onNotify(`Imported save: "${imported.name}"`);
        this.render();
      } catch {
        this.statusEl.textContent = 'Could not read that save file.';
      }
      this.importInput.value = '';
    };

    this.closeBtn.onclick = e => {
      e.stopPropagation();
      this.close();
    };

    this.root.onclick = e => {
      if (e.target === this.root) this.close();
    };
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(defaultName = '') {
    this.openState = true;
    this.nameInput.value = defaultName;
    this.statusEl.textContent = '';
    this.render();
    this.root.classList.add('open');
  }

  close() {
    if (!this.openState) return;
    this.openState = false;
    this.root.classList.remove('open');
    this.callbacks.onClose();
  }

  render() {
    const canSave = this.callbacks.canSaveCurrent();
    this.saveBtn.disabled = !canSave;
    this.saveBtn.title = canSave ? 'Save your current progress under this file name' : 'Start playing first to save live progress';

    const saves = this.manager.list();
    this.listEl.innerHTML = '';

    if (saves.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'save-empty';
      empty.textContent = 'No saved files yet. Start playing to save your progress or import a save JSON.';
      this.listEl.appendChild(empty);
      return;
    }

    for (const rec of saves) {
      const card = document.createElement('div');
      card.className = 'save-item';

      const info = document.createElement('div');
      info.className = 'save-meta';
      const title = document.createElement('strong');
      title.textContent = rec.name;
      const badge = document.createElement('span');
      badge.className = `save-badge phase-${rec.phase}`;
      badge.textContent = `Phase ${rec.phase}`;
      const sub = document.createElement('small');
      const dt = new Date(rec.savedAt);
      const when = Number.isNaN(dt.getTime()) ? '' : dt.toLocaleString();
      const wishSuffix = rec.phase === 2 ? ` · Wishes: ${rec.phaseTwo.discoveredWishes.length}/6` : '';
      sub.textContent = `${rec.chapterLabel}${wishSuffix}${when ? ` · ${when}` : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'save-title-row';
      topRow.append(title, badge);
      info.append(topRow, sub);

      const actions = document.createElement('div');
      actions.className = 'save-item-actions';

      const loadBtn = document.createElement('button');
      loadBtn.textContent = 'Load';
      loadBtn.className = 'primary';
      loadBtn.onclick = e => {
        e.stopPropagation();
        this.openState = false;
        this.root.classList.remove('open');
        this.callbacks.onLoad(rec);
      };

      const expBtn = document.createElement('button');
      expBtn.textContent = 'Export';
      expBtn.onclick = e => {
        e.stopPropagation();
        this.manager.exportToFile(rec);
        this.statusEl.textContent = `Exported "${rec.name}" to disk.`;
      };

      const delBtn = document.createElement('button');
      delBtn.textContent = 'Delete';
      delBtn.className = 'danger';
      delBtn.onclick = e => {
        e.stopPropagation();
        this.manager.remove(rec.id);
        this.statusEl.textContent = `Deleted "${rec.name}".`;
        this.render();
      };

      actions.append(loadBtn, expBtn, delBtn);
      card.append(info, actions);
      this.listEl.appendChild(card);
    }
  }
}

