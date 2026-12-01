#!/usr/bin/env python3
"""
Splits the grouped ElevenLabs recordings in src/voices/<character>/ into clean,
individual per-line MP3 dialogue clips in public/audio/dialogue/<character>/,
guided by word-level Whisper timestamps + RMS silence-trough refinement.

Does NOT modify src/voices/ (originals remain untouched and backed up in backups/voices-original/).
"""
import json
import re
import shutil
import subprocess
from pathlib import Path
import numpy as np
import imageio_ffmpeg

ROOT = Path(r"c:\Users\sindh\OneDrive\Desktop\a-christmas-story")
TRANSCRIPTS_PATH = Path(r"C:\Users\sindh\.gemini\antigravity\brain\b0f329ee-1355-4d67-b72b-39d7ca3ae1ba\scratch\voice_transcripts.json")
PROD_DIR = ROOT / "public" / "audio" / "dialogue"
REGISTRY_PATH = PROD_DIR / "manifest.json"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# Authoritative mapping of every ElevenLabs source file -> ordered dialogue entries inside it.
# Each entry: (clip_id, prod_character, speaker_label, scene, exact_game_text, anchor_start_words, anchor_end_words)
SPLIT_PLAN = {
    # --- ELFIE (3 files, 16 clips) ---
    "elfie/ElevenLabs_2026-12-01T08_15_40_Riya Rao - Tender, Romantic Companion_pvc_s50_v3.mp3": [
        ("elfie_letter_01", "elfie", "Elfie", "opening-letter", "Dear whoever finds this,", "dear whoever", "finds this"),
        ("elfie_letter_02", "elfie", "Elfie", "opening-letter", "There's a little town that only seems to remember how to be happy in December.", "there's a little", "in december"),
        ("elfie_letter_03", "elfie", "Elfie", "opening-letter", "Its streets smell like cinnamon, its windows glow long after sunset, and every year, someone wishes upon the star above its Christmas tree.", "its", "christmas tree"),
        ("elfie_letter_04", "elfie", "Elfie", "opening-letter", "But this year, something went wrong.", "but this year", "went wrong"),
        ("elfie_letter_05", "elfie", "Elfie", "opening-letter", "And this is where our story begins.", "and this is", "story begins"),
    ],
    "elfie/ElevenLabs_2026-12-01T08_17_15_Riya Rao - Tender, Romantic Companion_pvc_s50_v3.mp3": [
        ("elfie_popup_01", "elfie", "Elfie", "letter-popup", "Dear Grinch, I know what you intend to do this Christmas.", "dear grinch", "this christmas"),
        ("elfie_popup_02", "elfie", "Elfie", "letter-popup", "You may take the presents. You may silence the bells. You may even steal the star.", "you may take", "the star"),
        ("elfie_popup_03", "elfie", "Elfie", "letter-popup", "But I wonder... can you steal what lives within their hearts?", "but i wonder", "their hearts"),
        ("elfie_popup_04", "elfie", "Elfie", "letter-popup", "Perhaps this winter, you'll discover that Christmas was never yours to take. Some things can only be found when you stop looking for them.", "perhaps this", "for them"),
        ("elfie_popup_05", "elfie", "Elfie", "letter-popup", "Good luck, Grinch. You'll need it.", "good luck", "need it"),
    ],
    "elfie/ElevenLabs_2026-12-01T08_19_13_Riya Rao - Tender, Romantic Companion_pvc_s50_v3.mp3": [
        ("elfie_cottage_hi_intro", "elfie", "Elfie", "cottage", "Hi! I didn't see you standing there!", "hi", "standing there"),
        ("elfie_cottage_come_in_time", "elfie", "Elfie", "cottage", "Come in, come in! You're just in time!", "come in", "in time"),
        ("elfie_cottage_visitor", "elfie", "Elfie", "cottage", "Oh! A visitor! Come in, come in. You look frozen.", "oh", "look frozen"),
        ("elfie_cottage_cocoa_ask", "elfie", "Elfie", "cottage", "I'm making hot chocolate, but I'm out of ingredients. Could you fetch some from the market?", "i'm making", "the market"),
        ("elfie_cottage_market_reminder", "elfie", "Elfie", "cottage", "The market is straight up the main street—just ask the shopkeeper for hot chocolate ingredients.", "the market", "chocolate ingredients"),
        ("elfie_cottage_deliver_wonderful", "elfie", "Elfie", "cottage", "Wonderful! Sit tight, this will only take a moment.", "wonderful", "a moment"),
    ],
    "elfie/ElevenLabs_2026-12-01T10_08_38_Riya Rao - Energetic and Pleasant_pvc_s50_sim75_v4.mp3": [
        ("elfie_cottage_hi_jump", "elfie", "Elfie", "cottage", "HI!", "hi", "hi"),
    ],

    # --- GRINCH (5 files, 21 clips) ---
    "grinch/ElevenLabs_2026-12-01T08_26_28_Yash M – Monster Villain Character_pvc_s50_v3.mp3": [
        ("grinch_cottage_star_thought_01", "grinch", "You (thought)", "cottage", "That star...", "that star", "that star"),
        ("grinch_cottage_star_thought_02", "grinch", "You (thought)", "cottage", "Everyone seems awfully fond of it.", "everyone", "of it"),
        ("grinch_cottage_star_thought_03", "grinch", "You (thought)", "cottage", "I wonder what would happen if it simply... disappeared.", "i wonder", "disappeared"),
        ("grinch_cottage_star_thought_04", "grinch", "You (thought)", "cottage", "No Christmas. No cheer. No annoying little—", "this christmas", "little"),
        ("grinch_cottage_hello", "grinch", "You", "cottage", "...Hello.", "hello", "hello"),
        ("grinch_cottage_act_normal", "grinch", "You (thought)", "cottage", "Right. Act normal.", "right", "normal"),
    ],
    "grinch/ElevenLabs_2026-12-01T08_35_27_Yash M - Respectful Sales Agent_pvc_s50_v3.mp3": [
        ("grinch_murph_where_from", "grinch", "Grinch", "cold-town", "(...Wait. Where did you come from?)", "wait", "come from"),
        ("grinch_murph_warm_embers", "grinch", "Grinch", "cold-town", "(...He's warm. Like the embers before they died.)", "he's warm", "died"),
        ("grinch_town_why_so_sad", "grinch", "Grinch", "cold-town", "(Why is everyone so sad...? It's just Christmas.)", "why is everyone", "christmas"),
        ("grinch_murph_why_happy", "grinch", "Grinch", "cold-town", "(...Why is he all happy?)", "why is he", "happy"),
    ],
    "grinch/ElevenLabs_2026-12-01T08_36_21_Yash M - Respectful Sales Agent_pvc_s50_v3.mp3": [
        ("grinch_rashia_child_alone", "grinch", "Grinch", "rashia-quest", "(A child. Alone. With nothing but a glass of water.)", "a child", "of water"),
        ("grinch_rashia_who_looking_after", "grinch", "Grinch", "rashia-quest", "...Who is looking after you?", "who is", "after you"),
    ],
    "grinch/ElevenLabs_2026-12-01T08_43_56_Yash M - Respectful Sales Agent_pvc_s50_v3.mp3": [
        ("grinch_market_nothing_but_water", "grinch", "Grinch", "rashia-quest", "(...nothing but water.)", "nothing", "water"),
        ("grinch_market_make_soup_myself", "grinch", "Grinch", "rashia-quest", "I'll make the soup myself.", "i'll make", "myself"),
        ("grinch_market_town_colour", "grinch", "Grinch", "rashia-quest", "Huh. The town regained some colour.", "huh", "color"),
        ("grinch_market_only_a_little", "grinch", "Grinch", "rashia-quest", "(Only a little. But it is there.)", "only a little", "is there"),
    ],
    "grinch/ElevenLabs_2026-12-01T09_16_42_Yash M - Respectful Sales Agent_pvc_s50_sim75_v4.mp3": [
        ("grinch_kitchen_how_hard", "grinch", "Grinch", "kitchen", "(Right. Soup. How hard can it be?)", "right", "it be"),
        ("grinch_kitchen_even_the_fox", "grinch", "Grinch", "kitchen", "(...Even the fox knows what she needs.)", "even the fox", "she needs"),
        ("grinch_kitchen_tastes_nothing", "grinch", "Grinch", "kitchen", "(Warm water. Nothing else. It tastes of... nothing.)", "warm water", "of nothing"),
        ("grinch_kitchen_warm", "grinch", "Grinch", "kitchen", "(...Warm.)", "warm", "warm"),
        ("grinch_wish_for_me_too", "grinch", "Grinch", "ending", "(...She wished for me too?)", "she wished", "me too"),
    ],
    "grinch/ElevenLabs_2026-12-01T10_07_48_Yash M – Monster Villain Character_pvc_s50_sim75_v4.mp3": [
        ("grinch_bah_christmas", "grinch", "Grinch", "town", "Bah. Christmas.", "but", "christmas"),
        ("grinch_market_feel_strange", "grinch", "Grinch", "market", "(Why does that feel so... strange?)", "why does", "strange"),
        ("grinch_forest_how_make_soup", "grinch", "Grinch", "forest", "That should be enough. Now... how does one make soup?", "that should", "make soup"),
        ("grinch_kitchen_nice_huh", "grinch", "Grinch", "kitchen", "(...Nice. Huh.)", "nice", "nice"),
    ],

    # --- ARTHUR (1 file, 3 clips) ---
    "arthur/ElevenLabs_2026-12-01T08_30_15_Reyaansh - Sad, Heartbroken Drama Actor_pvc_s50_v3.mp3": [
        ("arthur_market_stale_bread", "arthur", "Arthur", "market", "hello.. I just got back home from the city,, with no wages nor a role. is there any stale bread?", "hello", "stale bread"),
        ("arthur_market_single_coin", "arthur", "Arthur", "market", "Oh, I couldn't... I haven't a single coin.", "oh", "single coin"),
        ("arthur_market_thank_you", "arthur", "Arthur", "market", "Thank you... truly. You have no idea what this means.", "thank you", "this means"),
    ],

    # --- SHOPKEEPER (3 files, 18 clips) ---
    "shopkeeper/ElevenLabs_2026-12-01T08_33_10_Grandma Aurora - Warm, Deep & Loving_pvc_s50_v3.mp3": [
        ("shopkeeper_market_bread_soup", "shopkeeper", "Shopkeeper", "market", "Oh my, yes dear. Take this hot loaf of bread and soup.", "oh my", "and soup"),
        ("shopkeeper_market_nonsense", "shopkeeper", "Shopkeeper", "market", "Nonsense. Nobody walks away from my stall hungry, not on a night like this.", "nonsense", "like this"),
        ("shopkeeper_market_elfie_cocoa", "shopkeeper", "Shopkeeper", "market", "And what can I get for you, dear? ... Here, for Elfie's cocoa. Mind the cold.", "and what", "the cold"),
        ("shopkeeper_market_hurry_back", "shopkeeper", "Shopkeeper", "market", "And here are your hot chocolate ingredients. Hurry back to Elfie before they get cold!", "and here", "get cold"),
    ],
    "shopkeeper/ElevenLabs_2026-12-01T08_40_23_Grandma Aurora - Warm, Deep & Loving_pvc_s50_v3.mp3": [
        ("shopkeeper_rashia_grey_market", "shopkeeper", "Shopkeeper", "rashia-quest", "Oh... it's you again. The market feels so grey lately. What brings you here, dear?", "oh", "here dear"),
        ("shopkeeper_rashia_sick_who", "shopkeeper", "Shopkeeper", "rashia-quest", "Sick? Who, dear? Tell me properly.", "sick", "properly"),
        ("shopkeeper_rashia_what_wrong", "shopkeeper", "Shopkeeper", "rashia-quest", "Rashia? Oh, little Rashia! What is wrong with her?", "russia", "with her"),
        ("shopkeeper_rashia_not_well_how", "shopkeeper", "Shopkeeper", "rashia-quest", "Not well how, dear? Is anyone looking after her?", "not well", "after her"),
        ("shopkeeper_rashia_what_need", "shopkeeper", "Shopkeeper", "rashia-quest", "Oh, that poor child. What does she need?", "oh that", "she need"),
        ("shopkeeper_rashia_something_eat", "shopkeeper", "Shopkeeper", "rashia-quest", "Something to eat? Did she ask for anything in particular, dear?", "something", "particular dear"),
        ("shopkeeper_rashia_poor_thank_you", "shopkeeper", "Shopkeeper", "rashia-quest", "Poor Rashia... Thank you for telling me, dear.", "poor", "me dear"),
        ("shopkeeper_rashia_stripped_joy", "shopkeeper", "Shopkeeper", "rashia-quest", "But I am afraid I am too stripped of joy to make soup right now. Joy is the essence of this flavour, and I have none left to give.", "but i am", "to give"),
        ("shopkeeper_rashia_you_would", "shopkeeper", "Shopkeeper", "rashia-quest", "You... would? Oh, dear. Then wait.", "you", "then wait"),
        ("shopkeeper_rashia_recipe_book", "shopkeeper", "Shopkeeper", "rashia-quest", "Here is my old winter soup book. Everything you need grows in Pinewhistle Wood, just past the market. The path is wide and friendly, dear. You cannot miss it.", "here is", "miss it"),
    ],
    "shopkeeper/ElevenLabs_2026-12-01T09_15_10_Grandma Aurora - Warm, Deep & Loving_pvc_s50_sim75_v4.mp3": [
        ("shopkeeper_cold_01", "shopkeeper", "Shopkeeper", "cold-town", "Oh dear... my soup pot went lukewarm right after you left, and every lamp in the square died.", "oh dear", "square died"),
        ("shopkeeper_cold_02", "shopkeeper", "Shopkeeper", "cold-town", "Poor Arthur just got home to his cabin, and then his window went dark along with the rest of town.", "poor arthur", "of town"),
        ("shopkeeper_cold_03", "shopkeeper", "Shopkeeper", "cold-town", "I've never seen Paschia lose its glow like this. Something awful happened up at Elfie's cottage.", "i've never", "cottage"),
        ("shopkeeper_cold_04", "shopkeeper", "Shopkeeper", "cold-town", "Oh—what a precious little fox you've got there! He's glowing like a tiny piece of the old star.", "oh what", "old star"),
    ],

    # --- RASHIA (3 files, 11 clips) ---
    "rashia/ElevenLabs_2026-12-01T08_38_45_Tara - Gentle Meditation Guide_pvc_s50_v3.mp3": [
        ("rashia_wish_soup", "rashia", "Rashia", "rashia-quest", "...I wish I had a little soup...", "i wish", "little soup"),
        ("rashia_sorry_cant_get_up", "rashia", "Rashia", "rashia-quest", "Oh... hello. Sorry, I can't get up to say hello properly.", "oh hello", "properly"),
        ("rashia_just_me_today", "rashia", "Rashia", "rashia-quest", "Just me, today. It's all right.", "just me", "all right"),
        ("rashia_tell_someone_soup", "rashia", "Rashia", "rashia-quest", "If you're going out... could you tell someone I'd love some soup? Just a little.", "if you're", "a little"),
    ],
    "rashia/ElevenLabs_2026-12-01T09_18_09_Tara - Gentle Meditation Guide_pvc_s50_sim75_v4.mp3": [
        ("rashia_kitchen_hello_fox", "rashia", "Rashia", "kitchen", "Oh... hello, little fox.", "oh hello", "little fox"),
        ("rashia_kitchen_so_warm", "rashia", "Rashia", "kitchen", "You're so warm.", "you're so", "so warm"),
        ("rashia_kitchen_smells_home", "rashia", "Rashia", "kitchen", "...that smells like home.", "that smells", "like home"),
        ("rashia_soup_tastes_home", "rashia", "Rashia", "kitchen", "...It's warm. It tastes like home.", "it's warm", "like home"),
        ("rashia_soup_thank_you", "rashia", "Rashia", "kitchen", "Thank you, Mister Grinch.", "thank you", "grinch"),
        ("rashia_soup_nice_person", "rashia", "Rashia", "kitchen", "Everyone says you're mean. But... you're a nice person. Thank you for making Christmas a little warmer for me.", "everyone", "for me"),
    ],
    "rashia/ElevenLabs_2026-12-01T09_18_50_Tara - Gentle Meditation Guide_pvc_s50_sim75_v4.mp3": [
        ("rashia_wish_tag", "rashia", "Rashia's Wish Tag", "ending", "\"I wish for a warm bowl of soup, and for the Grinch to have a Christmas too.\"", "i wish", "christmas too"),
    ],

    # --- BAKER (2 files, 5 clips) ---
    "baker/ElevenLabs_2026-12-01T08_45_52_Ron - Older American Story Teller_pvc_s50_v3.mp3": [
        ("baker_warm_01", "baker", "Baker", "town", "Fresh gingerbread and warm loaves all evening—nothing beats Paschia in December!", "fresh", "december"),
    ],
    "baker/ElevenLabs_2026-12-01T09_01_39_Ron - Older American Story Teller_pvc_s50_v3.mp3": [
        ("baker_cold_01", "baker", "Baker", "cold-town", "My hearth went stone cold right in the middle of baking... the loaves won't even rise anymore.", "my hearth", "anymore"),
        ("baker_cold_02", "baker", "Baker", "cold-town", "Every lantern on Main Street flickered out all at once, starting from the lane up to Elfie's cottage.", "every lantern", "cottage"),
        ("baker_cold_03", "baker", "Baker", "cold-town", "Without that warm glow, even the scent of cinnamon feels like it vanished into thin air.", "without", "thin air"),
        ("baker_cold_04", "baker", "Baker", "cold-town", "Do you think Elfie is alright up there? Nobody has seen her lamp since the sky went grey.", "do you think", "went gray"),
    ],

    # --- CHILD 1 / PIP (2 files, 5 clips) ---
    "kid1/ElevenLabs_2026-12-01T08_47_00_Laloosh - Engaging & Confident E-Comm_pvc_s50_v3.mp3": [
        ("child1_warm_01", "child_1", "Pip", "town", "Watch out! We're building the biggest snowman on the whole street!", "watch out", "whole street"),
    ],
    "kid1/ElevenLabs_2026-12-01T09_03_15_Laloosh - Engaging & Confident E-Comm_pvc_s50_v3.mp3": [
        ("child1_cold_01", "child_1", "Pip", "cold-town", "Hey... why did all the lights go out? The snow isn't fun anymore, it's just freezing.", "hey", "just freezing"),
        ("child1_cold_02", "child_1", "Pip", "cold-town", "Our snowman doesn't sparkle at all now. Even the bells stopped ringing.", "our snowman", "stop drinking"),
        ("child1_cold_03", "child_1", "Pip", "cold-town", "Is Christmas really gone? I didn't even get to hang my second paper star...", "is christmas", "paper star"),
        ("child1_cold_04", "child_1", "Pip", "cold-town", "Wait—who's that little orange fox following you? He's the only warm thing I've seen all night!", "wait", "all night"),
    ],

    # --- CHILD 2 / MINA (2 files, 5 clips) ---
    "kid2/ElevenLabs_2026-12-01T08_47_44_Mini - Lively Cute Young female Voice_pvc_s50_v3.mp3": [
        ("child2_warm_01", "child_2", "Mina", "town", "Did you see the giant Christmas tree in the market? The star shines all the way to our roof!", "did you see", "our roof"),
    ],
    "kid2/ElevenLabs_2026-12-01T09_04_21_Mini - Lively Cute Young female Voice_pvc_s50_v3.mp3": [
        ("child2_cold_01", "child_2", "Mina", "cold-town", "The giant tree in the market went dark in one blink... it scared me a little.", "the giant", "a little"),
        ("child2_cold_02", "child_2", "Mina", "cold-town", "I kept looking toward Elfie's roof hoping her round attic window would glow again, but it's empty.", "i kept", "it's empty"),
        ("child2_cold_03", "child_2", "Mina", "cold-town", "My mittens are freezing through. Everyone went quiet as soon as the star disappeared.", "my mittens", "star disappeared"),
        ("child2_cold_04", "child_2", "Mina", "cold-town", "If someone finds the light again... do you think our wishes will still come true?", "if someone", "come true"),
    ],

    # --- CAROLER / CLARA (2 files, 5 clips) ---
    "carol/ElevenLabs_2026-12-01T08_49_11_Adela - Neutral, British and Polished_pvc_s50_v3.mp3": [
        ("caroler_warm_01", "caroler", "Clara", "town", "Every lantern we hang makes the winter night feel a little kinder.", "every lantern", "kinder"),
    ],
    "carol/ElevenLabs_2026-12-01T09_08_54_Adela - Neutral, British and Polished_pvc_s50_sim75_v4.mp3": [
        ("caroler_cold_01", "caroler", "Clara", "cold-town", "We were halfway through a carol when the string lights died overhead. Nobody could finish the verse.", "we were", "the verse"),
        ("caroler_cold_02", "caroler", "Clara", "cold-town", "It feels like the whole heart of Paschia just stopped beating for a second.", "it feels", "a second"),
        ("caroler_cold_03", "caroler", "Clara", "cold-town", "I walked past the cottage lane earlier—the golden sparkle over the eaves is completely gone.", "i walked", "completely gone"),
        ("caroler_cold_04", "caroler", "Clara", "cold-town", "I'm still holding my songbook, just in case. Maybe we'll have a reason to sing again.", "i'm still", "sing again"),
    ],

    # --- VILLAGER 1 / HENRIK (sarah folder, 2 files, 5 clips) ---
    "sarah/ElevenLabs_2026-12-01T08_54_07_Sarah - Approachable and Informative_pvc_s50_v3.mp3": [
        ("villager1_warm_01", "villager_1", "Henrik", "town", "The hot cocoa stall smells amazing tonight. Everyone gathers around the big tree.", "the hot", "big tree"),
    ],
    "sarah/ElevenLabs_2026-12-01T09_10_04_Sarah - Approachable and Informative_pvc_s50_sim75_v4.mp3": [
        ("villager1_cold_01", "villager_1", "Henrik", "cold-town", "I tried relighting the braziers in the square, stranger, but the embers just die back to grey ash.", "i tried", "grey ash"),
        ("villager1_cold_02", "villager_1", "Henrik", "cold-town", "First the cottage aura went dark, then every streetlamp down Main Street snuffed out one by one.", "first the", "by one"),
        ("villager1_cold_03", "villager_1", "Henrik", "cold-town", "Paschia's had hard winters before, sure, but I've never felt a cold this hollow.", "pascias", "this hollow"),
        ("villager1_cold_04", "villager_1", "Henrik", "cold-town", "If Elfie's star really was taken, this whole town's going to stay frozen until someone makes it right.", "if elfie", "it right"),
    ],

    # --- VILLAGER 2 / NORA (2 files, 5 clips) ---
    "nora/ElevenLabs_2026-12-01T08_55_17_Clara - Loud, Pushy and Energetic_pvc_s50_v3.mp3": [
        ("villager2_warm_01", "villager_2", "Nora", "town", "My arms are full of ribbons and pine wreaths, and I still want one more mug of cocoa!", "my arms", "of cocoa"),
    ],
    "nora/ElevenLabs_2026-12-01T09_11_11_Clara - Loud, Pushy and Energetic_pvc_s50_sim75_v4.mp3": [
        ("villager2_cold_01", "villager_2", "Nora", "cold-town", "All the market stalls shut down early—the ribbons and wreaths look like faded paper in this light.", "all the", "this light"),
        ("villager2_cold_02", "villager_2", "Nora", "cold-town", "People worked all season just to make one warm week for the kids, and now it's all grey.", "people worked", "all gray"),
        ("villager2_cold_03", "villager_2", "Nora", "cold-town", "Even the hot cocoa stall stopped steaming. Everything feels heavy and still.", "even the", "and still"),
        ("villager2_cold_04", "villager_2", "Nora", "cold-town", "That little fox with you has a spark on his collar... hang onto whatever warmth you've got left.", "that little", "got left"),
    ],

    # --- ELDER / OLD THOMAS (2 files, 5 clips) ---
    "old thomas/ElevenLabs_2026-12-01T08_57_53_Jon Peters - Confident, Gravely, Old_pvc_s50_v3.mp3": [
        ("elder_warm_01", "elder", "Old Thomas", "town", "Paschia doesn't have much, stranger, but at Christmas we make sure nobody goes cold.", "passion", "goes cold"),
    ],
    "old thomas/ElevenLabs_2026-12-01T09_12_30_Jon Peters - Confident, Gravely, Old_pvc_s50_sim75_v4.mp3": [
        ("elder_cold_01", "elder", "Old Thomas", "cold-town", "I remember Paschia before Elfie hung her star... quiet, grey, everyone keeping their heads down.", "i've remembered", "heads down"),
        ("elder_cold_02", "elder", "Old Thomas", "cold-town", "Whatever swept through town came straight down from Elfie's hill. Even the snow slowed down.", "whatever", "slowed down"),
        ("elder_cold_03", "elder", "Old Thomas", "cold-town", "Don't look so guilty—or maybe you should. Funny thing about kindness, though: it never truly dies out.", "don't look", "dies out"),
        ("elder_cold_04", "elder", "Old Thomas", "cold-town", "Listen to that little fox beside you, stranger. Sometimes a small spark is how winter turns back around.", "listen to", "back around"),
    ],
}


def norm_word(w: str) -> str:
    return re.sub(r"[^a-z0-9']+", "", w.lower())


def normalize_text_key(character: str, text: str) -> str:
    cleaned = (
        text.lower()
        .replace("\u2018", "'")
        .replace("\u2019", "'")
        .replace("\u201C", '"')
        .replace("\u201D", '"')
        .replace("\u2014", "-")
        .replace("\u2013", "-")
    )
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return f"{character}::{cleaned}"


def word_matches(actual: str, target: str) -> bool:
    if actual == target:
        return True
    if len(actual) >= 4 and len(target) >= 4 and (target in actual or actual in target):
        return True
    return False


def find_phrase_idx(words_norm: list[str], phrase: str, search_from: int) -> tuple[int, int]:
    tokens = [norm_word(t) for t in phrase.split() if norm_word(t)]
    n = len(tokens)
    for i in range(search_from, len(words_norm) - n + 1):
        if all(word_matches(words_norm[i + j], tokens[j]) for j in range(n)):
            return i, i + n - 1
    # Fallback: match first token only
    for i in range(search_from, len(words_norm)):
        if tokens and word_matches(words_norm[i], tokens[0]):
            return i, i
    raise ValueError(f"Could not locate anchor '{phrase}' from index {search_from} in {words_norm[search_from:search_from+25]}")


def load_pcm_16k(path: Path) -> np.ndarray:
    raw = subprocess.check_output([
        FFMPEG, "-v", "error", "-i", str(path),
        "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "1", "-ar", "16000", "-"
    ])
    return np.frombuffer(raw, dtype=np.float32)


def estimate_noise_floor(pcm: np.ndarray, sr: int = 16000) -> float:
    """Estimates the quiet room-tone RMS floor using the 10th percentile of 20ms frames."""
    win = max(1, int(0.02 * sr))
    n_frames = len(pcm) // win
    if n_frames < 4:
        return 0.002
    frames = pcm[: n_frames * win].reshape(n_frames, win)
    rms = np.sqrt(np.mean(frames * frames, axis=1))
    return float(np.percentile(rms, 10))


def detect_true_speech_end(pcm: np.ndarray, raw_end: float, max_limit: float, noise_floor: float, sr: int = 16000) -> float:
    """
    Walks forward from Whisper's word.end up to max_limit and finds the true end of
    vocal energy (preserving quiet final consonants, soft vowels, and trailing breaths).
    """
    if max_limit <= raw_end + 0.02:
        return raw_end
    threshold = max(noise_floor * 3.0, 0.0065)
    win = max(1, int(0.02 * sr))
    step = max(1, int(0.01 * sr))
    i0 = max(0, int(raw_end * sr))
    i1 = min(len(pcm), int(max_limit * sr))
    last_voiced = raw_end
    consecutive_quiet = 0
    for idx in range(i0, max(i0, i1 - win), step):
        seg = pcm[idx:idx + win]
        rms = float(np.sqrt(np.mean(seg * seg)))
        if rms >= threshold:
            last_voiced = (idx + win) / sr
            consecutive_quiet = 0
        else:
            consecutive_quiet += 1
            # Stop scanning after 350ms of sustained room-floor silence so we never pick up the next line's breath
            if consecutive_quiet >= 35:
                break
    return min(max_limit, max(raw_end, last_voiced))


def find_quietest_point(pcm: np.ndarray, t_a: float, t_b: float, sr: int = 16000) -> float:
    """Finds the quietest 20ms RMS trough between t_a and t_b to avoid ever clipping speech."""
    if t_b <= t_a + 0.03:
        return (t_a + t_b) * 0.5
    i0 = max(0, int(t_a * sr))
    i1 = min(len(pcm), int(t_b * sr))
    win = max(1, int(0.02 * sr))
    if i1 - i0 <= win:
        return (t_a + t_b) * 0.5
    best_t = (t_a + t_b) * 0.5
    best_e = float("inf")
    step = max(1, win // 2)
    for idx in range(i0, i1 - win, step):
        seg = pcm[idx:idx + win]
        e = float(np.mean(seg * seg))
        if e < best_e:
            best_e = e
            best_t = (idx + win * 0.5) / sr
    return best_t


def export_clip(src_mp3: Path, dst_mp3: Path, start_s: float, end_s: float, speech_end_s: float):
    """
    Exports a single dialogue clip preserving the complete spoken sentence and applying
    an adaptive raised-cosine (hsin) fade-out strictly AFTER speech_end_s.
    """
    dst_mp3.parent.mkdir(parents=True, exist_ok=True)
    dur = max(0.18, end_s - start_s)
    speech_end_rel = max(0.05, min(dur, speech_end_s - start_s))
    tail = max(0.0, dur - speech_end_rel)

    filters = []
    # Only apply an ultra-brief 5ms anti-click micro-fade at start when cutting mid-file
    if start_s > 0.01:
        filters.append("afade=t=in:st=0:d=0.005:curve=hsin")

    pad_sec = 0.0
    if tail < 0.13:
        # Tight boundary: extend cleanly with short silence so fade NEVER touches the final word
        pad_sec = round(0.16 - tail, 3)
        filters.append(f"apad=pad_dur={pad_sec:.3f}")
        total_out = dur + pad_sec
        fade_dur = 0.13
        fade_start = max(speech_end_rel + 0.025, total_out - fade_dur)
    else:
        total_out = dur
        # Adaptive cosine fade strictly within the natural trailing tail (110ms–240ms)
        fade_dur = min(0.24, max(0.11, tail * 0.72))
        fade_start = max(speech_end_rel + 0.035, total_out - fade_dur)
        fade_dur = max(0.08, total_out - fade_start)

    filters.append(f"afade=t=out:st={fade_start:.3f}:d={fade_dur:.3f}:curve=hsin")

    subprocess.check_call([
        FFMPEG, "-v", "error", "-y",
        "-ss", f"{start_s:.3f}",
        "-t", f"{dur:.3f}",
        "-i", str(src_mp3),
        "-vn",
        "-af", ",".join(filters),
        "-acodec", "libmp3lame",
        "-b:a", "192k",
        str(dst_mp3)
    ])
    return round(total_out, 3), round(fade_dur, 3), round(tail + pad_sec, 3)


def main():
    transcripts = json.loads(TRANSCRIPTS_PATH.read_text(encoding="utf-8"))
    by_rel = {f"{t['folder']}/{t['file']}": t for t in transcripts}

    # Clear old audio directory so ONLY freshly segmented ElevenLabs clips ship!
    if PROD_DIR.exists():
        shutil.rmtree(PROD_DIR)
    PROD_DIR.mkdir(parents=True, exist_ok=True)

    by_id = {}
    by_text = {}
    scenes = {}
    entries = []
    total_clips = 0

    for rel_key, plan_items in SPLIT_PLAN.items():
        rec = by_rel.get(rel_key)
        if not rec:
            raise FileNotFoundError(f"Missing transcript for {rel_key}")
        src_path = Path(rec["path"])
        words = rec["words"]
        words_norm = [norm_word(w["word"]) for w in words]
        total_dur = float(rec["duration"])
        pcm = load_pcm_16k(src_path)
        noise_floor = estimate_noise_floor(pcm)

        # Single-line file: preserve complete recording and fade only the trailing room tail
        if len(plan_items) == 1:
            clip_id, char_id, speaker, scene, text, _, _ = plan_items[0]
            dst = PROD_DIR / char_id / f"{clip_id}.mp3"
            last_word_end = float(words[-1]["end"]) if words else max(0.1, total_dur - 0.15)
            speech_end = detect_true_speech_end(pcm, last_word_end, total_dur, noise_floor)
            dur, fade_d, tail_d = export_clip(src_path, dst, 0.0, total_dur, speech_end)
            url = f"/audio/dialogue/{char_id}/{clip_id}.mp3"
            by_id[clip_id] = url
            by_id[f"{char_id}/{clip_id}"] = url
            by_text[normalize_text_key(char_id, text)] = url
            scenes.setdefault(scene, []).append(url)
            entries.append({
                "id": clip_id, "character": char_id, "speaker": speaker, "scene": scene,
                "text": text, "audio": url, "durationSec": dur, "source": rel_key
            })
            total_clips += 1
            print(f"OK [{char_id}] {clip_id} (0.00s -> {total_dur:.2f}s, speechEnd={speech_end:.2f}s, tail={tail_d:.2f}s, fade={fade_d:.2f}s)")
            continue

        # Multi-line file: locate each line's exact start & end word indices sequentially
        bounds = []
        cursor = 0
        for clip_id, char_id, speaker, scene, text, start_anchor, end_anchor in plan_items:
            s_idx, s_end = find_phrase_idx(words_norm, start_anchor, cursor)
            e_start, e_idx = find_phrase_idx(words_norm, end_anchor, s_idx)
            if e_idx < s_end:
                e_start, e_idx = find_phrase_idx(words_norm, end_anchor, s_end)
            bounds.append((s_idx, e_idx))
            cursor = e_idx + 1

        # Pass 1: detect true waveform speech_end for every line without chopping trailing consonants/breaths
        true_speech_ends = []
        for idx, (s_idx, e_idx) in enumerate(bounds):
            raw_end = float(words[e_idx]["end"])
            if idx == len(bounds) - 1:
                max_limit = total_dur
            else:
                next_start = float(words[bounds[idx + 1][0]]["start"])
                max_limit = max(raw_end, next_start - 0.065)
            sp_end = detect_true_speech_end(pcm, raw_end, max_limit, noise_floor)
            true_speech_ends.append(sp_end)

        # Pass 2: compute clean cut_starts & cut_ends using quietest RMS troughs between true_speech_end and next_start
        cut_starts = []
        cut_ends = []
        for idx, (s_idx, e_idx) in enumerate(bounds):
            raw_start = float(words[s_idx]["start"])
            sp_end = true_speech_ends[idx]

            if idx == 0:
                c_start = max(0.0, raw_start - 0.08)
            else:
                prev_sp_end = true_speech_ends[idx - 1]
                trough = find_quietest_point(pcm, prev_sp_end, raw_start)
                c_start = max(trough, raw_start - 0.09)

            if idx == len(bounds) - 1:
                c_end = min(total_dur, sp_end + 0.36)
            else:
                next_start = float(words[bounds[idx + 1][0]]["start"])
                safe_next = max(sp_end + 0.02, next_start - 0.055)
                trough = find_quietest_point(pcm, sp_end, safe_next)
                # Preserve generous natural decay tail (up to +0.32s) without ever crossing into next line
                c_end = min(safe_next, max(trough, min(safe_next, sp_end + 0.28)))

            if c_end <= c_start + 0.15:
                c_end = min(total_dur, sp_end + 0.14)

            cut_starts.append(c_start)
            cut_ends.append(c_end)

        for idx, (clip_id, char_id, speaker, scene, text, _, _) in enumerate(plan_items):
            s_t = cut_starts[idx]
            e_t = cut_ends[idx]
            sp_end = true_speech_ends[idx]
            dst = PROD_DIR / char_id / f"{clip_id}.mp3"
            dur, fade_d, tail_d = export_clip(src_path, dst, s_t, e_t, sp_end)
            url = f"/audio/dialogue/{char_id}/{clip_id}.mp3"
            by_id[clip_id] = url
            by_id[f"{char_id}/{clip_id}"] = url
            by_text[normalize_text_key(char_id, text)] = url
            scenes.setdefault(scene, []).append(url)
            entries.append({
                "id": clip_id, "character": char_id, "speaker": speaker, "scene": scene,
                "text": text, "audio": url, "durationSec": dur, "source": rel_key
            })
            total_clips += 1
            print(f"OK [{char_id}] {clip_id} ({s_t:.2f}s -> {e_t:.2f}s, speechEnd={sp_end:.2f}s, tail={tail_d:.2f}s, fade={fade_d:.2f}s)")

    manifest = {
        "version": 2,
        "source": "ElevenLabs Studio Recordings (src/voices)",
        "recordedLines": total_clips,
        "byId": by_id,
        "byText": by_text,
        "scenes": scenes,
        "entries": entries
    }
    REGISTRY_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"\nSUCCESS: Created {total_clips} individual ElevenLabs dialogue clips -> {REGISTRY_PATH}")


if __name__ == "__main__":
    main()
