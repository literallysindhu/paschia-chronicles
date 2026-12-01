#!/usr/bin/env python3
"""
Pre-generates natural, distinct native-English Neural Studio Voice MP3 assets for every
line in scripts/voice/voice-script.json.

Key quality rules:
- Uses ONLY pure native single-locale English neural voices (NEVER *MultilingualNeural
  voices, which mispronounce English words like 'kinder' as German 'keender').
- Every character has a genuinely distinct native voice actor across US, UK, Irish,
  Australian, and Canadian accents — NO artificial pitch shifting (+0Hz) and only
  minimal, natural rate nuance so zero metallic artifacts occur.
- Applies scripts/voice/pronunciation.json centrally before synthesis so fictional names
  (Paschia, Rashia, Elfie, Murph, Pinewhistle Wood) and tricky English phrases remain
  100% consistent across the entire cast.
"""
import asyncio
import importlib
import json
import re
import sys
from pathlib import Path

try:
    edge_tts = importlib.import_module("edge_tts")
except ModuleNotFoundError:
    print("Missing optional dependency 'edge-tts'. Install with: python -m pip install edge-tts", file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = ROOT / "scripts" / "voice" / "voice-script.json"
PRONUNCIATION_PATH = ROOT / "scripts" / "voice" / "pronunciation.json"
OUT_ROOT = ROOT / "public" / "audio" / "dialogue"

# 8 genuinely distinct native single-locale English voice actors — ZERO pitch manipulation!
CHARACTER_VOICES = {
    "elfie": {
        "voice": "en-US-AriaNeural",        # Warm, youthful, expressive native US young woman
        "rate": "+0%",
    },
    "rashia": {
        "voice": "en-GB-SoniaNeural",       # Gentle, mature, warm comforting native UK woman
        "rate": "-4%",
    },
    "murph": {
        "voice": "en-IE-ConnorNeural",      # Playful, spirited, quirky native Irish voice
        "rate": "+3%",
    },
    "shopkeeper": {
        "voice": "en-US-GuyNeural",         # Mature, grounded, warm native US male
        "rate": "-2%",
    },
    "narrator": {
        "voice": "en-GB-RyanNeural",        # Rich, warm, cinematic native UK storyteller
        "rate": "-5%",
    },
    "grinch": {
        "voice": "en-US-ChristopherNeural", # Dry, wry, lower grounded native US male
        "rate": "-2%",
    },
    "arthur": {
        "voice": "en-AU-WilliamNeural",     # Gentle, warm, humble native Australian male
        "rate": "-5%",
    },
    "townsfolk": {
        "voice": "en-CA-ClaraNeural",       # Friendly, conversational native Canadian resident
        "rate": "+0%",
    },
}


def apply_pronunciation_dictionary(text: str, pron_data: dict) -> str:
    spoken = text
    # 1. Apply phrase clarity overrides first
    for rule in pron_data.get("phraseClarityOverrides", []):
        spoken = re.sub(rule["pattern"], rule["replacement"], spoken, flags=re.IGNORECASE)

    # 2. Apply canonical lexicon overrides (case-insensitive whole-word match)
    for term, entry in pron_data.get("lexicon", {}).items():
        override = entry.get("spokenOverride")
        if override and override != term:
            spoken = re.sub(rf"\b{re.escape(term)}\b", override, spoken, flags=re.IGNORECASE)

    return spoken


def subtle_emotion_rate(emotion: str, base_rate: str) -> str:
    """Applies only gentle, natural pacing nuance (never metallic pitch shifting)."""
    rate_val = int(base_rate.replace("%", "").replace("+", ""))
    if emotion in ("ill", "sleepy"):
        rate_val -= 5
    elif emotion in ("weary", "thoughtful"):
        rate_val -= 3
    elif emotion in ("excited", "playful"):
        rate_val += 3
    elif emotion == "relieved":
        rate_val += 1
    rate_val = max(-10, min(8, rate_val))
    return f"{rate_val:+d}%"


async def generate_one(sem: asyncio.Semaphore, line: dict, pron_data: dict, force: bool):
    char_id = line["character"]
    line_id = line["id"]
    out_dir = OUT_ROOT / char_id
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{line_id}.mp3"

    if out_path.exists() and out_path.stat().st_size > 256 and not force:
        return "skipped"

    cfg = CHARACTER_VOICES.get(char_id, CHARACTER_VOICES["townsfolk"])
    rate = subtle_emotion_rate(line.get("emotion", "neutral"), cfg["rate"])
    spoken_text = apply_pronunciation_dictionary(line["text"], pron_data)

    async with sem:
        for attempt in range(3):
            try:
                communicate = edge_tts.Communicate(
                    text=spoken_text,
                    voice=cfg["voice"],
                    rate=rate,
                    pitch="+0Hz",
                )
                await communicate.save(str(out_path))
                if out_path.exists() and out_path.stat().st_size > 256:
                    return "ok"
            except Exception as exc:
                if attempt == 2:
                    print(f"FAILED {line_id}: {exc}", file=sys.stderr)
                    return "failed"
                await asyncio.sleep(0.8 * (attempt + 1))
    return "failed"


async def main():
    force = "--force" in sys.argv
    data = json.loads(SCRIPT_PATH.read_text(encoding="utf-8"))
    pron_data = json.loads(PRONUNCIATION_PATH.read_text(encoding="utf-8")) if PRONUNCIATION_PATH.exists() else {}
    lines = data["lines"]
    sem = asyncio.Semaphore(5)

    print(f"Generating distinct native-English neural studio voices for {len(lines)} lines (force={force})...")
    results = await asyncio.gather(*(generate_one(sem, line, pron_data, force) for line in lines))
    ok = results.count("ok")
    skipped = results.count("skipped")
    failed = results.count("failed")
    print(f"Done: {ok} generated, {skipped} already present, {failed} failed.")
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
