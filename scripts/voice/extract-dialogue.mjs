#!/usr/bin/env node
/**
 * Extracts every player-facing dialogue & narration line across "A Christmas Story"
 * into scripts/voice/voice-script.json with character IDs, scenes, emotions, and acting directions.
 * Preserves any manual acting directions or approval flags you edit in voice-script.json!
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SCRIPT_PATH = path.join(__dirname, 'voice-script.json');

function resolveCharacter(speaker, narration = false, thought = false) {
  if (narration && !speaker) return 'narrator';
  const s = (speaker || '').trim().toLowerCase();
  if (!s) return thought ? 'grinch' : 'narrator';
  if (s.includes('elfie')) return 'elfie';
  if (s.includes('rashia')) return 'rashia';
  if (s.includes('murph')) return 'murph';
  if (s.includes('shopkeeper') || s.includes('merchant') || s.includes('baker')) return 'shopkeeper';
  if (s.includes('arthur') || s.includes('elder')) return 'arthur';
  if (s.includes('narrator') || s.includes('story') || s.includes('memory')) return 'narrator';
  if (s === 'you' || s.startsWith('you ') || s.includes('grinch') || s.includes('thought')) return 'grinch';
  return 'townsfolk';
}

function normalizeTextKey(character, text) {
  const cleaned = text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return `${character}::${cleaned}`;
}

function inferDirection(character, text, thought) {
  const t = text.toLowerCase();
  if (character === 'rashia') {
    if (t.includes('fire') || t.includes('who') || t.includes('is someone')) {
      return { emotion: 'sleepy', direction: 'Sleepy, gently curious, slightly surprised under a warm blanket; soft breathy intonation.' };
    }
    if (t.includes('cough') || t.includes('cold') || t.includes('tired') || t.includes('weak')) {
      return { emotion: 'ill', direction: 'Soft, tired, slightly breathy and hushed, yet gentle and kind.' };
    }
    if (t.includes('warm') || t.includes('thank') || t.includes('better') || t.includes('christmas')) {
      return { emotion: 'warm', direction: 'Warmth and genuine relief blooming in her voice; soft grateful smile.' };
    }
    return { emotion: 'warm', direction: 'Gentle, soft-spoken, sincere warmth.' };
  }
  if (character === 'elfie') {
    if (t.includes('hi!') || t.includes('come in') || t.includes('welcome')) {
      return { emotion: 'excited', direction: 'Bright, genuinely delighted, warm youthful energy with a natural smile.' };
    }
    if (t.includes('christmas is back') || t.includes('merry christmas')) {
      return { emotion: 'excited', direction: 'Pure joyful excitement and heartfelt warmth.' };
    }
    return { emotion: 'warm', direction: 'Naturally youthful, warm, conversational, slightly playful and emotionally authentic.' };
  }
  if (character === 'murph') {
    return { emotion: 'playful', direction: 'Energetic, curious, slightly quirky and animated without being cartoonish.' };
  }
  if (character === 'shopkeeper') {
    if (t.includes('stripped') || t.includes('lost') || t.includes("can't") || t.includes('cannot') || t.includes('no joy')) {
      return { emotion: 'weary', direction: 'Quietly weary and heavy-hearted, with a subtle tired sigh and sincere regret.' };
    }
    if (t.includes('thank') || t.includes('merry') || t.includes('warm') || t.includes('bless')) {
      return { emotion: 'relieved', direction: 'Genuine relief, warm smile, heartfelt gratitude.' };
    }
    return { emotion: 'warm', direction: 'Mature, friendly, natural conversational warmth.' };
  }
  if (character === 'grinch') {
    if (t.includes('make the soup myself') || t.includes('myself')) {
      return { emotion: 'determined', direction: 'Quiet, genuine determination with unexpected warmth beneath a gruff exterior.' };
    }
    if (thought) {
      return { emotion: 'thoughtful', direction: 'Intimate, understated inner thought — dry, reflective, subtly softening.' };
    }
    return { emotion: 'neutral', direction: 'Dry, wry, slightly gruff yet human and observant.' };
  }
  if (character === 'narrator') {
    return { emotion: 'warm', direction: 'Warm, cinematic storybook narration with gentle pacing and emotional resonance.' };
  }
  return { emotion: 'warm', direction: 'Natural, conversational, emotionally authentic.' };
}

function collectFromObject(obj, scene, entries) {
  if (!obj) return;
  if (Array.isArray(obj)) {
    for (const item of obj) collectFromObject(item, scene, entries);
    return;
  }
  if (typeof obj !== 'object') return;

  if (typeof obj.text === 'string' && obj.text.trim()) {
    const speaker = typeof obj.speaker === 'string' ? obj.speaker : undefined;
    const thought = Boolean(obj.thought) || (speaker || '').toLowerCase().includes('thought');
    const narration = !speaker && scene === 'narration';
    entries.push({ speaker, text: obj.text.trim(), thought, narration, scene });
  }
  if (typeof obj.line === 'string' && obj.line.trim() && typeof obj.speaker === 'string') {
    entries.push({
      speaker: obj.speaker,
      text: obj.line.trim(),
      thought: false,
      narration: false,
      scene
    });
  }

  for (const [k, v] of Object.entries(obj)) {
    if (k === 'text' || k === 'line' || k === 'options') continue;
    if (k === 'villagers' && Array.isArray(v)) {
      for (const line of v) {
        if (typeof line === 'string' && line.trim()) {
          entries.push({ speaker: 'Villager', text: line.trim(), thought: false, narration: false, scene });
        }
      }
      continue;
    }
    collectFromObject(v, scene, entries);
  }
}

function extractMainTsLines(entries) {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
  // Match { speaker: '...', text: '...' } or { speaker: "...", text: "..." }
  const objRe = /\{\s*speaker:\s*(['"`])((?:\\.|(?!\1).)+)\1\s*,\s*text:\s*(['"`])((?:\\.|(?!\3).)+)\3(?:\s*,\s*thought:\s*(true|false))?/g;
  let m;
  while ((m = objRe.exec(mainSrc)) !== null) {
    const speaker = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
    const text = m[4].replace(/\\'/g, "'").replace(/\\"/g, '"');
    const thought = m[5] === 'true' || speaker.toLowerCase().includes('thought');
    if (text.includes('${')) continue;
    entries.push({ speaker, text: text.trim(), thought, narration: false, scene: 'cutscenes' });
  }
  // Match ui.showAmbientLine('Speaker', 'text', ...)
  const ambRe = /showAmbientLine\(\s*(['"`])((?:\\.|(?!\1).)+)\1\s*,\s*(['"`])((?:\\.|(?!\3).)+)\3/g;
  while ((m = ambRe.exec(mainSrc)) !== null) {
    const speaker = m[2];
    const text = m[4].replace(/\\'/g, "'").replace(/\\"/g, '"');
    if (text.includes('${')) continue;
    entries.push({ speaker, text: text.trim(), thought: false, narration: false, scene: 'ambient' });
  }
}

function main() {
  const existingByKey = new Map();
  if (fs.existsSync(SCRIPT_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(SCRIPT_PATH, 'utf8'));
      for (const line of prev.lines || []) {
        existingByKey.set(normalizeTextKey(line.character, line.text), line);
      }
    } catch {
      // Rebuild cleanly if malformed
    }
  }

  const rawEntries = [];
  const jsonSources = [
    ['src/data/narration.json', 'narration'],
    ['src/data/dialogue.json', 'town'],
    ['src/data/cutscenes/market.json', 'market'],
    ['src/data/quests/rashiaSoup.json', 'rashia-quest'],
    ['src/data/quests/forestIngredients.json', 'forest'],
    ['src/data/quests/cookSoup.json', 'kitchen'],
    ['src/data/quests/memorySequence.json', 'memory']
  ];

  for (const [relPath, scene] of jsonSources) {
    const fullPath = path.join(ROOT, relPath);
    if (!fs.existsSync(fullPath)) continue;
    const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    if (scene === 'narration' && typeof data === 'object') {
      for (const val of Object.values(data)) {
        if (Array.isArray(val)) {
          for (const str of val) {
            if (typeof str === 'string' && str.trim()) {
              rawEntries.push({ speaker: undefined, text: str.trim(), thought: false, narration: true, scene: 'narration' });
            }
          }
        }
      }
    } else {
      collectFromObject(data, scene, rawEntries);
    }
  }

  extractMainTsLines(rawEntries);

  // Opening cinematic letter read aloud by Elfie (StorybookIntro.ts)
  const openingLetterLines = [
    { id: 'elfie_letter_01', text: 'Dear whoever finds this,', emotion: 'warm', direction: 'Intimate, warm young woman writing by candlelight; gentle heartfelt opening.' },
    { id: 'elfie_letter_02', text: "There's a little town that only seems to remember how to be happy in December.", emotion: 'warm', direction: 'Fond, nostalgic, softly smiling as she pictures Paschia.' },
    { id: 'elfie_letter_03', text: 'Its streets smell like cinnamon, its windows glow long after sunset, and every year, someone wishes upon the star above its Christmas tree.', emotion: 'warm', direction: 'Warm, vivid, affectionate wonder with natural conversational rhythm.' },
    { id: 'elfie_letter_04', text: 'But this year, something went wrong.', emotion: 'thoughtful', direction: 'Quietly hushed, gentle gravity and soft concern.' },
    { id: 'elfie_letter_05', text: 'And this is where our story begins.', emotion: 'warm', direction: 'Warm, inviting, hopeful storybook cadence.' }
  ];

  // Interactive post-New-Game letter read aloud by Elfie (LetterPopupUI.ts)
  const popupLetterLines = [
    { id: 'elfie_popup_01', text: 'Dear Grinch, I know what you intend to do this Christmas.', emotion: 'warm', direction: 'Warm, knowing, gently playful young woman speaking directly to a friend.' },
    { id: 'elfie_popup_02', text: 'You may take the presents. You may silence the bells. You may even steal the star.', emotion: 'thoughtful', direction: 'Calm, poised, unshaken warmth with natural pauses between sentences.' },
    { id: 'elfie_popup_03', text: 'But I wonder... can you steal what lives within their hearts?', emotion: 'warm', direction: 'Soft, genuinely curious, tender rhetorical question.' },
    { id: 'elfie_popup_04', text: "Perhaps this winter, you'll discover that Christmas was never yours to take. Some things can only be found when you stop looking for them.", emotion: 'warm', direction: 'Heartfelt, comforting, quiet wisdom with gentle warmth.' },
    { id: 'elfie_popup_05', text: "Good luck, Grinch. You'll need it.", emotion: 'playful', direction: 'Warm, slightly cheeky smile in her voice — affectionate and playful.' }
  ];

  for (const item of openingLetterLines) {
    rawEntries.unshift({
      forcedId: item.id,
      forcedEmotion: item.emotion,
      forcedDirection: item.direction,
      speaker: 'Elfie',
      text: item.text,
      thought: false,
      narration: false,
      scene: 'opening-letter'
    });
  }
  for (const item of popupLetterLines) {
    rawEntries.unshift({
      forcedId: item.id,
      forcedEmotion: item.emotion,
      forcedDirection: item.direction,
      speaker: 'Elfie',
      text: item.text,
      thought: false,
      narration: false,
      scene: 'letter-popup'
    });
  }

  const seenKeys = new Set();
  const counters = new Map();
  const lines = [];

  for (const item of rawEntries) {
    const character = resolveCharacter(item.speaker, item.narration, item.thought);
    const key = normalizeTextKey(character, item.text);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const prev = existingByKey.get(key);
    const count = (counters.get(character) || 0) + 1;
    counters.set(character, count);

    const id = item.forcedId || prev?.id || `${character}_${String(count).padStart(3, '0')}`;
    const inferred = inferDirection(character, item.text, item.thought);

    lines.push({
      id,
      character,
      speaker: item.speaker || (item.narration ? 'Narrator' : character),
      scene: prev?.scene || item.scene,
      thought: Boolean(item.thought),
      emotion: item.forcedEmotion || prev?.emotion || inferred.emotion,
      direction: item.forcedDirection || prev?.direction || inferred.direction,
      text: item.text,
      file: prev?.file || `public/audio/dialogue/${character}/${id}.mp3`,
      approved: Boolean(prev?.approved)
    });
  }

  const output = {
    version: 1,
    generatedAt: new Date().toISOString(),
    totalLines: lines.length,
    countsByCharacter: Object.fromEntries([...counters.entries()].sort()),
    lines
  };

  fs.writeFileSync(SCRIPT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Extracted ${lines.length} unique dialogue lines -> scripts/voice/voice-script.json`);
  console.log('Counts by character:', output.countsByCharacter);
}

main();
