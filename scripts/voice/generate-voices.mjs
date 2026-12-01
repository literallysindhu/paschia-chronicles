#!/usr/bin/env node
/**
 * Studio Voice Generation & Manifest Builder for "A Christmas Story"
 *
 * Generates expressive, acted voice lines using:
 *   - ElevenLabs v3 / Multilingual v2 (set ELEVENLABS_API_KEY)
 *   - Gemini 2.5 Pro/Flash Expressive TTS (set GEMINI_API_KEY)
 *
 * Also scans public/audio/dialogue/<character>/<id>.{mp3,wav,ogg} so human-recorded
 * studio files work seamlessly alongside AI-generated takes!
 *
 * Usage:
 *   node scripts/voice/generate-voices.mjs --manifest-only
 *   node scripts/voice/generate-voices.mjs --audit
 *   node scripts/voice/generate-voices.mjs --provider=elevenlabs
 *   node scripts/voice/generate-voices.mjs --provider=gemini --character=rashia
 *   node scripts/voice/generate-voices.mjs --provider=elevenlabs --regen=rashia_001,elfie_003
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SCRIPT_PATH = path.join(__dirname, 'voice-script.json');
const CASTING_PATH = path.join(__dirname, 'casting.json');
const PRONUNCIATION_PATH = path.join(__dirname, 'pronunciation.json');
const PUBLIC_AUDIO_DIR = path.join(ROOT, 'public/audio/dialogue');
const MANIFEST_PATH = path.join(PUBLIC_AUDIO_DIR, 'manifest.json');

function loadEnvFile(filename) {
  const full = path.join(ROOT, filename);
  if (!fs.existsSync(full)) return;
  const content = fs.readFileSync(full, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !process.env[key]) process.env[key] = val;
  }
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

function findExistingAudioFile(line) {
  const dir = path.join(PUBLIC_AUDIO_DIR, line.character);
  for (const ext of ['.mp3', '.wav', '.ogg', '.m4a']) {
    const abs = path.join(dir, `${line.id}${ext}`);
    if (fs.existsSync(abs) && fs.statSync(abs).size > 256) {
      return { abs, url: `/audio/dialogue/${line.character}/${line.id}${ext}` };
    }
  }
  return null;
}

function buildManifest(script) {
  fs.mkdirSync(PUBLIC_AUDIO_DIR, { recursive: true });
  const byId = {};
  const byText = {};
  const scenes = {};
  let presentCount = 0;

  for (const line of script.lines) {
    const found = findExistingAudioFile(line);
    if (!found) continue;
    presentCount++;
    byId[line.id] = found.url;
    byId[`${line.character}/${line.id}`] = found.url;
    byText[normalizeTextKey(line.character, line.text)] = found.url;
    if (line.scene) {
      if (!scenes[line.scene]) scenes[line.scene] = [];
      scenes[line.scene].push(found.url);
    }
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    recordedLines: presentCount,
    totalLines: script.lines.length,
    byId,
    byText,
    scenes
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Manifest updated: ${presentCount}/${script.lines.length} studio voice assets ready -> public/audio/dialogue/manifest.json`);
  return manifest;
}

function buildPronunciationPrompt(pronunciation, text) {
  const hints = [];
  for (const [term, info] of Object.entries(pronunciation.lexicon || {})) {
    if (text.toLowerCase().includes(term.toLowerCase())) {
      hints.push(`"${term}" is pronounced "${info.phonetic}"`);
    }
  }
  return hints.length > 0 ? `Pronunciation guide: ${hints.join('; ')}.` : '';
}

function wrapPcm16ToWav(pcmBuffer, sampleRate = 24000, channels = 1) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function generateWithElevenLabs(line, charProfile, apiKey) {
  const cfg = charProfile.providers.elevenlabs;
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${cfg.voiceId}?output_format=mp3_44100_128`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg'
    },
    body: JSON.stringify({
      text: line.text,
      model_id: cfg.model || 'eleven_v3',
      voice_settings: {
        stability: cfg.stability ?? 0.42,
        similarity_boost: cfg.similarityBoost ?? 0.78,
        style: cfg.style ?? 0.35,
        use_speaker_boost: true
      }
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const outPath = path.join(PUBLIC_AUDIO_DIR, line.character, `${line.id}.mp3`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return outPath;
}

async function generateWithGemini(line, charProfile, pronunciation, apiKey) {
  const cfg = charProfile.providers.gemini;
  const model = cfg.model || 'gemini-2.5-pro-preview-tts';
  const pronHint = buildPronunciationPrompt(pronunciation, line.text);
  const prompt = [
    cfg.personaPrompt,
    `Acting direction for this line: ${line.direction}`,
    pronHint,
    `Perform ONLY the following dialogue line naturally as a studio voice actor (do not read the direction aloud):`,
    `"${line.text}"`
  ].filter(Boolean).join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: cfg.voiceName || 'Leda'
            }
          }
        }
      }
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini TTS HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }
  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
  if (!part) throw new Error('Gemini response contained no audio inlineData');

  const raw = Buffer.from(part.inlineData.data, 'base64');
  const mime = (part.inlineData.mimeType || '').toLowerCase();
  const isPcm = mime.includes('pcm') || mime.includes('l16');
  const wavBuf = isPcm ? wrapPcm16ToWav(raw, 24000, 1) : raw;
  const ext = mime.includes('mpeg') || mime.includes('mp3') ? '.mp3' : '.wav';
  const outPath = path.join(PUBLIC_AUDIO_DIR, line.character, `${line.id}${ext}`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, wavBuf);
  return outPath;
}

function parseArgs(argv) {
  const args = { manifestOnly: false, audit: false, provider: null, character: null, regen: new Set(), limit: Infinity };
  for (const a of argv) {
    if (a === '--manifest-only') args.manifestOnly = true;
    else if (a === '--audit') args.audit = true;
    else if (a.startsWith('--provider=')) args.provider = a.split('=')[1].toLowerCase();
    else if (a.startsWith('--character=')) args.character = a.split('=')[1].toLowerCase();
    else if (a.startsWith('--regen=')) {
      for (const id of a.split('=')[1].split(',').map(s => s.trim()).filter(Boolean)) args.regen.add(id);
    } else if (a.startsWith('--limit=')) {
      args.limit = Number(a.split('=')[1]) || Infinity;
    }
  }
  return args;
}

async function main() {
  loadEnvFile('.env');
  loadEnvFile('.env.local');
  loadEnvFile('.env.voice');

  if (!fs.existsSync(SCRIPT_PATH)) {
    console.error('Missing scripts/voice/voice-script.json. Run `npm run voice:extract` first.');
    process.exit(1);
  }

  const script = JSON.parse(fs.readFileSync(SCRIPT_PATH, 'utf8'));
  const casting = JSON.parse(fs.readFileSync(CASTING_PATH, 'utf8'));
  const pronunciation = JSON.parse(fs.readFileSync(PRONUNCIATION_PATH, 'utf8'));
  const args = parseArgs(process.argv.slice(2));

  if (args.manifestOnly) {
    buildManifest(script);
    return;
  }

  if (args.audit) {
    const missing = script.lines.filter(l => !findExistingAudioFile(l));
    console.log(`Studio Voice Coverage: ${script.lines.length - missing.length}/${script.lines.length} recorded`);
    if (missing.length > 0) {
      const byChar = {};
      for (const l of missing) byChar[l.character] = (byChar[l.character] || 0) + 1;
      console.log('Missing by character:', byChar);
    }
    buildManifest(script);
    return;
  }

  const elevenKey = process.env.ELEVENLABS_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const provider = args.provider || (elevenKey ? 'elevenlabs' : geminiKey ? 'gemini' : null);

  if (!provider || (provider === 'elevenlabs' && !elevenKey) || (provider === 'gemini' && !geminiKey)) {
    console.error('\nNo studio voice API key found.');
    console.error('Set ELEVENLABS_API_KEY (recommended for ElevenLabs v3 acting) or GEMINI_API_KEY (Gemini 2.5 Pro Expressive TTS) in .env.local or your shell, then re-run:');
    console.error('  npm run voice:generate -- --provider=elevenlabs');
    console.error('  npm run voice:generate -- --provider=gemini');
    console.error('\nOr drop human-recorded studio files into public/audio/dialogue/<character>/<id>.mp3 and run:');
    console.error('  npm run voice:manifest\n');
    buildManifest(script);
    process.exit(0);
  }

  let generated = 0;
  for (const line of script.lines) {
    if (args.character && line.character !== args.character) continue;
    const isRegen = args.regen.has(line.id);
    if (args.regen.size > 0 && !isRegen) continue;
    if (!isRegen && findExistingAudioFile(line)) continue;
    if (generated >= args.limit) break;

    const charProfile = casting.characters[line.character] || casting.characters.townsfolk;
    process.stdout.write(`[${provider}] Generating ${line.id} (${line.character}, ${line.emotion})... `);
    try {
      const outPath =
        provider === 'elevenlabs'
          ? await generateWithElevenLabs(line, charProfile, elevenKey)
          : await generateWithGemini(line, charProfile, pronunciation, geminiKey);
      console.log(`saved ${path.relative(ROOT, outPath)}`);
      generated++;
    } catch (err) {
      console.error(`FAILED: ${err.message}`);
    }
  }

  buildManifest(script);
}

main();
