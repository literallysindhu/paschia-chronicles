import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import narration from './data/narration.json';
import dialogue from './data/dialogue.json';
import marketCutsceneJson from './data/cutscenes/market.json';
import rashiaSoupJson from './data/quests/rashiaSoup.json';
import forestQuestJson from './data/quests/forestIngredients.json';
import cookSoupJson from './data/quests/cookSoup.json';
import { FOREST_CONFIG, sampleForestTerrainHeight } from './data/forestConfig';
import { KITCHEN_VISUAL_CONFIG } from './data/rashiaKitchenConfig';
import { EYE_HEIGHT } from './config';
import { Player } from './game/Player';
import { InteractionSystem } from './game/Interaction';
import { DullTownEffect, fade } from './game/Fx';
import { CookingActionOutcome, CookingManager, KitchenStationId } from './game/CookingManager';
import { WaterSystem } from './game/WaterSystem';
import { playMemoryFlashback3D, prewarmMemoryActors } from './game/MemoryFlashback';
import { UnderwaterReflectionCinematic } from './game/UnderwaterReflectionCinematic';
import { playStorybookIntro } from './game/StorybookIntro';
import { KitchenPreloader, preUploadObjectTextures } from './game/KitchenPreloader';
import memorySeqJson from './data/quests/memorySequence.json';
import loadingHintsJson from './data/kitchenLoadingHints.json';
import {
  addInventoryItem,
  allIngredientsGathered,
  flags,
  FOREST_INGREDIENT_FLAG_KEYS,
  ForestIngredientFlagKey,
  getGatheredIngredientCount,
  hiddenNote,
  inventory,
  phaseTwoState,
  resetFlags
} from './data/flags';
import { ForestIngredientSpot } from './entities/Forest';
import { createWorld, World } from './scenes/World';
import { SceneManager } from './scenes/SceneManager';
import { UI, DialogueLine } from './ui/UI';
import { VoiceManager } from './game/VoiceManager';
import { AssetRegistry } from './game/AssetRegistry';
import { BootLoaderScreen } from './ui/BootLoaderScreen';
import { PerfOverlay } from './ui/PerfOverlay';
import { DialogueChoices, DialogueChoiceNode } from './ui/DialogueChoices';
import { RecipeBookUI } from './ui/RecipeBookUI';
import { ObjectiveManager, ObjectiveTarget, ObjectiveTargets } from './game/Objectives';
import { ObjectiveTrail } from './game/ObjectiveTrail';
import { Radar } from './ui/Radar';
import { AudioManager } from './game/Audio';
import { CutsceneDefinition, CutsceneDirector } from './game/CutsceneDirector';
import {
  SaveManager,
  SaveRecord,
  SaveSnapshot,
  SOUP_CHECKPOINT_FILE,
  SOUP_DELIVERED_CHECKPOINT_FILE,
  STOLEN_CHRISTMAS_FILE
} from './game/SaveManager';
import { SaveDirectoryUI } from './ui/SaveDirectoryUI';
import { TitleScreen } from './ui/TitleScreen';
import { LetterPopupUI } from './ui/LetterPopupUI';
import { ChapterEndingUI } from './ui/ChapterEndingUI';
import { WelcomeScreen } from './ui/WelcomeScreen';
import { TOWN_LAYOUT } from './data/townLayout';
import {
  createMemoryFlashDataUrl,
  createRashiaFlashPortraitDataUrl,
  NpcExpressionState,
  preloadWorldTextures,
  StationIconKind
} from './game/Textures';
import { preloadKitchenManifest } from './assets/manifest';

const appEl = document.querySelector<HTMLElement>('#app')!;
appEl.classList.add('menu-active');
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const kitchenVignette = document.querySelector<HTMLElement>('#kitchen-vignette')!;

const objectiveHud = document.querySelector<HTMLElement>('#objective')!;
const objectiveLabelEl = document.querySelector<HTMLElement>('#objective-label')!;
const objectiveText = document.querySelector<HTMLElement>('#objective-text')!;
const objectiveCountEl = document.querySelector<HTMLElement>('#objective-count')!;
const objectiveProgressWrapEl = document.querySelector<HTMLElement>('#objective-progress-wrap')!;
const objectiveProgressFillEl = document.querySelector<HTMLElement>('#objective-progress-fill')!;
const questTrackerEl = document.querySelector<HTMLElement>('#quest-tracker')!;
const objectiveHint = document.querySelector<HTMLElement>('#objective-hint')!;
const questBannerEl = document.querySelector<HTMLElement>('#quest-banner')!;
const questBannerTitleEl = document.querySelector<HTMLElement>('#quest-banner-title')!;
const redVignetteEl = document.querySelector<HTMLElement>('#red-vignette')!;
const rashiaFlashEl = document.querySelector<HTMLElement>('#rashia-flash')!;
const rashiaFlashImg = document.querySelector<HTMLImageElement>('#rashia-flash-img')!;
const rashiaFlashCaptionEl = document.querySelector<HTMLElement>('#rashia-flash-caption')!;
const memoryCaptionEl = document.querySelector<HTMLElement>('#memory-caption')!;
const joyRealizationEl = document.querySelector<HTMLElement>('#joy-realization-overlay')!;
const barkSubtitleEl = document.querySelector<HTMLElement>('#bark-subtitle')!;
const cookingHudEl = document.querySelector<HTMLElement>('#cooking-hud')!;
const cookingHudToggleEl = document.querySelector<HTMLElement>('#cooking-hud-toggle')!;
const cookingHudCountEl = document.querySelector<HTMLElement>('#cooking-hud-count')!;
const cookingHudCaretEl = document.querySelector<HTMLElement>('#cooking-hud-caret')!;
const cookingHudWayfindingEl = document.querySelector<HTMLElement>('#cooking-hud-wayfinding')!;
const cookingHudListEl = document.querySelector<HTMLElement>('#cooking-hud-list')!;
const kitchenKeybindStripEl = document.querySelector<HTMLElement>('#kitchen-keybind-strip')!;
const lookAroundLayerEl = document.querySelector<HTMLElement>('#look-around-layer')!;
const controlsHintEl = document.querySelector<HTMLElement>('#controls-hint')!;
const warningModalEl = document.querySelector<HTMLElement>('#warning-modal')!;
const warningTitleEl = document.querySelector<HTMLElement>('#warning-title')!;
const warningBodyEl = document.querySelector<HTMLElement>('#warning-body')!;
const warningAcceptBtn = document.querySelector<HTMLButtonElement>('#warning-accept-btn')!;
const exposureOverlayEl = document.querySelector<HTMLElement>('#exposure-overlay')!;
const exposureTitleEl = document.querySelector<HTMLElement>('#exposure-title')!;
const exposureTryAgainBtn = document.querySelector<HTMLButtonElement>('#exposure-try-again')!;
const exposureMainMenuBtn = document.querySelector<HTMLButtonElement>('#exposure-main-menu')!;
const saveOpenRecipeBtn = document.querySelector<HTMLButtonElement>('#save-open-recipe-btn')!;
const gatherRingEl = document.querySelector<HTMLElement>('#gather-ring')!;
const gatherRingFill = document.querySelector<SVGCircleElement>('#gather-ring-fill')!;
const waypoint = document.querySelector<HTMLElement>('#waypoint')!;
const waypointDistance = waypoint.querySelector('span')!;
const chapterOverlayEl = document.querySelector<HTMLElement>('#chapter-transition-overlay')!;
const chapterFrostCanvas = document.querySelector<HTMLCanvasElement>('#chapter-frost-canvas')!;
const chapterFrostVignette = document.querySelector<HTMLElement>('#chapter-frost-vignette')!;
const chapterTitleStage = document.querySelector<HTMLElement>('#chapter-title-stage')!;
const chapterRomanEl = document.querySelector<HTMLElement>('#chapter-roman')!;
const chapterTitleEl = document.querySelector<HTMLElement>('#chapter-title')!;
const chapterSubtitleEl = document.querySelector<HTMLElement>('#chapter-subtitle')!;
const skipHintEl = document.querySelector<HTMLElement>('#skip-hint')!;
const skipFillEl = document.querySelector<HTMLElement>('#skip-fill')!;
const menuResumeBtn = document.querySelector<HTMLButtonElement>('#menu-resume')!;
const menuExitBtn = document.querySelector<HTMLButtonElement>('#menu-exit')!;
const menuContinueP2Btn = document.querySelector<HTMLButtonElement>('#menu-continue-p2')!;
const enterModalEl = document.querySelector<HTMLElement>('#enter-modal')!;
const enterYesBtn = document.querySelector<HTMLButtonElement>('#enter-yes-btn')!;
const enterNoBtn = document.querySelector<HTMLButtonElement>('#enter-no-btn')!;

let activeBootLoader: BootLoaderScreen | null = null;
function setLoadingProgress(pct: number, status: string) {
  activeBootLoader?.update({
    requested: 6,
    downloaded: Math.round((pct / 100) * 6),
    loaded: Math.round((pct / 100) * 6),
    initialized: Math.round((pct / 100) * 6),
    failed: 0,
    progress: pct,
    stageLabel: status,
    activeGroup: 'core',
    errors: []
  });
}

const nextFrame = () =>
  new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

async function boot() {
  const bootLoader = new BootLoaderScreen();
  activeBootLoader = bootLoader;
  bootLoader.show();
  const welcomeScreen = new WelcomeScreen();
  let bootReady = false;
  const openingCreditsEl = document.querySelector<HTMLElement>('#opening-credits')!;
  const openingCreditTextEl = document.querySelector<HTMLElement>('#opening-credit-text')!;
  const openingCreditsSkipBtn = document.querySelector<HTMLButtonElement>('#opening-credits-skip')!;
  setLoadingProgress(8, 'Preparing Paschia...');
  await nextFrame();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // Cap initial DPR at 1.35 for crisp visuals with smooth 60fps headroom
  const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Static moonlight shadows are baked once during loading for huge FPS gains
  renderer.shadowMap.autoUpdate = false;

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.rotation.order = 'YXZ';
  const player = new Player(camera, document.body);
  const interactions = new InteractionSystem();
  const ui = new UI();
  const audio = new AudioManager();
  const voiceManager = new VoiceManager(audio);
  ui.setVoiceManager(voiceManager);
  welcomeScreen.attachAudio(audio);
  ui.showMenu(false);
  appEl.classList.remove('menu-active');
  const dull = new DullTownEffect();
  const objectiveManager = new ObjectiveManager();
  const director = new CutsceneDirector();
  const saveManager = new SaveManager();
  const dialogueChoices = new DialogueChoices(voiceManager);
  const recipeBookUI = new RecipeBookUI(audio);
  const cookingManager = new CookingManager();
  const waterSystem = new WaterSystem();
  const kitchenPreloader = new KitchenPreloader();
  const titleScreen = new TitleScreen(audio, voiceManager);
  const letterPopupUI = new LetterPopupUI(audio, voiceManager);
  const chapterEndingUI = new ChapterEndingUI(audio);

  const assetRegistry = new AssetRegistry();
  let world!: World;
  assetRegistry.registerMany([
    {
      id: 'opening-bgm-and-voice',
      group: 'opening-cinematic',
      label: 'Gathering Christmas magic...',
      critical: false,
      weight: 1.2,
      run: async () => {
        await Promise.all([
          audio.bgm.preloadTrack('stars-journey'),
          voiceManager.preloadScene('opening-letter')
        ]);
      }
    },
    {
      id: 'world-and-kitchen-textures',
      group: 'elfie-cottage',
      label: 'Warming the cottages...',
      critical: true,
      weight: 1.5,
      run: () => {
        preloadWorldTextures();
        preloadKitchenManifest();
      }
    },
    {
      id: 'paschia-and-forest-world',
      group: 'pinewhistle-wood',
      label: 'Preparing the forest...',
      critical: true,
      weight: 3.0,
      run: () => {
        world = createWorld();
      }
    }
  ]);

  await assetRegistry.loadAll(snap => {
    // Map registry stages cleanly into 12%..74% of the overall boot progress bar
    const scaled = 12 + Math.round(snap.progress * 0.62);
    setLoadingProgress(scaled, snap.stageLabel);
  });
  const ambientSpeakerMap: Record<string, string> = {
    baker: 'baker',
    child1: 'child_1',
    child2: 'child_2',
    caroler: 'caroler',
    villager1: 'villager_1',
    villager2: 'villager_2',
    elder: 'elder'
  };
  // Immediately reset all character mouths whenever voice playback stops or switches speaker
  voiceManager.onSpeakingChange(speaking => {
    if (!speaking) {
      world.sindhu.resetSpeechMouth();
      world.shop.resetSpeechMouth();
      world.arthur.resetSpeechMouth();
      world.rashiaHouse.rashia.resetSpeechMouth();
      world.murph.resetSpeechMouth();
      for (const npc of world.ambientNpcs) {
        npc.sprite.resetSpeechMouth();
      }
    }
  });
  const manager = new SceneManager(camera, player, world, interactions);

  // Add camera to scene so first-person cooking viewmodels (knife, spoon, carried soup bowl) render cleanly without clipping!
  world.scene.add(camera);
  const cameraRig = new THREE.Group();
  camera.add(cameraRig);

  // Viewmodel 1: Kitchen chopping knife (brief chop motion on Step 3)
  const knifeViewmodel = new THREE.Group();
  const vmKnifeBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.008, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd4dce6, metalness: 0.78, roughness: 0.24 })
  );
  vmKnifeBlade.position.set(0, 0, -0.09);
  const vmKnifeHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.024, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.84 })
  );
  vmKnifeHandle.position.set(0, 0, 0.04);
  knifeViewmodel.add(vmKnifeBlade, vmKnifeHandle);
  knifeViewmodel.position.set(0.24, -0.22, -0.46);
  knifeViewmodel.visible = false;
  cameraRig.add(knifeViewmodel);

  // Viewmodel 2: Honey-wood stirring spoon (equippable from the utensil rail left of the stove, animates in circles on Step 6!)
  const spoonViewmodel = new THREE.Group();
  const vmSpoonMat = new THREE.MeshStandardMaterial({ color: 0xd49b56, roughness: 0.64 });
  const vmSpoonHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.36, 8), vmSpoonMat);
  vmSpoonHandle.rotation.x = Math.PI * 0.42;
  const vmSpoonHead = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), vmSpoonMat);
  vmSpoonHead.scale.set(0.95, 0.36, 1.4);
  vmSpoonHead.position.set(0, -0.055, -0.18);
  spoonViewmodel.add(vmSpoonHandle, vmSpoonHead);
  spoonViewmodel.position.set(0.24, -0.22, -0.46);
  spoonViewmodel.visible = false;
  cameraRig.add(spoonViewmodel);

  // Viewmodel 3: Carried bowl of Rashia's steaming golden soup (mounted inside collision radius -> zero wall/door clipping!)
  const carriedSoupViewmodel = new THREE.Group();
  const vmBowlMat = new THREE.MeshStandardMaterial({ color: 0xebe0cd, roughness: 0.52 });
  const vmBowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.072, 0.095, 16), vmBowlMat);
  const vmSoupFill = new THREE.Mesh(
    new THREE.CylinderGeometry(0.102, 0.098, 0.014, 16),
    new THREE.MeshStandardMaterial({
      color: 0xf4c356,
      emissive: 0xd98c24,
      emissiveIntensity: 0.58,
      roughness: 0.25
    })
  );
  vmSoupFill.position.y = 0.034;
  const vmBowlSpoon = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.16), vmSpoonMat);
  vmBowlSpoon.position.set(0.05, 0.058, -0.02);
  vmBowlSpoon.rotation.set(-0.35, 0.4, 0.2);
  const vmSoupLight = new THREE.PointLight(0xffcf6e, 0.65, 2.2, 2);
  vmSoupLight.position.set(0, 0.12, 0);
  const vmSteamPuffs: THREE.Mesh[] = [];
  const vmSteamGeo = new THREE.SphereGeometry(0.018, 7, 6);
  const vmSteamMat = new THREE.MeshBasicMaterial({ color: 0xffe8a8, transparent: true, opacity: 0.36, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(vmSteamGeo, vmSteamMat);
    carriedSoupViewmodel.add(puff);
    vmSteamPuffs.push(puff);
  }
  carriedSoupViewmodel.add(vmBowlOuter, vmSoupFill, vmBowlSpoon, vmSoupLight);
  carriedSoupViewmodel.position.set(0.24, -0.24, -0.52);
  carriedSoupViewmodel.visible = false;
  cameraRig.add(carriedSoupViewmodel);

  // Viewmodel 4: Dripping tin/brass water ladle (shown during Step 2 when carrying water from bucket to pot!)
  const ladleViewmodel = new THREE.Group();
  const vmLadleMat = new THREE.MeshStandardMaterial({ color: 0xa4adb8, metalness: 0.72, roughness: 0.34 });
  const vmLadleHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.34, 8), vmLadleMat);
  vmLadleHandle.rotation.x = Math.PI * 0.42;
  const vmLadleCup = new THREE.Mesh(
    new THREE.SphereGeometry(0.056, 12, 8, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58),
    vmLadleMat
  );
  vmLadleCup.position.set(0, -0.05, -0.17);
  const vmLadleWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.048, 12),
    new THREE.MeshStandardMaterial({ color: 0x6cb8e2, roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.88 })
  );
  vmLadleWater.rotation.x = -Math.PI / 2;
  vmLadleWater.position.set(0, -0.046, -0.17);
  const vmLadleDrop = new THREE.Mesh(
    new THREE.SphereGeometry(0.009, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x9ed8f8, transparent: true, opacity: 0.82 })
  );
  vmLadleDrop.position.set(0, -0.1, -0.17);
  ladleViewmodel.add(vmLadleHandle, vmLadleCup, vmLadleWater, vmLadleDrop);
  ladleViewmodel.position.set(0.22, -0.21, -0.46);
  ladleViewmodel.visible = false;
  cameraRig.add(ladleViewmodel);

  // Wire Rashia's procedural bedside cough, sniffle & soft happy giggle audio + soft-focus flash portraits
  world.rashiaHouse.onCough = () => audio.playRashiaCough();
  world.rashiaHouse.onSniffle = () => audio.playRashiaSniffle();
  world.rashiaHouse.onGiggle = () => audio.playSoftGiggle();
  const defaultRashiaFlashUrl = createRashiaFlashPortraitDataUrl();
  const memoryFlashUrls: Record<'arthur' | 'sindhu' | 'children' | 'rashia', string> = {
    arthur: createMemoryFlashDataUrl('arthur'),
    sindhu: createMemoryFlashDataUrl('sindhu'),
    children: createMemoryFlashDataUrl('children'),
    rashia: createMemoryFlashDataUrl('rashia')
  };
  rashiaFlashImg.src = defaultRashiaFlashUrl;

  // Wire Pinewhistle Wood ambient wildlife & stream audio cues
  world.forest.onBirdChirp = () => audio.playBirdChirp();
  world.forest.onOwlHoot = () => audio.playOwlHoot();
  world.forest.onWoodpecker = () => audio.playWoodpeckerTap();
  world.forest.onStreamTrickle = () => audio.playStreamTrickle();

  setLoadingProgress(80, 'Lighting the stars...');
  await nextFrame();
  const objectiveTrail = new ObjectiveTrail(world.scene);
  const radar = new Radar(world.landmarks);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(window.innerWidth, window.innerHeight);
  const renderPass = new RenderPass(world.scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth * 0.3)), Math.max(1, Math.floor(window.innerHeight * 0.3))),
    0.42,
    0.55,
    0.86
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  camera.position.copy(world.spawn);
  camera.lookAt(0, EYE_HEIGHT, 24);

  setLoadingProgress(93, 'Almost ready...');
  await nextFrame();
  // Pre-compile all WebGL shaders & bake the static moonlight shadow map behind the loading screen
  renderer.shadowMap.needsUpdate = true;
  renderer.compile(world.scene, camera);
  composer.render();

  setLoadingProgress(100, 'Almost ready...');
  await nextFrame();

  let cachedViewW = window.innerWidth;
  let cachedViewH = window.innerHeight;
  addEventListener('resize', () => {
    cachedViewW = window.innerWidth;
    cachedViewH = window.innerHeight;
    const width = cachedViewW;
    const height = cachedViewH;
    const ratio = Math.min(window.devicePixelRatio || 1, dynamicDpr);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.3)), Math.max(1, Math.floor(height * 0.3)));
  });

  let last = performance.now();
  let lastRadarUpdate = 0;
  let lastWaypointRaycast = 0;
  let waypointBlocked = false;
  let inCottage = false;
  let inRashiaHouse = false;
  let rashiaPorchPromptCooldown = 0;
  let busy = false;
  let pausedInMenu = false;
  let runToken = 0;
  let murphCutsceneActive = false;
  let waitingForPetResolve: (() => void) | null = null;
  const coldDialogueCursor = new Map<string, number>();
  const TOTAL_TOWNSFOLK = world.ambientNpcs.length + 1; // 7 street townsfolk + Shopkeeper = 8

  const letterboxTopEl = document.querySelector<HTMLElement>('#letterbox-top')!;
  const letterboxBottomEl = document.querySelector<HTMLElement>('#letterbox-bottom')!;
  const warmVignetteEl = document.querySelector<HTMLElement>('#warm-vignette')!;

  // Smooth warmth transition (1 = lit festive Paschia, 0 = dull cold stolen Christmas)
  let currentWarmth = 1;
  let targetWarmth = 1;
  let colourWaveSyncTimer = 0;
  let questBannerTimer: number | undefined;
  let rashiaRepeatCursor = 0;
  let warningResolve: (() => void) | null = null;
  let exposureActive = false;

  // Forest gathering Hold-E state, Murph idle hint timer & ambient forest music tracking
  let holdingGatherKey = false;
  let activeGatherSpot: ForestIngredientSpot | null = null;
  let gatherElapsed = 0;
  let gatherPuffCooldown = 0;
  let murphHintSpot: ForestIngredientSpot | undefined;
  let idleHintElapsed = 0;
  let idleHintLastPos = new THREE.Vector3();
  let idleHintMode: 'normal' | 'fast' | 'off' = 'normal';
  let forestBgmActive = false;
  let murphGreetedAtArch = false;
  const GATHER_RING_CIRC = 125.66;

  // Kitchen Hold-E state, viewmodel animations, Look-Around assist, Cooking HUD & Murph bedside state
  type KitchenHoldKey = KitchenStationId | 'waterBarrel';
  let activeKitchenHold: {
    station: KitchenHoldKey;
    duration: number;
    elapsed: number;
    sfxCooldown: number;
    graceElapsed: number;
  } | null = null;
  let eKeyHeld = false;
  const pausedHoldElapsed = new Map<string, number>();
  let knifeAnimTime = 0;
  let spoonEquipped = false;
  let viewmodelAge = 0;
  let barkTimer: number | undefined;
  let lookAroundTimer = 0;
  let kitchenIdleTimer = 0;
  let kitchenIdleLastPos = new THREE.Vector3();
  let kitchenHintBoosted = false;
  let firstCookHintShown = false;
  let cutscenePerfActive = false;
  let dynamicDpr = Math.min(window.devicePixelRatio || 1, 1.35);
  let directRenderMode = false;
  let emaFrameMs = 16.6;
  let lastDrsAdjustMs = 0;
  const perfOverlay = new PerfOverlay();
  const underwaterReflection = new UnderwaterReflectionCinematic();
  const waypointProjScratch = new THREE.Vector3();
  let lastWaypointDistM = -1;
  function renderFrame() {
    if (directRenderMode) {
      renderer.render(world.scene, camera);
    } else {
      composer.render();
    }
  }
  function applyAdaptiveDpr(targetRatio: number) {
    const clamped = Math.max(0.8, Math.min(window.devicePixelRatio || 1, targetRatio));
    if (Math.abs(clamped - dynamicDpr) < 0.04) return;
    dynamicDpr = clamped;
    renderer.setPixelRatio(clamped);
    composer.setPixelRatio(clamped);
    bloomPass.resolution.set(
      Math.max(1, Math.floor(cachedViewW * 0.3)),
      Math.max(1, Math.floor(cachedViewH * 0.3))
    );
  }
  function setCutscenePerfMode(active: boolean, _label = 'gameplay') {
    if (active === cutscenePerfActive) return;
    cutscenePerfActive = active;
    if (active) {
      applyAdaptiveDpr(Math.min(dynamicDpr, 1.1));
    }
  }
  // Pre-allocated scratch helpers to eliminate per-frame GC allocations in loop()
  const forestSurfaceSampler = (pos: THREE.Vector3) => world.forest.sampleIceSurface(pos);
  const murphGuideScratch = new THREE.Vector3();
  const gatheredMapScratch: Record<ForestIngredientFlagKey, boolean> = {
    hasThyme: false,
    hasCarrots: false,
    hasLeeks: false,
    hasPotatoes: false,
    hasMushrooms: false
  };
  const syncGatheredMapScratch = () => {
    gatheredMapScratch.hasThyme = flags.hasThyme;
    gatheredMapScratch.hasCarrots = flags.hasCarrots;
    gatheredMapScratch.hasLeeks = flags.hasLeeks;
    gatheredMapScratch.hasPotatoes = flags.hasPotatoes;
    gatheredMapScratch.hasMushrooms = flags.hasMushrooms;
    return gatheredMapScratch;
  };
  let memoryVisibleActors: string[] = [];
  let memoryFlashbackActive = false;
  let rashiaOrbitAngle = 0;
  const baseControlsHintText = controlsHintEl.textContent ?? '';
  const lookProjScratch = new THREE.Vector3();

  // Pre-allocated 9-step Cooking HUD list items (zero per-frame DOM creation!)
  const cookingHudItems: HTMLLIElement[] = cookSoupJson.stepLabels.map((label, idx) => {
    const li = document.createElement('li');
    li.textContent = `☐ ${idx + 1}. ${label}`;
    cookingHudListEl.appendChild(li);
    return li;
  });
  let lastCookingHudStep = -1;
  let cookingHudCollapsed = window.innerWidth < 1280;
  let cookingHudAutoCollapseTimer = 0;
  let keybindStripAge = 0;

  function setCookingHudCollapsed(collapsed: boolean) {
    cookingHudCollapsed = collapsed;
    cookingHudEl.classList.toggle('collapsed', collapsed);
    cookingHudCaretEl.textContent = collapsed ? '▸' : '▾';
  }
  setCookingHudCollapsed(cookingHudCollapsed);
  cookingHudToggleEl.addEventListener('click', e => {
    e.stopPropagation();
    cookingHudAutoCollapseTimer = 0;
    setCookingHudCollapsed(!cookingHudCollapsed);
  });

  // Pre-allocated pooled Look-Around tool & station label pills (Tab assist — text + thin outline, NO glow!)
  type LookAroundKey = keyof typeof cookSoupJson.lookAround.stationLabels;
  const lookAroundStationOrder: LookAroundKey[] = [
    'firebox',
    'soupPot',
    'spoonRail',
    'woodBox',
    'matches',
    'waterBucket',
    'waterBarrel',
    'prepCounter',
    'mortar',
    'pantry',
    'servingTray'
  ];
  const lookAroundTags = new Map<LookAroundKey, HTMLDivElement>();
  lookAroundStationOrder.forEach(id => {
    const tag = document.createElement('div');
    tag.className = 'look-around-tag';
    tag.textContent = cookSoupJson.lookAround.stationLabels[id];
    lookAroundLayerEl.appendChild(tag);
    lookAroundTags.set(id, tag);
  });

  function hideLookAroundTags() {
    lookAroundTags.forEach(tag => tag.classList.remove('visible'));
  }

  /** Synchronizes interior bloom budget, balanced exposure, active zone culling, and zero-fog interior clarity. */
  function syncInteriorEnvironment() {
    bloomPass.enabled = true;
    world.setActiveZone(inRashiaHouse ? 'rashia' : inCottage ? 'cottage' : 'outdoor');
    if (inRashiaHouse) {
      world.scene.fog = null;
      renderer.toneMappingExposure = KITCHEN_VISUAL_CONFIG.interiorExposure;
      bloomPass.strength = KITCHEN_VISUAL_CONFIG.bloomStrength;
      bloomPass.threshold = KITCHEN_VISUAL_CONFIG.bloomThreshold;
      bloomPass.radius = KITCHEN_VISUAL_CONFIG.bloomRadius;
    } else {
      renderer.toneMappingExposure = 1.12;
      bloomPass.strength = 0.42 * currentWarmth;
      bloomPass.threshold = 0.86;
      bloomPass.radius = 0.55;
      if (currentWarmth < 0.2) dull.apply(world.scene, canvas);
      else dull.remove(world.scene, canvas, world.defaultFog);
    }
  }

  /**
   * Runs the golden "A Bowl for Rashia" preloader with real weighted GPU/shader/texture warm-up tasks
   * so entering Rashia's kitchen, cooking steps, Step 8 memories, and the ending beat never hitch.
   */
  async function runKitchenPreloader(skipIfReady = false) {
    const labels = loadingHintsJson.taskLabels;
    await kitchenPreloader.run(
      [
        {
          id: 'assets',
          label: labels.assets,
          weight: 20,
          run: async () => {
            preloadKitchenManifest();
            if (document.fonts?.ready) {
              await Promise.race([document.fonts.ready, wait(1500)]);
            }
            preUploadObjectTextures(renderer, world.rashiaHouse.group);
            preUploadObjectTextures(renderer, cameraRig);
          }
        },
        {
          id: 'props',
          label: labels.props,
          weight: 20,
          run: () => {
            preUploadObjectTextures(renderer, world.rashiaHouse.rashia);
            preUploadObjectTextures(renderer, world.murph);
            preUploadObjectTextures(renderer, world.tree.group);
            preUploadObjectTextures(renderer, world.forest.group);
            prewarmMemoryActors(renderer);
          }
        },
        {
          id: 'shaders',
          label: labels.shaders,
          weight: 45,
          run: () => {
            // Temporarily show Rashia's House & all viewmodels for 1x1 scissor warm-up compile
            const prevHouseVis = world.rashiaHouse.group.visible;
            const prevRashiaVis = world.rashiaHouse.rashia.visible;
            const prevKnife = knifeViewmodel.visible;
            const prevSpoon = spoonViewmodel.visible;
            const prevLadle = ladleViewmodel.visible;
            const prevSoup = carriedSoupViewmodel.visible;
            world.rashiaHouse.group.visible = true;
            world.rashiaHouse.rashia.visible = true;
            knifeViewmodel.visible = true;
            spoonViewmodel.visible = true;
            ladleViewmodel.visible = true;
            carriedSoupViewmodel.visible = true;

            renderer.compile(world.scene, camera);
            renderer.setScissorTest(true);
            renderer.setScissor(0, 0, 1, 1);
            // Keep festive title screen canvas active ONLY while on the title menu (pauses automatically in gameplay!)
            titleScreen.setActive(manager.mode === 'menu' && !ui.menu.hidden);

            composer.render();
            renderer.setScissorTest(false);

            world.rashiaHouse.group.visible = prevHouseVis;
            world.rashiaHouse.rashia.visible = prevRashiaVis;
            knifeViewmodel.visible = prevKnife;
            spoonViewmodel.visible = prevSpoon;
            ladleViewmodel.visible = prevLadle;
            carriedSoupViewmodel.visible = prevSoup;
          }
        },
        {
          id: 'audio',
          label: labels.audio,
          weight: 15,
          run: () => {
            audio.setCookingLoops(false, 0);
          }
        }
      ],
      { skipIfReady }
    );
  }

  function updateCookingHud(hudVisible: boolean, dt = 0) {
    const step = cookingManager.state.step;
    const show =
      hudVisible &&
      inRashiaHouse &&
      cookingManager.state.introPlayed &&
      step >= 1 &&
      step <= 9 &&
      !recipeBookUI.isOpen();
    cookingHudEl.classList.toggle('visible', show);
    kitchenKeybindStripEl.classList.toggle('visible', show);

    // Eliminate duplicate quest tracker during cooking: compact #cooking-hud is the single quest indicator!
    if (show) {
      objectiveHud.style.display = 'none';
    }

    if (!show) {
      keybindStripAge = 0;
      kitchenKeybindStripEl.classList.remove('dimmed');
      return;
    }

    keybindStripAge += dt;
    kitchenKeybindStripEl.classList.toggle('dimmed', keybindStripAge >= 10);

    if (step !== lastCookingHudStep) {
      const hadPrevStep = lastCookingHudStep >= 1;
      lastCookingHudStep = step;
      cookingHudCountEl.textContent = `${step}/9`;
      cookingHudWayfindingEl.textContent = cookSoupJson.stepWayfinding[step - 1] ?? '';
      for (let i = 0; i < cookingHudItems.length; i++) {
        const stepNum = i + 1;
        const done = step > stepNum;
        const cur = step === stepNum;
        const li = cookingHudItems[i];
        li.className = done ? 'done' : cur ? 'current' : '';
        li.textContent = `${done ? '☑' : '☐'} ${stepNum}. ${cookSoupJson.stepLabels[i]}`;
      }
      // Always stay compact by default so the 3D kitchen stays unobstructed; expand only when toggled!
      if (!hadPrevStep) {
        setCookingHudCollapsed(true);
      } else {
        cookingHudEl.classList.add('step-done');
        window.setTimeout(() => cookingHudEl.classList.remove('step-done'), 550);
      }
      cookingHudAutoCollapseTimer = 0;
    }

    if (cookingHudAutoCollapseTimer > 0 && !cookingHudCollapsed) {
      cookingHudAutoCollapseTimer -= dt;
      if (cookingHudAutoCollapseTimer <= 0) {
        setCookingHudCollapsed(true);
      }
    }
  }

  function getActiveAffordanceTarget(): { station: KitchenStationId | null; icon: StationIconKind | null } {
    const s = cookingManager.state;
    if (!allIngredientsGathered(flags) || !s.introPlayed || s.step <= 0 || s.step >= 10) {
      return { station: null, icon: null };
    }
    if (s.step === 1) {
      if (!s.fireboxOpen) return { station: 'firebox', icon: 'flame' };
      if (!s.kindlingPlaced || s.logsPlaced < 2) return { station: 'woodBox', icon: 'flame' };
      return { station: 'matches', icon: 'flame' };
    }
    if (s.step === 2) {
      if (!waterSystem.state.bucketIceCracked) return { station: 'waterBucket', icon: 'droplet' };
      return waterSystem.state.ladleFull
        ? { station: 'soupPot', icon: 'droplet' }
        : { station: 'waterBucket', icon: 'droplet' };
    }
    if (s.step === 3) return { station: 'prepCounter', icon: 'knife' };
    if (s.step === 4) return { station: 'mortar', icon: 'mortar' };
    if (s.step === 5) return { station: 'soupPot', icon: 'pot' };
    if (s.step === 6) return { station: 'soupPot', icon: 'spoon' };
    if (s.step === 7) return { station: 'soupPot', icon: 'pot' };
    if (s.step === 8) return { station: 'soupPot', icon: 'spoon' };
    return s.bowlFilled ? { station: 'servingTray', icon: 'bowl' } : { station: 'soupPot', icon: 'bowl' };
  }

  function applyMurphBedsideState() {
    const ka = world.rashiaHouse.kitchenAnchors;
    if (inRashiaHouse && phaseTwoState.murphAtBedside) {
      world.murph.setActive(true);
      world.murph.scale.setScalar(1);
      world.murph.setBedsideMode(true, ka.murphBedsideSpot, ka.murphBedsideLookAt);
      world.murph.setBedsideJoyGlow(cookingManager.state.soupHasJoy);
      world.rashiaHouse.setMurphAtBedside(true);
    } else {
      world.murph.setBedsideMode(false);
      world.rashiaHouse.setMurphAtBedside(false);
    }
  }

  function getActiveFloorSampler() {
    if (inCottage) return world.cottageModule.anchors.sampleFloorHeight;
    if (inRashiaHouse) return world.rashiaHouse.kitchenAnchors.sampleFloorHeight;
    return (pos: THREE.Vector3) => sampleForestTerrainHeight(pos.x, pos.z);
  }

  function showRashiaBark(text: string) {
    // Route Rashia's spoken remarks through the single authoritative lower-center #dialogue box!
    if (ui.isDialogueActive() || busy || manager.mode !== 'town') return;
    ui.showAmbientLine('Rashia', text, 3800, false);
  }

  function grantRashiaSoupItem() {
    addInventoryItem({
      id: 'rashia-soup',
      name: "Rashia's Soup",
      description: 'A warm, golden bowl of winter soup cooked with care for Rashia.',
      icon: '🍲'
    });
  }

  function syncKitchenState() {
    const s = cookingManager.state;
    flags.soupHasJoy = s.soupHasJoy;
    flags.soupServed = s.carryingSoup;
    world.rashiaHouse.syncCookingVisuals(s, waterSystem.state);
    world.setRashiaStoveLit(s.stoveLit);
    carriedSoupViewmodel.visible = s.carryingSoup;
    ladleViewmodel.visible = inRashiaHouse && waterSystem.state.ladleFull && !s.carryingSoup && !activeKitchenHold;

    const aff = getActiveAffordanceTarget();
    world.rashiaHouse.setActiveAffordance(aff.station, aff.icon, kitchenHintBoosted);
    world.murph.setBedsideJoyGlow(s.soupHasJoy);

    const bubbleLevel =
      inRashiaHouse && s.stoveLit && (waterSystem.state.potWater > 0 || s.waterLevel >= 0.9)
        ? Math.max(
          waterSystem.state.potHeat * 0.9,
          s.simmerDone || s.step >= 7 ? 1.0 : s.addedBowls.length > 0 ? 0.65 : 0.35
        )
        : 0;
    audio.setCookingLoops(inRashiaHouse && s.stoveLit, bubbleLevel);
    recipeBookUI.refresh(s.step, s.introPlayed);
    syncInteriorEnvironment();
    lastCookingHudStep = -1;
  }

  function setSpoonEquipped(equipped: boolean) {
    spoonEquipped = equipped && inRashiaHouse && !cookingManager.state.carryingSoup;
    world.rashiaHouse.setSpoonInHand(spoonEquipped);
    spoonViewmodel.visible = spoonEquipped;
    if (spoonEquipped) {
      spoonViewmodel.position.set(0.24, -0.22, -0.46);
      spoonViewmodel.rotation.set(0.08, -0.12, 0.06);
    }
  }

  function holdProgressKey(station: KitchenHoldKey): string {
    return `${cookingManager.state.step}:${station}`;
  }

  /** Pauses an in-progress Hold-E interaction without losing its accumulated progress (release E, Recipe Book, blur, pointerlock). */
  function pauseKitchenHold() {
    if (!activeKitchenHold) return;
    pausedHoldElapsed.set(holdProgressKey(activeKitchenHold.station), activeKitchenHold.elapsed);
    activeKitchenHold = null;
    world.rashiaHouse.setPotStirVisual(false);
    spoonViewmodel.visible = spoonEquipped && !cookingManager.state.carryingSoup;
    world.rashiaHouse.setSpoonInHand(spoonEquipped && !cookingManager.state.carryingSoup);
    if (spoonEquipped && !cookingManager.state.carryingSoup) {
      spoonViewmodel.position.set(0.24, -0.22, -0.46);
      spoonViewmodel.rotation.set(0.08, -0.12, 0.06);
    }
    gatherRingEl.classList.remove('active');
    gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC);
  }

  function cancelKitchenHold(clearPaused = false) {
    if (clearPaused) {
      pausedHoldElapsed.clear();
    } else if (activeKitchenHold) {
      pausedHoldElapsed.set(holdProgressKey(activeKitchenHold.station), activeKitchenHold.elapsed);
    }
    activeKitchenHold = null;
    world.rashiaHouse.setPotStirVisual(false);
    spoonViewmodel.visible = spoonEquipped && !cookingManager.state.carryingSoup;
    world.rashiaHouse.setSpoonInHand(spoonEquipped && !cookingManager.state.carryingSoup);
    if (spoonEquipped && !cookingManager.state.carryingSoup) {
      spoonViewmodel.position.set(0.24, -0.22, -0.46);
      spoonViewmodel.rotation.set(0.08, -0.12, 0.06);
    }
    gatherRingEl.classList.remove('active');
    gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC);
  }

  function getKitchenStationPrompt(stationId: KitchenStationId) {
    const s = cookingManager.state;
    const w = waterSystem.state;
    if (s.step === 2) {
      if (stationId === 'waterBucket') {
        if (!w.bucketIceCracked) {
          return {
            text: cookSoupJson.prompts.crackIce,
            rawPrompt: false,
            mode: 'tap' as const,
            available: true
          };
        }
        if (w.bucketLevel <= 0) {
          return {
            text: 'Bucket empty. Hold E on the water barrel beside it to refill.',
            rawPrompt: true,
            mode: 'tap' as const,
            available: false
          };
        }
        if (w.ladleFull) {
          return {
            text: 'Ladle full. Tap E at the red pot to pour it in.',
            rawPrompt: true,
            mode: 'tap' as const,
            available: false
          };
        }
        return {
          text: cookSoupJson.prompts.scoopWater.replace('{bucket}', String(w.bucketLevel)),
          rawPrompt: true,
          mode: 'hold' as const,
          holdDurationSec: 0.75,
          available: true
        };
      }
      if (stationId === 'soupPot') {
        if (w.ladleFull) {
          return {
            text: cookSoupJson.prompts.pourWater.replace('{pot}', String(w.potWater)),
            rawPrompt: false,
            mode: 'tap' as const,
            available: true
          };
        }
        if (!w.bucketIceCracked) {
          return {
            text: 'Crack the ice in the water bucket first.',
            rawPrompt: true,
            mode: 'tap' as const,
            available: false
          };
        }
        return {
          text: `Scoop water from the bucket first (${w.potWater}/4 ladles in pot).`,
          rawPrompt: true,
          mode: 'tap' as const,
          available: false
        };
      }
    }
    // Allow optional 5th ladle pour even right after reaching Step 3 (if player still holds a full ladle or wants 1 extra)
    if (stationId === 'soupPot' && w.ladleFull && s.step >= 2 && s.step <= 5) {
      return {
        text: w.potWater >= 5 ? cookSoupJson.prompts.thatsPlenty : cookSoupJson.prompts.pourWater.replace('{pot}', String(w.potWater)),
        rawPrompt: w.potWater >= 5,
        mode: 'tap' as const,
        available: true
      };
    }
    return cookingManager.getStationPrompt(stationId, flags);
  }

  function getActiveCookingStationPos(): THREE.Vector3 {
    const ka = world.rashiaHouse.kitchenAnchors;
    const s = cookingManager.state;
    if (s.step <= 0) return ka.kitchenZoneCenter.clone();
    if (s.step === 1) {
      if (!s.fireboxOpen) return ka.stove.clone();
      if (!s.kindlingPlaced || s.logsPlaced < 2) return ka.woodBox.clone();
      return ka.matches.clone();
    }
    if (s.step === 2) {
      if (!waterSystem.state.bucketIceCracked) return ka.waterBucket.clone();
      if (waterSystem.state.bucketLevel <= 0) return ka.waterBarrel.clone();
      return waterSystem.state.ladleFull ? ka.pot.clone() : ka.waterBucket.clone();
    }
    if (s.step === 3) return ka.prepCounter.clone();
    if (s.step === 4) return ka.mortar.clone();
    if (s.step >= 5 && s.step <= 8) return ka.pot.clone();
    if (s.step === 9) return s.bowlFilled ? ka.tray.clone() : ka.pot.clone();
    return world.rashiaHouse.rashiaPosition.clone();
  }

  // Populate static localized text for warning & exposure overlays from rashiaSoup.json
  warningTitleEl.textContent = rashiaSoupJson.warning.title;
  warningBodyEl.textContent = rashiaSoupJson.warning.body;
  warningAcceptBtn.textContent = rashiaSoupJson.warning.buttonText;
  exposureTitleEl.textContent = rashiaSoupJson.exposure.gameOverTitle;
  exposureTryAgainBtn.textContent = rashiaSoupJson.exposure.tryAgainLabel;
  exposureMainMenuBtn.textContent = rashiaSoupJson.exposure.mainMenuLabel;

  // Step 7 & 8 timers
  let kitchenSceneStarted = false;
  let kitchenLingerTimer = 0;
  let kitchenFadeStarted = false;
  let heartbeatTimer = 0;
  let fleeFallbackTimer = 0;
  let fleeStarted = false;

  // Camera animation state for Step 8 flee shake
  let fleeShakeAnim: {
    basePos: THREE.Vector3;
    baseRot: THREE.Euler;
    elapsed: number;
    duration: number;
  } | null = null;

  const raycaster = new THREE.Raycaster();

  function wait(ms: number) {
    return new Promise<void>(resolve => setTimeout(resolve, ms));
  }

  function setWarmthImmediate(value: number) {
    colourWaveSyncTimer = 0;
    currentWarmth = THREE.MathUtils.clamp(value, 0, 1);
    targetWarmth = currentWarmth;
    world.setWarmth(currentWarmth);
    syncInteriorEnvironment();
  }

  function showNewQuestBanner(title: string) {
    clearTimeout(questBannerTimer);
    questBannerTitleEl.textContent = title;
    questBannerEl.classList.add('visible');
    audio.playHandoffChime();
    questBannerTimer = window.setTimeout(() => {
      questBannerEl.classList.remove('visible');
    }, 4200);
  }

  function relightRashiaWishTag() {
    const tag = world.tree.wishAnchors.find(w => w.id === rashiaSoupJson.rashiaWishId);
    tag?.relight(rashiaSoupJson.rashiaWishRelightIntensity);
  }

  function grantRecipeBookItem() {
    const rb = rashiaSoupJson.recipeBook;
    addInventoryItem({
      id: rb.itemId,
      name: rb.itemName,
      description: rb.itemDescription,
      icon: rb.itemIcon
    });
    saveOpenRecipeBtn.hidden = false;
  }

  function setFadeInstant(opacity: number) {
    ui.fade.style.transition = 'none';
    ui.fade.style.opacity = String(opacity);
    void ui.fade.offsetWidth;
  }

  function resetRuntimeState() {
    runToken++;
    director.cancel();
    resetFlags();
    objectiveManager.reset();
    ui.clearDialogue();
    ui.hideControlsHint();
    ui.setTreeHint();
    ui.promptText('');
    ui.fade.classList.remove('ending');
    ui.fade.innerHTML = '';
    ui.golden.classList.remove('shown', 'visible');
    kitchenVignette.classList.remove('active');
    resetChapterTransitionOverlay();

    inCottage = false;
    inRashiaHouse = false;
    rashiaPorchPromptCooldown = 0;
    busy = false;
    storybookIntroActive = false;
    chapterEndingTriggered = false;
    murphCutsceneActive = false;
    waitingForPetResolve = null;
    coldDialogueCursor.clear();
    enterModalEl.classList.remove('open');
    warningModalEl.classList.remove('visible');
    exposureOverlayEl.classList.remove('visible');
    redVignetteEl.classList.remove('active');
    rashiaFlashEl.classList.remove('visible');
    memoryCaptionEl.classList.remove('visible');
    memoryCaptionEl.textContent = '';
    joyRealizationEl.classList.remove('visible');
    document.querySelector<HTMLElement>('#memory-grade-overlay')?.classList.remove('active');
    document.querySelector<HTMLElement>('#eyelid-top')?.classList.remove('closed');
    document.querySelector<HTMLElement>('#eyelid-bottom')?.classList.remove('closed');
    audio.setMemoryMuffle(false);
    audio.setUnderwaterAmbience(false);
    world.forest.setIceHoleCrackedImmediate(false);
    questBannerEl.classList.remove('visible');
    dialogueChoices.close();
    recipeBookUI.close();
    letterPopupUI.forceClose();
    chapterEndingUI.forceClose();
    saveOpenRecipeBtn.hidden = true;
    warningResolve = null;
    exposureActive = false;
    holdingGatherKey = false;
    activeGatherSpot = null;
    gatherElapsed = 0;
    gatherPuffCooldown = 0;
    murphHintSpot = undefined;
    idleHintElapsed = 0;
    murphGreetedAtArch = false;
    gatherRingEl.classList.remove('active');
    gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC);
    if (forestBgmActive) {
      forestBgmActive = false;
      audio.stopForestBgm();
    }
    colourWaveSyncTimer = 0;
    rashiaRepeatCursor = 0;
    letterboxTopEl.classList.remove('active');
    letterboxBottomEl.classList.remove('active');
    warmVignetteEl.classList.remove('active');
    kitchenSceneStarted = false;
    kitchenLingerTimer = 0;
    kitchenFadeStarted = false;
    heartbeatTimer = 0;
    fleeFallbackTimer = 0;
    fleeStarted = false;
    fleeShakeAnim = null;

    world.cottageDoor.reset();
    world.tree.reset(false);
    world.resetSindhu();
    world.resetMarketScene();
    world.resetTownsfolkFromExposure();
    world.rashiaHouse.setExpression('sick');
    world.rashiaHouse.setRashiaHoldingSoup(false, false);
    world.rashiaHouse.setMurphAtBedside(false);
    world.rashiaHouse.setActiveAffordance(null, null, false);
    world.rashiaHouse.setTargetedStation(null);
    world.rashiaHouse.setLookAroundActive(false);
    world.rashiaHouse.setKnifeInHand(false);
    world.rashiaHouse.setSpoonInHand(false);
    spoonEquipped = false;
    world.murph.setBedsideMode(false);
    cookingManager.reset();
    waterSystem.reset();
    cancelKitchenHold(true);
    eKeyHeld = false;
    world.rashiaHouse.setPotLidOn(false, false);
    world.rashiaHouse.setPotStirVisual(false);
    knifeAnimTime = 0;
    lookAroundTimer = 0;
    kitchenIdleTimer = 0;
    kitchenHintBoosted = false;
    firstCookHintShown = false;
    lastCookingHudStep = -1;
    cookingHudEl.classList.remove('visible');
    hideLookAroundTags();
    controlsHintEl.textContent = baseControlsHintText;
    knifeViewmodel.visible = false;
    spoonViewmodel.visible = false;
    ladleViewmodel.visible = false;
    carriedSoupViewmodel.visible = false;
    clearTimeout(barkTimer);
    barkSubtitleEl.classList.remove('visible');
    barkSubtitleEl.textContent = '';
    rashiaFlashCaptionEl.textContent = '';
    rashiaFlashImg.src = defaultRashiaFlashUrl;
    world.rashiaHouse.syncCookingVisuals(cookingManager.state, waterSystem.state);
    world.setRashiaStoveLit(false);
    audio.stopAllSceneLoops(0.15);
    recipeBookUI.refresh(0, false);
    world.forest.syncCollectedSpots([]);
    world.murph.setNuzzlePose(false);
    world.murph.setActive(false);
    world.mugs.forEach(m => {
      m.visible = false;
    });
    setWarmthImmediate(1);
  }

  let storybookIntroActive = false;
  let chapterEndingTriggered = false;

  // ==========================================================================
  // STEP 0 -> STEP 2 (TOWN ENTRANCE) -> INTERACTIVE LETTER POPUP
  // ==========================================================================
  async function startFreshRun() {
    resetRuntimeState();
    const token = runToken;
    ui.showMenu(false);
    appEl.classList.remove('menu-active');
    busy = true;
    player.unlock();
    audio.stopTitleTheme(0.5);
    flags.seenNarration = true;
    ui.fade.style.background = '#03050a';
    setFadeInstant(1);
    await enterTownEntrance(token);
    if (token !== runToken) return;

    // Wait ~1s after gameplay loads, then present the interactive Letter Introduction popup
    await wait(1000);
    if (token !== runToken || manager.mode !== 'town') return;
    player.unlock();
    await letterPopupUI.show();
    if (token !== runToken) return;
    if (manager.mode === 'town' && !busy && ui.menu.hidden) {
      player.lock();
    }
  }

  async function runNarration(token: number) {
    busy = true;
    audio.stopBgm(0.3);
    player.unlock();
    ui.showMenu(false);
    ui.hideControlsHint();
    manager.set('narration');

    setFadeInstant(1);
    await ui.saySequence(narration, true);
    if (token !== runToken) return;

    flags.seenNarration = true;
    await enterTownEntrance(token);
  }

  async function enterTownEntrance(token: number) {
    inCottage = false;
    camera.position.copy(world.spawn);
    player.snapToFloor(undefined, 0);
    camera.lookAt(0, EYE_HEIGHT, 24);
    manager.set('town');
    audio.startBgm();

    await fade(ui.fade, false, 900);
    if (token !== runToken) return;

    busy = false;
    ui.showControlsHint(9500);
    player.lock();
  }

  // ==========================================================================
  // STEP 3 (COTTAGE GREETING) & STEP 5 (DELIVERY) — WITH SINDHU EXPRESSIONS
  // ==========================================================================
  async function talkSindhu() {
    if (busy || manager.mode !== 'town') return;
    const token = runToken;

    if (!flags.metSindhu) {
      busy = true;
      player.unlock();
      const lines = dialogue.sindhuGreet as DialogueLine[];
      // Line 0: happy greeting -> Line 1: Grinch thought (surprised) -> Line 2: hopeful cocoa request
      world.setSindhuExpression('sindhu-happy');
      await ui.saySequence([lines[0]]);
      if (token !== runToken) return;
      world.setSindhuExpression('sindhu-surprised');
      await ui.saySequence([lines[1]]);
      if (token !== runToken) return;
      world.setSindhuExpression('sindhu-hopeful');
      await ui.saySequence([lines[2]]);
      if (token !== runToken) return;
      world.setSindhuExpression(null);
      flags.metSindhu = true;
      busy = false;
      player.lock();
      return;
    }

    if (!flags.hasIngredients) {
      busy = true;
      player.unlock();
      world.setSindhuExpression('sindhu-hopeful');
      await ui.saySequence(dialogue.sindhuReminder as DialogueLine[]);
      if (token !== runToken) return;
      world.setSindhuExpression(null);
      busy = false;
      player.lock();
      return;
    }

    if (flags.hasIngredients && !flags.ingredientsDelivered) {
      busy = true;
      player.unlock();
      world.setSindhuExpression('sindhu-happy');
      await ui.saySequence(dialogue.sindhuDeliver as DialogueLine[]);
      if (token !== runToken) return;
      world.setSindhuExpression(null);
      flags.ingredientsDelivered = true;
      world.startSindhuWalkToKitchen(false);
      busy = false;
      player.lock();
    }
  }

  // ==========================================================================
  // STEP 4 (MARKET CUTSCENE — DATA-DRIVEN VIA CUTSCENE DIRECTOR)
  // ==========================================================================
  function finalizeArthurAtHome() {
    world.arthurNpc.stopWalk();
    world.arthurNpc.setVisible(false);
    world.marketProps.hideAllCutsceneProps();
    world.arthurHouseDoor?.reset();
    world.setArthurCabinHome(true);
    world.shopkeeperNpc.setExpression('warm-smile', 0.1);
  }

  async function walkArthurHome(speed: number, token: number) {
    const waypoints = TOWN_LAYOUT.arthurHouse.walkPath.map(
      ([x, _y, z]) => new THREE.Vector3(x, world.arthur.position.y, z)
    );
    const arrived = await world.arthurNpc.walkAlong(waypoints, speed, {
      onStep: () => {
        if (token !== runToken) return;
        const dist = camera.position.distanceTo(world.arthur.position);
        const volume = THREE.MathUtils.clamp(0.12 * (1 - dist / 28), 0.01, 0.12);
        if (dist < 28) audio.playSnowFootstep(volume);
      }
    });
    if (!arrived || token !== runToken || !world.arthur.visible) return;

    // Open Crooked Cabin door, step inside through doorway, fade gently, close door & warm up window/chimney!
    try {
      const door = world.arthurHouseDoor;
      const doorPos = new THREE.Vector3(...TOWN_LAYOUT.arthurHouse.doorAnchor);
      const distToDoor = camera.position.distanceTo(doorPos);
      if (door && door.state === 'closed') {
        if (distToDoor < 36) audio.playDoorCreak();
        await door.open();
        if (token !== runToken || !world.arthur.visible) return;
      }
      // Step inside across the doorway threshold so the player following him sees him enter!
      const enterStep = await world.arthurNpc.walkAlong(
        [
          world.arthurNpc.basePosition.clone(),
          new THREE.Vector3(doorPos.x - 0.12, world.arthur.position.y, doorPos.z)
        ],
        1.4
      );
      if (!enterStep || token !== runToken) return;
      await world.arthurNpc.fadeOut(0.28);
      if (token !== runToken) return;
      world.marketProps.hideAllCutsceneProps();
      await wait(140);
      if (token !== runToken) return;
      door?.reset();
      if (distToDoor < 36) audio.playDoorClose();
      world.setArthurCabinHome(true);
    } catch {
      finalizeArthurAtHome();
    }
  }

  async function runMarketCutscene() {
    if (busy || manager.mode !== 'town') return;
    if (!flags.metSindhu || flags.sawMarketScene || flags.hasIngredients) return;

    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();

    try {
      await director.play(marketCutsceneJson as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: {
          arthur: world.arthurNpc,
          shopkeeper: world.shopkeeperNpc
        },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: (npcId, pathId, speed) => {
          if (npcId === 'arthur' && pathId === 'arthurHouse') {
            return walkArthurHome(speed, token);
          }
          return Promise.resolve();
        },
        callbacks: {
          completeMarketFlags: () => {
            flags.sawMarketScene = true;
            flags.hasIngredients = true;
          },
          slowArthurWalk: () => {
            world.arthurNpc.setWalkSpeedMultiplier(0.32);
          },
          resumeArthurWalk: () => {
            world.arthurNpc.setWalkSpeedMultiplier(1);
          }
        },
        onSkipToEndState: () => {
          flags.sawMarketScene = true;
          flags.hasIngredients = true;
          finalizeArthurAtHome();
        }
      });
    } finally {
      if (token === runToken) {
        world.arthurNpc.setWalkSpeedMultiplier(1);
        flags.sawMarketScene = true;
        flags.hasIngredients = true;
        busy = false;
        manager.set('town');
        player.lock();
      }
    }
  }

  // ==========================================================================
  // STEP 6 (THE THEFT)
  // ==========================================================================
  function takeStar() {
    if (busy || manager.mode !== 'town') return;
    if (!flags.ingredientsDelivered || flags.starTaken) return;

    flags.starTaken = true;
    ui.setTreeHint();
    ui.promptText('');

    world.tree.triggerStarLift();
    world.sindhu.visible = false;
    audio.playStarChime();
    audio.stopBgm(0.45);

    targetWarmth = 0;
  }

  // ==========================================================================
  // DOOR TRANSITIONS (WORKS IN BOTH LIT & DULL STATES)
  // ==========================================================================
  async function useDoor() {
    const door = world.cottageDoor;
    if (busy || manager.mode !== 'town' || door.state !== 'closed') return;

    if (flags.sindhuFaded && !fleeStarted && !phaseTwoState.active) {
      void triggerFlee();
      return;
    }

    const token = runToken;
    busy = true;
    player.unlock();
    ui.promptText('');

    if (!(await door.open())) {
      busy = false;
      player.lock();
      return;
    }
    if (token !== runToken) return;

    await fade(ui.fade, true, 300);
    if (token !== runToken) return;

    inCottage = !inCottage;
    const doorZ = door.pivot.position.z;
    const spawnZ = inCottage ? doorZ + 2.6 : doorZ - 2.3;
    camera.position.set(TOWN_LAYOUT.cottage[0], EYE_HEIGHT + (inCottage ? 0.08 : 0), spawnZ);
    player.snapToFloor(world.cottageModule.anchors.sampleFloorHeight, inCottage ? 0.08 : 0);
    if (inCottage) {
      // Hero Tree is the first focal point framed by staircase and loft railing!
      const ht = world.cottageModule.anchors.heroTree;
      camera.lookAt(ht.x, 2.0, ht.z);
    } else {
      camera.lookAt(TOWN_LAYOUT.cottage[0], EYE_HEIGHT, spawnZ - 6);
    }
    if (phaseTwoState.active && world.murph.visible) {
      const mPos = world.murph.findClearSpotNear(
        TOWN_LAYOUT.cottage[0],
        inCottage ? 0.08 : 0,
        spawnZ,
        world.colliders,
        [1.1, inCottage ? 0.95 : -1.1]
      );
      world.murph.position.copy(mPos);
      world.murph.triggerMagicAppearBurst();
    }
    door.reset();
    await fade(ui.fade, false, 300);
    if (token !== runToken) return;

    // First-time Phase 1 entry into Sindhu's Cottage: play the comedic "First Evil Thought" cinematic!
    if (inCottage && !flags.seenCottageEvilIntro && !flags.metSindhu && !phaseTwoState.active) {
      await runCottageFirstEntryCutscene();
      return;
    }

    busy = false;
    player.lock();
  }

  /**
   * Phase 1 Cinematic: "The Star, The Cottage & The First Evil Thought"
   * Plays once on first entry into Sindhu's Cottage, then hands off seamlessly into `talkSindhu()`.
   */
  async function runCottageFirstEntryCutscene() {
    if (flags.seenCottageEvilIntro) return;
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();

    const cx = TOWN_LAYOUT.cottage[0];
    const cz = TOWN_LAYOUT.cottage[1];
    const ht = world.cottageModule.anchors.heroTree;
    const starWorld = new THREE.Vector3();
    world.star.getWorldPosition(starWorld);
    const starTarget: [number, number, number] = [starWorld.x, starWorld.y, starWorld.z];
    const sindhuHome = world.cottageModule.anchors.sindhuGreeting.clone().setY(0.08);
    const sindhuPopPos = new THREE.Vector3(cx - 1.25, 0.08, cz - 3.65);

    // Hide Sindhu briefly off-stage so the player believes they are alone staring at the Star!
    world.sindhu.visible = false;
    world.sindhu.position.copy(sindhuPopPos);

    const def: CutsceneDefinition = {
      id: 'cottage-first-evil-thought',
      lines: {
        t1: { speaker: 'You (thought)', text: 'That star...' },
        t2: { speaker: 'You (thought)', text: 'Everyone seems awfully fond of it.' },
        t3: { speaker: 'You (thought)', text: 'I wonder what would happen if it simply... disappeared.' },
        t4: { speaker: 'You (thought)', text: 'No Christmas. No cheer. No annoying little—' },
        hi: { speaker: 'Elfie', text: 'HI!' },
        s1: { speaker: 'Elfie', text: "Hi! I didn't see you standing there!" },
        p1: { speaker: 'You', text: '...Hello.' },
        s2: { speaker: 'Elfie', text: "Come in, come in! You're just in time!" },
        t5: { speaker: 'You (thought)', text: 'Right. Act normal.' }
      },
      steps: [
        // 1. Cozy cottage establishing shot framing the Hero Tree & warm room
        {
          type: 'cameraMove',
          position: [cx + 0.0, 1.82, cz - 5.15],
          lookAt: [ht.x, 2.25, ht.z],
          fov: 62,
          duration: 0.9,
          easing: 'outCubic'
        },
        { type: 'wait', duration: 0.45 },
        // 2. Camera slowly rises & focuses on the radiant Christmas Star; music shifts mysterious
        { type: 'callback', name: 'enterSuspense' },
        {
          type: 'cameraMove',
          position: [cx + 0.14, 2.38, cz - 3.65],
          lookAt: starTarget,
          fov: 54,
          duration: 1.5,
          easing: 'inOutCubic'
        },
        { type: 'dialogue', lineId: 't1' },
        { type: 'wait', duration: 0.5 },
        { type: 'dialogue', lineId: 't2' },
        // Slow sinister creep closer to the Star (subtle mischievous framing)
        {
          type: 'cameraMove',
          position: [cx + 0.28, 3.05, cz - 2.35],
          lookAt: starTarget,
          fov: 46,
          duration: 1.6,
          easing: 'inOutCubic',
          async: true
        },
        { type: 'wait', duration: 0.65 },
        { type: 'dialogue', lineId: 't3' },
        { type: 'wait', duration: 0.45 },
        { type: 'dialogue', lineId: 't4' },
        // 3. THE SUDDEN "HI!" — Sindhu pops in cheerfully, comedic sting & sudden camera recoil!
        { type: 'callback', name: 'sindhuPopIn' },
        {
          type: 'cameraMove',
          position: [cx + 0.45, 1.94, cz - 4.82],
          lookAt: [sindhuPopPos.x, 1.46, sindhuPopPos.z],
          fov: 66,
          duration: 0.22,
          easing: 'outCubic'
        },
        { type: 'dialogue', lineId: 'hi' },
        // 4. Awkward recovery & return to cozy cottage soundtrack
        { type: 'callback', name: 'restoreCozy' },
        {
          type: 'cameraMove',
          position: [cx - 0.18, 1.72, cz - 4.45],
          lookAt: [sindhuHome.x, 1.38, sindhuHome.z],
          fov: 60,
          duration: 0.75,
          easing: 'inOutCubic'
        },
        { type: 'dialogue', lineId: 's1' },
        { type: 'wait', duration: 0.45 },
        { type: 'dialogue', lineId: 'p1' },
        { type: 'dialogue', lineId: 's2' },
        // Quick subtle guilty glance back toward the Star, then back to Sindhu
        {
          type: 'cameraMove',
          position: [cx - 0.15, 1.74, cz - 4.42],
          lookAt: [starTarget[0] - 0.4, starTarget[1] - 0.4, starTarget[2]],
          fov: 58,
          duration: 0.55,
          easing: 'inOutCubic'
        },
        { type: 'dialogue', lineId: 't5' },
        {
          type: 'cameraMove',
          position: [cx - 0.25, EYE_HEIGHT + 0.08, cz - 4.45],
          lookAt: [sindhuHome.x, 1.36, sindhuHome.z],
          fov: 65,
          duration: 0.55,
          easing: 'outCubic'
        }
      ]
    };

    try {
      await director.play(def, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: {},
        getProp: () => undefined,
        startNpcWalk: () => Promise.resolve(),
        callbacks: {
          enterSuspense: () => {
            audio.setBgmSuspense(true);
          },
          sindhuPopIn: () => {
            world.sindhu.position.copy(sindhuPopPos);
            world.sindhu.visible = true;
            world.setSindhuExpression('sindhu-happy');
            audio.playComedicStartle();
          },
          restoreCozy: () => {
            audio.setBgmSuspense(false);
            world.sindhu.position.copy(sindhuHome);
            world.setSindhuExpression('sindhu-happy');
          }
        },
        onSkipToEndState: () => {
          audio.setBgmSuspense(false);
          world.sindhu.position.copy(sindhuHome);
          world.sindhu.visible = true;
          world.setSindhuExpression('sindhu-happy');
          camera.fov = 65;
          camera.updateProjectionMatrix();
        }
      });
    } finally {
      if (token === runToken) {
        flags.seenCottageEvilIntro = true;
        audio.setBgmSuspense(false);
        world.sindhu.position.copy(sindhuHome);
        world.sindhu.visible = true;
        camera.fov = 65;
        camera.updateProjectionMatrix();
        camera.position.set(cx - 0.25, EYE_HEIGHT + 0.08, cz - 4.45);
        camera.lookAt(sindhuHome.x, 1.36, sindhuHome.z);
        player.snapToFloor(world.cottageModule.anchors.sampleFloorHeight, 0.08);
        busy = false;
        manager.set('town');
        // Flow seamlessly into the existing Phase 1 Sindhu greeting conversation!
        if (!flags.metSindhu) {
          void talkSindhu();
        } else {
          player.lock();
        }
      }
    }
  }

  // ==========================================================================
  // STEP 8 (FLEE) -> STEP 9 (END)
  // ==========================================================================
  async function triggerFlee() {
    if (fleeStarted) return;
    const token = runToken;
    fleeStarted = true;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();
    ui.setTreeHint();
    kitchenVignette.classList.remove('active');

    audio.playFleeFootsteps(8);
    fleeShakeAnim = {
      basePos: camera.position.clone(),
      baseRot: camera.rotation.clone(),
      elapsed: 0,
      duration: 1.45
    };
    await wait(1450);
    if (token !== runToken) return;

    fleeShakeAnim = null;
    await triggerEndSequence(token);
  }

  // ==========================================================================
  // SAVE DIRECTORY & PHASE 1 -> PHASE 2 TRANSITION ("stolen christmas")
  // ==========================================================================
  function refreshMenuSaveButtons() {
    const latest = saveManager.getLatest();
    menuContinueP2Btn.hidden = !latest;
  }

  function deriveChapterLabel(): string {
    if (phaseTwoState.active) return 'Phase 2 — The Cold Morning';
    if (flags.phaseOneComplete) return 'Phase 1 Complete — Stolen Christmas';
    if (flags.sindhuFaded) return 'Phase 1 — Empty Kitchen';
    if (flags.starTaken) return 'Phase 1 — The Star Taken';
    if (flags.ingredientsDelivered) return 'Phase 1 — Ingredients Delivered';
    if (flags.hasIngredients) return 'Phase 1 — After the Market';
    if (flags.metSindhu) return 'Phase 1 — Met Elfie';
    return 'Phase 1 — Paschia Entrance';
  }

  function captureSaveSnapshot(): SaveSnapshot {
    return {
      phase: phaseTwoState.active || flags.phaseOneComplete ? 2 : 1,
      chapterLabel: deriveChapterLabel(),
      flags: { ...flags },
      hiddenNote: { ...hiddenNote },
      inventory: inventory.map(i => ({ ...i })),
      phaseTwo: {
        active: phaseTwoState.active,
        metMurph: phaseTwoState.metMurph,
        talkedTownsfolk: [...phaseTwoState.talkedTownsfolk],
        wonderedAboutMurph: phaseTwoState.wonderedAboutMurph,
        enteredRashiaHouse: phaseTwoState.enteredRashiaHouse,
        rashiaIntroPlayed: phaseTwoState.rashiaIntroPlayed,
        exposureAttempts: phaseTwoState.exposureAttempts,
        discoveredWishes: [...phaseTwoState.discoveredWishes],
        collectedSpots: [...phaseTwoState.collectedSpots],
        forestCompletionPlayed: phaseTwoState.forestCompletionPlayed,
        icicleReflectionSeen: phaseTwoState.icicleReflectionSeen,
        murphAtBedside: phaseTwoState.murphAtBedside
      },
      player: {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        yaw: camera.rotation.y,
        inCottage,
        inRashiaHouse
      },
      cooking: cookingManager.cloneState(),
      water: waterSystem.cloneState(),
      warmth: currentWarmth
    };
  }

  async function applySaveRecord(record: SaveRecord, preserveAttempts?: number, isDebugJump = false) {
    resetRuntimeState();
    const token = runToken;
    ui.showMenu(false);
    resetChapterTransitionOverlay();

    Object.assign(flags, record.flags);
    Object.assign(hiddenNote, record.hiddenNote);
    inventory.length = 0;
    if (Array.isArray(record.inventory)) {
      record.inventory.forEach(item => addInventoryItem(item));
    }
    phaseTwoState.active = record.phase === 2 || record.phaseTwo.active;
    phaseTwoState.metMurph = Boolean(record.phaseTwo.metMurph);
    phaseTwoState.talkedTownsfolk = [...(record.phaseTwo.talkedTownsfolk ?? [])];
    phaseTwoState.wonderedAboutMurph = Boolean(record.phaseTwo.wonderedAboutMurph);
    phaseTwoState.enteredRashiaHouse = Boolean(record.phaseTwo.enteredRashiaHouse);
    phaseTwoState.rashiaIntroPlayed = Boolean(record.phaseTwo.rashiaIntroPlayed);
    phaseTwoState.exposureAttempts =
      typeof preserveAttempts === 'number' ? preserveAttempts : Number(record.phaseTwo.exposureAttempts ?? 0);
    phaseTwoState.discoveredWishes = [...record.phaseTwo.discoveredWishes];
    phaseTwoState.collectedSpots = [...(record.phaseTwo.collectedSpots ?? [])];
    phaseTwoState.forestCompletionPlayed = Boolean(record.phaseTwo.forestCompletionPlayed);
    phaseTwoState.icicleReflectionSeen = Boolean(record.phaseTwo.icicleReflectionSeen);
    phaseTwoState.murphAtBedside = Boolean(record.phaseTwo.murphAtBedside);
    world.forest.syncCollectedSpots(phaseTwoState.collectedSpots);
    world.forest.setIceHoleCrackedImmediate(phaseTwoState.icicleReflectionSeen);
    recipeBookUI.refresh();

    // Sync world entities with restored flags
    if (flags.sawMarketScene) finalizeArthurAtHome();
    if (flags.starTaken) {
      world.tree.reset(true);
      world.sindhu.visible = false;
      audio.stopBgm(0.1);
    } else if (flags.ingredientsDelivered) {
      world.startSindhuWalkToKitchen(true);
      audio.startBgm();
    } else {
      audio.startBgm();
    }

    if (flags.sindhuFaded) {
      world.sindhu.visible = false;
      world.kitchenModule.showCounterMugs();
      fleeStarted = phaseTwoState.active;
    }

    if (flags.rashiaMet) {
      relightRashiaWishTag();
    }
    if (flags.hasRecipeBook) {
      grantRecipeBookItem();
    }

    const restoredWarmth = flags.hasRecipeBook
      ? Math.max(rashiaSoupJson.colourWaveTargetWarmth, record.warmth)
      : flags.starTaken
        ? record.warmth
        : record.warmth;
    setWarmthImmediate(restoredWarmth);

    inCottage = record.player.inCottage;
    inRashiaHouse = Boolean(record.player.inRashiaHouse);
    if (inRashiaHouse) {
      await runKitchenPreloader(isDebugJump);
      if (token !== runToken) return;
    }
    cookingManager.loadAndRepair(record.cooking);
    waterSystem.loadAndClamp(
      record.water,
      cookingManager.state.step,
      cookingManager.state.stoveLit
    );
    // Self-repair: if soupServed is true and not yet delivered, ensure the player still holds Rashia's Soup!
    if (flags.soupServed && !flags.soupDelivered && !cookingManager.state.carryingSoup) {
      cookingManager.state.carryingSoup = true;
      cookingManager.state.step = 10;
    }
    if (flags.soupDelivered) {
      cookingManager.state.carryingSoup = false;
      world.rashiaHouse.setRashiaHoldingSoup(true, false);
      world.rashiaHouse.setExpression('small-smile');
    } else {
      world.rashiaHouse.setRashiaHoldingSoup(false, false);
    }
    if (flags.rashiaWishFallen) {
      const wf = cookSoupJson.deliveryBeat.wishFall;
      world.tree.updateNamedWishText(wf.tagId, wf.tagText, wf.tagPreview);
      world.tree.setWishFallenImmediate(wf.tagId);
    }
    if (cookingManager.state.carryingSoup) {
      grantRashiaSoupItem();
    }
    syncKitchenState();
    camera.position.set(record.player.x, record.player.y, record.player.z);
    camera.rotation.set(0, record.player.yaw, 0);
    player.snapToFloor(
      getActiveFloorSampler(),
      inCottage || inRashiaHouse ? 0.08 : undefined
    );

    if (phaseTwoState.active && phaseTwoState.metMurph) {
      world.murph.setActive(true);
      world.murph.scale.setScalar(1);
      if (inRashiaHouse && phaseTwoState.murphAtBedside) {
        applyMurphBedsideState();
      } else {
        applyMurphBedsideState();
        const mPos = world.murph.findClearSpotNear(
          camera.position.x,
          inCottage || inRashiaHouse ? 0.08 : 0,
          camera.position.z,
          world.colliders,
          [1.2, 1.4]
        );
        world.murph.position.copy(mPos);
        world.murph.facePointXZ(camera.position.x, camera.position.z);
      }
    } else {
      applyMurphBedsideState();
      world.murph.setActive(false);
    }

    manager.set('town');
    setFadeInstant(1);
    await fade(ui.fade, false, 650);
    if (token !== runToken) return;
    busy = false;
    director.showToast(`Loaded "${record.name}"`, 3000);

    // If entering Phase 2 outside Sindhu's Cottage before meeting Murph, trigger his magical arrival & petting cutscene!
    if (phaseTwoState.active && !phaseTwoState.metMurph) {
      await runMurphIntroCutscene(token);
      return;
    }
    player.lock();
  }

  /**
   * Magical Phase 2 Opening Cutscene outside Sindhu's Cottage:
   * Golden stardust swirls out of nowhere -> adorable fox Murph materializes ->
   * Player presses E to pet Murph -> Murph leaps warmly & nuzzles right into your arms!
   */
  async function runMurphIntroCutscene(token: number) {
    if (murphCutsceneActive || token !== runToken) return;
    murphCutsceneActive = true;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();

    const savedPos = camera.position.clone();
    const savedRot = camera.rotation.clone();

    // Place Murph cleanly on the snow ~2.5m directly in front of where the Grinch stands at Sindhu's Cottage
    const groundY = inCottage ? 0.08 : 0;
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, camera.rotation.y, 0)).normalize();
    const appearPos = new THREE.Vector3(
      camera.position.x + forward.x * 2.55,
      groundY,
      camera.position.z + forward.z * 2.55
    );
    const closerPos = new THREE.Vector3(
      camera.position.x + forward.x * 1.45,
      groundY,
      camera.position.z + forward.z * 1.45
    );

    const animateCameraLook = async (targetPos: THREE.Vector3, lookAt: THREE.Vector3, durationSec: number) => {
      const startPos = camera.position.clone();
      const startQuat = camera.quaternion.clone();
      const dummyCam = camera.clone();
      dummyCam.position.copy(targetPos);
      dummyCam.lookAt(lookAt);
      const endQuat = dummyCam.quaternion.clone();
      const start = performance.now();
      while (true) {
        if (token !== runToken) return;
        const rawT = Math.min(1, (performance.now() - start) / (durationSec * 1000));
        const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        camera.position.lerpVectors(startPos, targetPos, t);
        camera.quaternion.slerpQuaternions(startQuat, endQuat, t);
        if (rawT >= 1) break;
        await new Promise(r => requestAnimationFrame(r));
      }
    };

    try {
      letterboxTopEl.classList.add('active');
      letterboxBottomEl.classList.add('active');

      // 1. Focus gently on the snowy porch path as magical stardust erupts!
      await animateCameraLook(
        savedPos.clone().add(new THREE.Vector3(0, -0.1, 0)),
        appearPos.clone().add(new THREE.Vector3(0, 0.38, 0)),
        0.7
      );
      if (token !== runToken) return;

      world.murph.position.copy(appearPos);
      world.murph.facePointXZ(camera.position.x, camera.position.z);
      world.murph.setMood('curious');
      world.murph.setNuzzlePose(false);
      world.murph.scale.setScalar(0.05);
      world.murph.setActive(true);
      world.murph.triggerMagicAppearBurst();
      audio.playMagicAppearChime();

      // Smooth magical scale-in from stardust vortex!
      const popStart = performance.now();
      while (true) {
        if (token !== runToken) return;
        const rawT = Math.min(1, (performance.now() - popStart) / 850);
        const overshoot = 1 + Math.sin(rawT * Math.PI) * 0.14;
        const eased = 1 - Math.pow(1 - rawT, 3);
        world.murph.scale.setScalar(Math.max(0.05, eased * overshoot));
        if (rawT >= 1) break;
        await new Promise(r => requestAnimationFrame(r));
      }
      world.murph.scale.setScalar(1);

      audio.playFoxYip();
      await wait(450);
      if (token !== runToken) return;

      await ui.saySequence([
        { speaker: 'Grinch', text: '(...Wait. Where did you come from?)', thought: true }
      ]);
      if (token !== runToken) return;

      // 2. Murph trots two bouncy steps closer & looks up with big sparkling amber eyes!
      const trotStart = performance.now();
      while (true) {
        if (token !== runToken) return;
        const rawT = Math.min(1, (performance.now() - trotStart) / 720);
        const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        world.murph.position.lerpVectors(appearPos, closerPos, eased);
        world.murph.position.y = groundY + Math.abs(Math.sin(rawT * Math.PI * 3)) * 0.08;
        world.murph.facePointXZ(camera.position.x, camera.position.z);
        if (rawT >= 1) break;
        await new Promise(r => requestAnimationFrame(r));
      }
      world.murph.position.copy(closerPos);
      audio.playFoxYip();

      // 3. Interactive Petting Beat: wait for the player to press E (or click) to pet Murph!
      ui.promptText('Press E to pet Murph');
      await new Promise<void>(resolve => {
        waitingForPetResolve = resolve;
      });
      waitingForPetResolve = null;
      ui.promptText('');
      if (token !== runToken) return;

      // 4. Warm golden glow, hearts burst & Murph leaps gently up to nuzzle right into your arms!
      warmVignetteEl.classList.add('active');
      audio.playFoxNuzzle();
      world.murph.triggerHeartBurst();
      world.murph.setNuzzlePose(true);

      const crouchCamPos = savedPos.clone().add(new THREE.Vector3(0, -0.42, 0));
      const armsPos = crouchCamPos
        .clone()
        .add(forward.clone().multiplyScalar(0.58))
        .add(new THREE.Vector3(0, -0.34, 0));

      // Simultaneously dip camera warmly & leap Murph smoothly into the Grinch's arms!
      const nuzzleJumpStart = performance.now();
      const camStart = camera.position.clone();
      const camStartQuat = camera.quaternion.clone();
      const dummyCam = camera.clone();
      dummyCam.position.copy(crouchCamPos);
      dummyCam.lookAt(armsPos.clone().add(new THREE.Vector3(0, 0.28, 0)));
      const camEndQuat = dummyCam.quaternion.clone();
      const murphFrom = closerPos.clone();

      while (true) {
        if (token !== runToken) return;
        const rawT = Math.min(1, (performance.now() - nuzzleJumpStart) / 720);
        const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        camera.position.lerpVectors(camStart, crouchCamPos, t);
        camera.quaternion.slerpQuaternions(camStartQuat, camEndQuat, t);
        world.murph.position.lerpVectors(murphFrom, armsPos, t);
        world.murph.position.y += Math.sin(rawT * Math.PI) * 0.22;
        world.murph.facePointXZ(camera.position.x, camera.position.z);
        if (rawT >= 1) break;
        await new Promise(r => requestAnimationFrame(r));
      }

      // Hold cozy nuzzle in your arms as Murph rubs his head affectionately with blissful (^ ^) eyes!
      world.murph.triggerHeartBurst();
      await wait(1450);
      if (token !== runToken) return;

      await ui.saySequence([
        { speaker: 'Grinch', text: "(...He's warm. Like the embers before they died.)", thought: true }
      ]);
      if (token !== runToken) return;

      // 5. Murph hops gently back down onto the snow and glances toward Sindhu's darkened cottage!
      world.murph.setNuzzlePose(false);
      world.murph.setMood('happy');
      const hopDownStart = performance.now();
      const hopFrom = world.murph.position.clone();
      while (true) {
        if (token !== runToken) return;
        const rawT = Math.min(1, (performance.now() - hopDownStart) / 520);
        const t = 1 - Math.pow(1 - rawT, 2);
        world.murph.position.lerpVectors(hopFrom, closerPos, t);
        world.murph.position.y += Math.sin(rawT * Math.PI) * 0.16;
        if (rawT >= 1) break;
        await new Promise(r => requestAnimationFrame(r));
      }
      world.murph.position.copy(closerPos);
      world.murph.facePointXZ(0, 22);
      audio.playFoxYip();
      warmVignetteEl.classList.remove('active');

      await ui.saySequence([
        {
          speaker: 'Murph',
          text: '*Yip!* (The little orange fox hops down, tail wagging, and looks out toward the quiet, cold streets of Paschia. He wants you to talk to the townsfolk.)'
        }
      ]);
      if (token !== runToken) return;

      phaseTwoState.metMurph = true;
      audio.playMurphMotif();
      world.murph.setMood('curious');
      await animateCameraLook(
        savedPos,
        savedPos.clone().add(forward.clone().multiplyScalar(4)),
        0.55
      );
      if (token !== runToken) return;
      camera.position.copy(savedPos);
      camera.rotation.copy(savedRot);
    } finally {
      letterboxTopEl.classList.remove('active');
      letterboxBottomEl.classList.remove('active');
      warmVignetteEl.classList.remove('active');
      ui.promptText('');
      waitingForPetResolve = null;
      if (token === runToken) {
        murphCutsceneActive = false;
        busy = false;
        manager.set('town');
        director.showToast('Murph is guiding you! Talk to all the townsfolk (Press E on Murph to pet him).', 4200);
        player.lock();
      }
    }
  }

  /**
   * Phase 2 Mid-Beat Cutscene after speaking with all townsfolk:
   * Grinch wonders "Why is everyone so sad? It's just Christmas." ->
   * Camera pans smoothly to happy wagging Murph -> Grinch wonders "Why is he all happy?" ->
   * Murph leads the Grinch straight to Rashia's House!
   */
  async function runWhySoSadCutscene(token: number) {
    if (murphCutsceneActive || phaseTwoState.wonderedAboutMurph || token !== runToken) return;
    murphCutsceneActive = true;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();

    const savedPos = camera.position.clone();
    const savedRot = camera.rotation.clone();
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, camera.rotation.y, 0)).normalize();
    const rightVec = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, camera.rotation.y, 0)).normalize();

    const smoothPanTo = async (targetPos: THREE.Vector3, lookAt: THREE.Vector3, durationSec: number) => {
      const startPos = camera.position.clone();
      const startQuat = camera.quaternion.clone();
      const dummyCam = camera.clone();
      dummyCam.position.copy(targetPos);
      dummyCam.lookAt(lookAt);
      const endQuat = dummyCam.quaternion.clone();
      const start = performance.now();
      while (true) {
        if (token !== runToken) return;
        const rawT = Math.min(1, (performance.now() - start) / (durationSec * 1000));
        const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        camera.position.lerpVectors(startPos, targetPos, t);
        camera.quaternion.slerpQuaternions(startQuat, endQuat, t);
        if (rawT >= 1) break;
        await new Promise(r => requestAnimationFrame(r));
      }
    };

    try {
      letterboxTopEl.classList.add('active');
      letterboxBottomEl.classList.add('active');

      // 1. Grinch reflects on how everyone in Paschia turned so sad over Christmas
      await ui.saySequence([
        { speaker: 'Grinch', text: "(Why is everyone so sad...? It's just Christmas.)", thought: true }
      ]);
      if (token !== runToken) return;

      // 2. Position Murph cleanly nearby in view, bouncing joyfully with hearts & golden sparkles!
      const murphSpot = new THREE.Vector3(
        savedPos.x + forward.x * 1.9 + rightVec.x * 0.55,
        0,
        savedPos.z + forward.z * 1.9 + rightVec.z * 0.55
      );
      world.murph.setActive(true);
      world.murph.position.copy(murphSpot);
      world.murph.facePointXZ(savedPos.x, savedPos.z);
      world.murph.setMood('happy');
      world.murph.triggerHeartBurst();
      audio.playFoxYip();

      // Smooth cinematic pan down to happy wagging Murph!
      await smoothPanTo(
        savedPos.clone().add(new THREE.Vector3(0, -0.35, 0)),
        murphSpot.clone().add(new THREE.Vector3(0, 0.34, 0)),
        0.95
      );
      if (token !== runToken) return;

      await wait(450);
      if (token !== runToken) return;

      // 3. Grinch wonders why Murph is still so happy!
      await ui.saySequence([
        { speaker: 'Grinch', text: '(...Why is he all happy?)', thought: true }
      ]);
      if (token !== runToken) return;

      // 4. Murph turns eagerly toward Rashia's House and barks/yips to guide the Grinch there!
      const rashiaDoorPos = new THREE.Vector3(...TOWN_LAYOUT.rashiaHouse.doorAnchor);
      world.murph.facePointXZ(rashiaDoorPos.x, rashiaDoorPos.z);
      audio.playFoxYip();
      await ui.saySequence([
        {
          speaker: 'Murph',
          text: "*Yip!* (Murph glances down Main Street toward the blue-shuttered cottage—Rashia's House—and trots eagerly ahead for you to follow.)"
        }
      ]);
      if (token !== runToken) return;

      phaseTwoState.wonderedAboutMurph = true;
      world.murph.setMood('curious');

      // Pan back smoothly to the Grinch's eyes looking toward Rashia's House
      await smoothPanTo(savedPos, rashiaDoorPos.clone().setY(1.6), 0.75);
      if (token !== runToken) return;
      camera.position.copy(savedPos);
    } finally {
      letterboxTopEl.classList.remove('active');
      letterboxBottomEl.classList.remove('active');
      if (token === runToken) {
        murphCutsceneActive = false;
        busy = false;
        manager.set('town');
        director.showToast("Follow Murph to Rashia's House!", 3600);
        player.lock();
      }
    }
  }

  // ==========================================================================
  // RASHIA'S HOUSE ("Enter?" POPUP & INTERIOR TRANSITIONS)
  // ==========================================================================
  function openRashiaEnterPopup() {
    if (busy || enterModalEl.classList.contains('open') || inRashiaHouse || saveDirUI.isOpen()) return;
    player.unlock();
    ui.promptText('');
    enterModalEl.classList.add('open');
  }

  async function enterRashiaHouseInterior() {
    enterModalEl.classList.remove('open');
    if (busy || inRashiaHouse) return;
    const token = runToken;
    busy = true;
    player.unlock();
    ui.promptText('');

    const frontDoor = world.rashiaDoor;
    if (frontDoor && frontDoor.state === 'closed') {
      audio.playDoorCreak();
      await frontDoor.open();
      if (token !== runToken) return;
    }

    await fade(ui.fade, true, 360);
    if (token !== runToken) return;

    frontDoor?.reset();
    inRashiaHouse = true;
    inCottage = false;
    phaseTwoState.enteredRashiaHouse = true;
    if (allIngredientsGathered(flags) || !kitchenPreloader.hasPreloaded()) {
      await runKitchenPreloader(false);
      if (token !== runToken) return;
    }
    syncKitchenState();

    camera.position.copy(world.rashiaHouse.entrySpawn);
    player.snapToFloor(world.rashiaHouse.kitchenAnchors.sampleFloorHeight, 0.08);
    camera.lookAt(world.rashiaHouse.rashiaPosition.x, 1.35, world.rashiaHouse.rashiaPosition.z);

    if (phaseTwoState.murphAtBedside) {
      applyMurphBedsideState();
    } else if (world.murph.visible) {
      const mPos = world.murph.findClearSpotNear(
        world.rashiaHouse.entrySpawn.x,
        0.08,
        world.rashiaHouse.entrySpawn.z,
        world.colliders,
        [0.9, -0.65]
      );
      world.murph.position.copy(mPos);
      world.murph.facePointXZ(world.rashiaHouse.rashiaPosition.x, world.rashiaHouse.rashiaPosition.z);
      world.murph.triggerMagicAppearBurst();
    }

    await fade(ui.fade, false, 420);
    if (token !== runToken) return;
    busy = false;
    director.showToast("Entered Rashia's House", 2800);
    player.lock();
  }

  async function exitRashiaHouseInterior() {
    if (busy || !inRashiaHouse) return;
    const token = runToken;
    busy = true;
    player.unlock();
    ui.promptText('');

    const exitDoor = world.rashiaHouse.exitDoor;
    if (exitDoor.state === 'closed') {
      audio.playDoorCreak();
      await exitDoor.open();
      if (token !== runToken) return;
    }

    await fade(ui.fade, true, 320);
    if (token !== runToken) return;

    exitDoor.reset();
    inRashiaHouse = false;
    setSpoonEquipped(false);
    cancelKitchenHold();
    lookAroundTimer = 0;
    hideLookAroundTags();
    world.rashiaHouse.setLookAroundActive(false);
    applyMurphBedsideState();
    syncKitchenState();
    rashiaPorchPromptCooldown = 4.0;
    const [px, py, pz] = TOWN_LAYOUT.rashiaHouse.porchSpawn;
    camera.position.set(px, py, pz);
    player.snapToFloor(undefined, 0);
    camera.lookAt(0, EYE_HEIGHT, pz);

    if (world.murph.visible) {
      const mPos = world.murph.findClearSpotNear(px, 0, pz, world.colliders, [-1.1, 0.8]);
      world.murph.position.copy(mPos);
      world.murph.triggerMagicAppearBurst();
    }

    await fade(ui.fade, false, 320);
    if (token !== runToken) return;
    busy = false;
    player.lock();
  }

  enterYesBtn.onclick = e => {
    e.stopPropagation();
    void enterRashiaHouseInterior();
  };
  enterNoBtn.onclick = e => {
    e.stopPropagation();
    enterModalEl.classList.remove('open');
    rashiaPorchPromptCooldown = 4.5;
    if (manager.mode === 'town' && !busy) player.lock();
  };

  // ==========================================================================
  // PHASE 2 QUEST: "A BOWL FOR RASHIA"
  // Sections 3–8: Bedside Scene, Warning Card, 3-Beat Choices, Exposure, Success, Recipe Book
  // ==========================================================================
  async function runRashiaBedsideIntro() {
    if (busy || phaseTwoState.rashiaIntroPlayed || !inRashiaHouse) return;
    const token = runToken;
    phaseTwoState.rashiaIntroPlayed = true;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();

    try {
      world.rashiaHouse.triggerCough(false);
      await director.play(rashiaSoupJson.rashiaIntroCutscene as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: {
          rashia: world.rashiaNpc
        },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: {},
        onSkipToEndState: () => {
          world.rashiaHouse.setExpression('sick');
        }
      });
    } finally {
      if (token === runToken) {
        world.rashiaHouse.setExpression('sick');
        busy = false;
        manager.set('town');
        player.lock();
      }
    }
  }

  async function runSoupDeliveryEndingBeat(forceReplay = false) {
    if (busy || !inRashiaHouse || (flags.soupDelivered && !forceReplay)) return;
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    cancelKitchenHold(true);

    // Place player at comfortable named bedside anchor (no clipping into bed or walls!)
    const bedsideAnchor = new THREE.Vector3(
      world.rashiaHouse.origin.x + 0.18,
      EYE_HEIGHT + 0.08,
      world.rashiaHouse.origin.z + 0.95
    );
    const savedPos = bedsideAnchor.clone();
    const savedLook = world.rashiaHouse.rashiaPosition.clone();
    const db = cookSoupJson.deliveryBeat;
    let warmthTriggered = false;
    let deliveredFinalized = false;

    if (forceReplay) {
      world.rashiaHouse.setRashiaHoldingSoup(false, false);
      world.rashiaHouse.setExpression('sick');
    }

    const triggerWarmthWaveOnce = () => {
      if (warmthTriggered) return;
      warmthTriggered = true;
      const nextWarmth = Math.min(db.warmthCap, currentWarmth + db.warmthGain);
      if (nextWarmth > currentWarmth + 0.001) {
        world.setWarmth(nextWarmth, { origin: world.rashiaHouse.rashiaPosition, duration: 3.0 });
        colourWaveSyncTimer = 3.1;
        targetWarmth = nextWarmth;
      }
    };

    const finalizeDeliveryOnce = () => {
      if (deliveredFinalized) return;
      deliveredFinalized = true;
      triggerWarmthWaveOnce();
      cookingManager.state.carryingSoup = false;
      carriedSoupViewmodel.visible = false;
      flags.soupServed = true;
      flags.soupDelivered = true;
      world.rashiaHouse.setRashiaHoldingSoup(true, false);
      world.rashiaHouse.setExpression('small-smile');
      syncKitchenState();
      saveManager.save(SOUP_DELIVERED_CHECKPOINT_FILE, captureSaveSnapshot());
      refreshMenuSaveButtons();
    };

    try {
      // Emotional Moment B & C: "Glowing Window Warmth" accompanies Soup Delivery to Rashia & Wish Falling from the Hero Tree
      audio.setCutsceneBgm('glowing-warmth', 2.4);
      // Part 1: Gentle 4-shot bedside sit-up, arc bowl hand-off, sip, Murph wag, paced dialogue & 3s warmth wave
      await director.play(db.bedsideCutscene as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: { rashia: world.rashiaNpc },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: {
          beginRashiaSitUp: () => {
            world.rashiaHouse.triggerCough(true);
            world.rashiaHouse.startRashiaSitUp(2.5);
          },
          handSoupToRashia: () => {
            const bowlWorldPos = new THREE.Vector3();
            carriedSoupViewmodel.getWorldPosition(bowlWorldPos);
            cookingManager.state.carryingSoup = false;
            carriedSoupViewmodel.visible = false;
            world.rashiaHouse.startBowlHandoffArc(bowlWorldPos, 0.9);
            world.rashiaHouse.setExpression('hopeful');
            audio.playHandoffChime();
          },
          rashiaTakeSip: () => {
            world.rashiaHouse.setRashiaSipping(true);
            world.rashiaHouse.setExpression('small-smile');
            if (world.murph.visible) {
              world.murph.triggerBedsideTailThump();
              world.murph.triggerHeartBurst();
              audio.playFoxYip();
            }
          },
          rashiaFinishSip: () => {
            world.rashiaHouse.setRashiaSipping(false);
          },
          softVoiceMurmur: () => {
            audio.playSoftGiggle();
          },
          triggerDeliveryWarmthWave: () => {
            world.rashiaHouse.setRashiaSipping(false);
            triggerWarmthWaveOnce();
          },
          finalizeSoupDelivered: () => {
            finalizeDeliveryOnce();
          }
        },
        onSkipToEndState: () => {
          finalizeDeliveryOnce();
        }
      });
      if (token !== runToken) return;
      finalizeDeliveryOnce();

      // Smooth cross-fade directly from bedside beat to Sindhu's Cottage Hero Tree (zero snap!)
      await fade(ui.fade, true, 550);
      if (token !== runToken) return;

      const wf = db.wishFall;
      world.tree.updateNamedWishText(wf.tagId, wf.tagText, wf.tagPreview);
      inRashiaHouse = false;
      inCottage = true;
      syncInteriorEnvironment();
      // Pre-aim camera cleanly at the Hero Tree's front branch BEFORE fading in!
      camera.fov = 44;
      camera.updateProjectionMatrix();
      camera.position.set(-37.65, 2.2, 32.55);
      camera.lookAt(-37.65, 2.15, 34.9);
      await fade(ui.fade, false, 550);
      if (token !== runToken) return;

      const finalizeWishOnce = () => {
        flags.rashiaWishFallen = true;
        world.tree.setWishFallenImmediate(wf.tagId);
      };

      await director.play(db.wishFallCutscene as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: {},
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: {
          beginWishTagFall: () => {
            world.tree.startWishFall(wf.tagId, 4.4);
            audio.playHandoffChime();
          },
          finalizeWishFallen: () => {
            finalizeWishOnce();
          }
        },
        onSkipToEndState: () => {
          finalizeWishOnce();
        }
      });
      if (token !== runToken) return;
      finalizeWishOnce();

      // Save completed quest checkpoint preserving bedside location & fallen wish tag
      const completedSnap = captureSaveSnapshot();
      completedSnap.player = {
        x: savedPos.x,
        y: savedPos.y,
        z: savedPos.z,
        yaw: Math.atan2(savedLook.x - savedPos.x, savedLook.z - savedPos.z),
        inCottage: false,
        inRashiaHouse: true
      };
      saveManager.save(SOUP_DELIVERED_CHECKPOINT_FILE, completedSnap);
      refreshMenuSaveButtons();

      // Trigger the final chapter ending sequence once after the wish tag settles
      if (!chapterEndingTriggered) {
        chapterEndingTriggered = true;
        manager.set('end');
        busy = true;
        player.unlock();
        ui.clearDialogue();
        ui.promptText('');
        ui.hideControlsHint();
        ui.setTreeHint();
        appEl.classList.add('cutscene-hud-hidden');

        // 1. Linger on the settled wish tag while snow, warm lighting, and music continue softly
        await wait(3000);
        if (token !== runToken) return;

        // 2. Smooth cinematic fade to black + gentle music fade with lingering chime
        audio.stopBgm(2.4);
        audio.playIntroDistantBell(0.25);
        ui.fade.style.background = '#03050a';
        await fade(ui.fade, true, 2200);
        if (token !== runToken) return;

        // 3-8. Reveal the staged Thank You & Next Quest screen
        chapterEndingUI.show(() => {
          inCottage = false;
          inRashiaHouse = false;
          pausedInMenu = false;
          busy = false;
          camera.fov = 68;
          camera.updateProjectionMatrix();
          appEl.classList.remove('cutscene-hud-hidden');
          appEl.classList.add('menu-active');
          setFadeInstant(0);
          audio.stopAllSceneLoops(0.2);
          audio.stopBgm(0.35);
          syncTitleStoryState();
          refreshMenuSaveButtons();
          manager.set('menu');
          ui.showMenu(true);
          titleScreen.setActive(true);
        });
        return;
      }
    } finally {
      if (token === runToken && !chapterEndingTriggered) {
        audio.clearCutsceneBgm(2.2);
        inCottage = false;
        inRashiaHouse = true;
        camera.fov = 68;
        camera.updateProjectionMatrix();
        busy = false;
        manager.set('town');
        syncKitchenState();
        director.showToast('Saved checkpoint: soup-delivered', 3200);
        player.lock();
      }
    }
  }

  async function talkToRashia() {
    if (busy || manager.mode !== 'town' || !inRashiaHouse) return;
    if ((cookingManager.state.carryingSoup || flags.soupServed) && !flags.soupDelivered) {
      void runSoupDeliveryEndingBeat();
      return;
    }
    const token = runToken;
    busy = true;
    player.unlock();
    ui.promptText('');

    try {
      if (flags.soupDelivered) {
        world.rashiaHouse.setExpression('small-smile');
        await ui.saySequence([
          { speaker: 'Rashia', text: cookSoupJson.deliveryBeat.afterDeliveryLine }
        ]);
      } else if (phaseTwoState.murphAtBedside) {
        // During cooking, Rashia is warm & happy with Murph by her side (never interrupts or advances cooking!)
        world.rashiaHouse.setExpression('small-smile');
        await ui.saySequence([
          { speaker: 'Rashia', text: cookSoupJson.bedsideInteractions.rashiaWhileCooking }
        ]);
      } else if (!flags.rashiaMet) {
        const lines = rashiaSoupJson.rashiaTalkLines as Array<{
          speaker: string;
          text: string;
          thought?: boolean;
          expression?: NpcExpressionState;
          cough?: boolean;
        }>;
        for (const item of lines) {
          if (token !== runToken) return;
          if (item.expression) world.rashiaHouse.setExpression(item.expression);
          if (item.cough) world.rashiaHouse.triggerCough(true);
          await ui.saySequence([{ speaker: item.speaker, text: item.text, thought: item.thought }]);
        }
        if (token !== runToken) return;

        flags.rashiaMet = true;
        world.rashiaHouse.setExpression('small-smile');
        relightRashiaWishTag();
        showNewQuestBanner(rashiaSoupJson.questTitle);
      } else {
        // Repeat visits: cough + one short line from JSON
        const repeatLines = rashiaSoupJson.rashiaRepeatLines;
        const text = repeatLines[rashiaRepeatCursor % repeatLines.length];
        rashiaRepeatCursor++;
        world.rashiaHouse.triggerCough(true);
        await ui.saySequence([{ speaker: 'Rashia', text }]);
      }
    } finally {
      if (token === runToken) {
        busy = false;
        player.lock();
      }
    }
  }

  function showWarningModal(): Promise<void> {
    player.unlock();
    ui.promptText('');
    warningModalEl.classList.add('visible');
    warningAcceptBtn.focus();
    return new Promise<void>(resolve => {
      warningResolve = () => {
        warningModalEl.classList.remove('visible');
        warningResolve = null;
        resolve();
      };
    });
  }

  warningAcceptBtn.onclick = e => {
    e.stopPropagation();
    warningResolve?.();
  };

  async function runExposureSequence(bitterLine: string) {
    const token = runToken;
    exposureActive = true;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();
    phaseTwoState.exposureAttempts++;

    const stallLookTarget = world.shop.position.clone().add(new THREE.Vector3(0, 1.45, 0));
    const startPos = camera.position.clone();
    const pushTarget = startPos.clone().lerp(world.shop.position.clone().setY(1.52), 0.34);

    try {
      letterboxTopEl.classList.add('active');
      letterboxBottomEl.classList.add('active');

      // 1. Grinch speaks the bitter line sharply
      await ui.saySequence([{ speaker: 'Grinch', text: bitterLine }]);
      if (token !== runToken) return;

      // 2. Music cuts to silence -> ominous low drone + creeping red vignette + nearby townsfolk ring in!
      audio.stopBgm(0.15);
      audio.playExposureDrone(5.4);
      audio.playTownsfolkMurmur(3.8);
      redVignetteEl.classList.add('active');
      world.startExposureRing(camera.position);

      // Shopkeeper expression cascade: warm -> shocked -> hurt -> angry while camera slowly pushes in
      world.shopkeeperNpc.setExpression('shocked', 0.22);
      const pushStart = performance.now();
      const startQuat = camera.quaternion.clone();
      const dummyCam = camera.clone();
      dummyCam.position.copy(pushTarget);
      dummyCam.lookAt(stallLookTarget);
      const endQuat = dummyCam.quaternion.clone();
      let hurtSet = false;
      let angrySet = false;
      while (true) {
        if (token !== runToken) return;
        const rawT = Math.min(1, (performance.now() - pushStart) / 2100);
        const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        camera.position.lerpVectors(startPos, pushTarget, eased);
        camera.quaternion.slerpQuaternions(startQuat, endQuat, eased);
        if (!hurtSet && rawT >= 0.38) {
          hurtSet = true;
          world.shopkeeperNpc.setExpression('hurt', 0.24);
        }
        if (!angrySet && rawT >= 0.72) {
          angrySet = true;
          world.shopkeeperNpc.setExpression('angry', 0.22);
        }
        if (rawT >= 1) break;
        await new Promise(r => requestAnimationFrame(r));
      }

      // 3. Shopkeeper's devastating exposure line
      await ui.saySequence([
        { speaker: 'Shopkeeper', text: rashiaSoupJson.exposure.shopkeeperLine }
      ]);
      if (token !== runToken) return;

      // 4. Cut to black + red game-over screen ("Paschia saw who you really are.")
      letterboxTopEl.classList.remove('active');
      letterboxBottomEl.classList.remove('active');
      exposureOverlayEl.classList.add('visible');
    } catch {
      exposureOverlayEl.classList.add('visible');
    }
  }

  async function runSoupSuccessCutscene() {
    if (flags.hasRecipeBook) return;
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.hideControlsHint();
    flags.storyConveyed = true;

    const fullDef = rashiaSoupJson.successCutscene as unknown as CutsceneDefinition;
    const splitIdx = fullDef.steps.findIndex(
      s => s.type === 'callback' && 'name' in s && s.name === 'rashiaPortraitFlash'
    );
    const part1Def: CutsceneDefinition = {
      ...fullDef,
      id: `${fullDef.id}-part1`,
      steps: splitIdx >= 0 ? fullDef.steps.slice(0, splitIdx) : fullDef.steps
    };
    const part2Steps =
      splitIdx >= 0
        ? fullDef.steps
            .slice(splitIdx + 1)
            .filter(
              s =>
                !(s.type === 'wait' && 'duration' in s && s.duration === 2.0) &&
                !(s.type === 'dialogue' && 'lineId' in s && s.lineId === 'grinch_thought')
            )
        : [];
    const part2Def: CutsceneDefinition = {
      ...fullDef,
      id: `${fullDef.id}-part2`,
      steps: part2Steps
    };

    let skippedWholeSequence = false;
    let rashiaBedroomPlayed = false;

    const finishSuccessState = () => {
      rashiaFlashEl.classList.remove('visible');
      warmVignetteEl.classList.remove('active');
      inRashiaHouse = false;
      inCottage = false;
      world.setActiveZone('outdoor');
      syncInteriorEnvironment();
      camera.fov = 68;
      camera.updateProjectionMatrix();
      audio.setCinematicAmbienceDuck(false, 0.35);
      setFadeInstant(0);
      flags.storyConveyed = true;
      flags.soupOffered = true;
      flags.hasRecipeBook = true;
      grantRecipeBookItem();
      world.marketProps.recipeBook.visible = false;
      world.shopkeeperNpc.setExpression('warm-smile', 0.2);
      setWarmthImmediate(rashiaSoupJson.colourWaveTargetWarmth);
    };

    const run3DRashiaBedroomVision = async (): Promise<boolean> => {
      if (rashiaBedroomPlayed || token !== runToken) return true;
      rashiaBedroomPlayed = true;

      // Save market camera state so we return seamlessly to the exact stall framing
      const marketCamPos = camera.position.clone();
      const marketCamQuat = camera.quaternion.clone();
      const marketFov = camera.fov;

      // Soften market ambience and shift smoothly into quiet, melancholic bedroom mood
      audio.setCinematicAmbienceDuck(true, 0.55);
      audio.setMusicMood('rashia', 0.9);
      ui.clearDialogue();

      ui.fade.style.background = '#050812';
      await fade(ui.fade, true, 540);
      if (token !== runToken) return false;

      // Enter the actual 3D Rashia bedroom scene (wide shot -> slow push toward Rashia in bed)
      inRashiaHouse = true;
      inCottage = false;
      world.setActiveZone('rashia');
      syncInteriorEnvironment();
      world.rashiaHouse.setExpression('weak');

      const widePos = new THREE.Vector3(83.88, 1.58, 22.68);
      const closePos = new THREE.Vector3(85.32, 1.24, 22.22);
      const wideLook = new THREE.Vector3(86.82, 0.95, 23.12);
      const closeLook = new THREE.Vector3(86.88, 0.96, 23.25);
      const curPos = new THREE.Vector3();
      const curLook = new THREE.Vector3();

      camera.fov = 52;
      camera.updateProjectionMatrix();
      camera.position.copy(widePos);
      camera.lookAt(wideLook);

      skipFillEl.style.width = '0%';
      skipHintEl.classList.add('visible');
      let holdSkipSec = 0;
      let visionSkipped = false;

      const animateVision = (durationMs: number, onStep: (t: number) => void): Promise<boolean> =>
        new Promise(resolve => {
          const start = performance.now();
          let prev = start;
          const step = (now: number) => {
            const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
            prev = now;
            if (token !== runToken) {
              resolve(false);
              return;
            }
            if (eKeyHeld) {
              holdSkipSec = Math.min(1.0, holdSkipSec + dt);
              skipFillEl.style.width = `${Math.round((holdSkipSec / 1.0) * 100)}%`;
              if (holdSkipSec >= 1.0) {
                visionSkipped = true;
                resolve(false);
                return;
              }
            } else if (holdSkipSec > 0) {
              holdSkipSec = Math.max(0, holdSkipSec - dt * 2.5);
              skipFillEl.style.width = `${Math.round((holdSkipSec / 1.0) * 100)}%`;
            }
            const t = Math.min(1, (now - start) / Math.max(1, durationMs));
            onStep(t);
            if (t >= 1) resolve(true);
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });

      const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

      try {
        await fade(ui.fade, false, 640);
        if (token !== runToken) return false;

        // Subtle cough in the quiet bedroom as camera glides slowly from wide shot toward Rashia
        audio.playRashiaCough();
        const pushOk = await animateVision(3600, t => {
          const e = easeInOut(t);
          curPos.lerpVectors(widePos, closePos, e);
          curLook.lerpVectors(wideLook, closeLook, e);
          camera.position.copy(curPos);
          camera.lookAt(curLook);
          camera.fov = 52 - e * 8;
          camera.updateProjectionMatrix();
        });

        // Quiet hold on Rashia resting unwell before returning to the Grinch's decision
        if (pushOk) {
          await animateVision(1400, () => {});
        }
      } finally {
        skipHintEl.classList.remove('visible');
        skipFillEl.style.width = '0%';
      }

      if (token !== runToken) return false;

      // Transition smoothly back to the market stall
      await fade(ui.fade, true, 520);
      if (token !== runToken) return false;

      inRashiaHouse = false;
      inCottage = false;
      world.setActiveZone('outdoor');
      syncInteriorEnvironment();
      camera.position.copy(marketCamPos);
      camera.quaternion.copy(marketCamQuat);
      camera.fov = marketFov;
      camera.updateProjectionMatrix();

      await fade(ui.fade, false, 480);
      if (token !== runToken) return false;

      if (visionSkipped) {
        skippedWholeSequence = true;
        finishSuccessState();
        return false;
      }

      // Subtle warm shift as the Grinch makes his decision
      audio.setMusicMood('village', 1.2);
      audio.setCinematicAmbienceDuck(false, 0.7);
      return true;
    };

    const sharedCallbacks = {
      triggerColourWave: () => {
        const dur = rashiaSoupJson.colourWaveDurationSec;
        const targetW = rashiaSoupJson.colourWaveTargetWarmth;
        audio.playColourWaveMotif();
        world.setWarmth(targetW, { origin: world.shop.position.clone(), duration: dur });
        colourWaveSyncTimer = dur + 0.15;
        dull.remove(world.scene, canvas, world.defaultFog);
      },
      slideRecipeBookToGrinch: () => {
        const book = world.marketProps.recipeBook;
        book.visible = true;
        const from = new THREE.Vector3(7.54, 1.12, 57.76);
        const to = new THREE.Vector3(6.85, 1.18, 56.5);
        book.position.copy(from);
        const start = performance.now();
        const stepSlide = () => {
          if (token !== runToken || !book.visible) return;
          const t = Math.min(1, (performance.now() - start) / 600);
          const eased = 1 - Math.pow(1 - t, 3);
          book.position.lerpVectors(from, to, eased);
          book.rotation.y = eased * 0.45;
          if (t < 1) requestAnimationFrame(stepSlide);
        };
        requestAnimationFrame(stepSlide);
      },
      completeSoupQuestIntro: () => {
        flags.soupOffered = true;
        flags.hasRecipeBook = true;
        grantRecipeBookItem();
      }
    };

    try {
      // 1. Play market conversation up through the shopkeeper's "stripped of joy" line
      await director.play(part1Def, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: { shopkeeper: world.shopkeeperNpc },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: sharedCallbacks,
        onSkipToEndState: () => {
          skippedWholeSequence = true;
          finishSuccessState();
        }
      });
      if (token !== runToken || skippedWholeSequence) return;

      // 2. Trigger the 3D Rashia bedroom cutscene immediately after the "stripped of joy" line
      const cont = await run3DRashiaBedroomVision();
      if (token !== runToken || !cont || skippedWholeSequence) return;

      // 3. Return to the Grinch's decision ("I'll make the soup myself.") -> shopkeeper reaction -> soup quest activation
      await director.play(part2Def, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: { shopkeeper: world.shopkeeperNpc },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: sharedCallbacks,
        onSkipToEndState: () => {
          skippedWholeSequence = true;
          finishSuccessState();
        }
      });
    } finally {
      if (token === runToken) {
        rashiaFlashEl.classList.remove('visible');
        inRashiaHouse = false;
        inCottage = false;
        world.setActiveZone('outdoor');
        syncInteriorEnvironment();
        camera.fov = 68;
        camera.updateProjectionMatrix();
        audio.setCinematicAmbienceDuck(false, 0.35);
        setFadeInstant(0);
        flags.storyConveyed = true;
        flags.soupOffered = true;
        flags.hasRecipeBook = true;
        grantRecipeBookItem();
        world.marketProps.recipeBook.visible = false;
        world.shopkeeperNpc.setExpression('warm-smile', 0.2);
        if (colourWaveSyncTimer <= 0) {
          setWarmthImmediate(rashiaSoupJson.colourWaveTargetWarmth);
        }
        busy = false;
        manager.set('town');
        player.lock();
      }
    }
  }

  async function runSoupConversation() {
    if (busy || manager.mode !== 'town') return;
    if (!phaseTwoState.active || !flags.rashiaMet || flags.storyConveyed) return;
    const token = runToken;
    busy = true;
    player.unlock();
    ui.promptText('');

    // Position Grinch neatly in front of the stall facing the Shopkeeper & autosave checkpoint BEFORE warning card!
    camera.position.set(6.75, EYE_HEIGHT, 55.9);
    player.snapToFloor(undefined, 0);
    camera.lookAt(world.shop.position.x, 1.48, world.shop.position.z);
    saveManager.save(rashiaSoupJson.warning.checkpointName, captureSaveSnapshot());
    refreshMenuSaveButtons();

    // 1. Show storybook Warning Box every attempt
    await showWarningModal();
    if (token !== runToken) return;

    // 2. 3-Beat Choice Dialogue (who -> condition -> request)
    const beats = rashiaSoupJson.conversation.beats as Array<
      DialogueChoiceNode & {
        vagueResponse: { speaker: string; expression: NpcExpressionState; line: string };
      }
    >;
    const beatMap = new Map(beats.map(b => [b.id, b]));
    world.shopkeeperNpc.setExpression(
      (rashiaSoupJson.conversation.opening.expression as NpcExpressionState) ?? 'drained',
      0.25
    );

    let currentBeatId = beats[0].id;
    while (token === runToken) {
      const beat = beatMap.get(currentBeatId);
      if (!beat) break;
      if (beat.expression) {
        world.shopkeeperNpc.setExpression(beat.expression as NpcExpressionState, 0.25);
      }

      const picked = await dialogueChoices.prompt(beat);
      if (token !== runToken) return;

      if (picked.tone === 'bitter') {
        busy = false;
        await runExposureSequence(picked.text);
        return;
      }

      if (picked.tone === 'vague') {
        world.shopkeeperNpc.setExpression(beat.vagueResponse.expression, 0.2);
        await ui.saySequence([{ speaker: beat.vagueResponse.speaker, text: beat.vagueResponse.line }]);
        if (token !== runToken) return;
        // Same beat repeats with no penalty!
        continue;
      }

      // Kind choice: advance to next beat or Success!
      if (picked.next === 'success') {
        busy = false;
        await runSoupSuccessCutscene();
        return;
      }
      currentBeatId = picked.next;
    }
  }

  exposureTryAgainBtn.onclick = e => {
    e.stopPropagation();
    const attempts = phaseTwoState.exposureAttempts;
    exposureOverlayEl.classList.remove('visible');
    redVignetteEl.classList.remove('active');
    exposureActive = false;
    const cp = saveManager.getByName(SOUP_CHECKPOINT_FILE);
    if (cp) {
      void applySaveRecord(cp, attempts);
    } else {
      // Fallback: place right back in front of stall cleanly
      world.resetTownsfolkFromExposure();
      camera.position.set(6.75, EYE_HEIGHT, 55.9);
      camera.lookAt(world.shop.position.x, 1.48, world.shop.position.z);
      busy = false;
      manager.set('town');
      player.lock();
    }
  };

  exposureMainMenuBtn.onclick = e => {
    e.stopPropagation();
    exposureOverlayEl.classList.remove('visible');
    redVignetteEl.classList.remove('active');
    exposureActive = false;
    world.resetTownsfolkFromExposure();
    audio.startBgm();
    manager.set('menu');
    busy = false;
    refreshMenuSaveButtons();
    ui.showMenu(true);
    setFadeInstant(0);
  };

  saveOpenRecipeBtn.onclick = e => {
    e.stopPropagation();
    saveDirUI.close();
    cancelGatherHold();
    cancelKitchenHold();
    recipeBookUI.open(cookingManager.state.step, cookingManager.state.introPlayed);
  };

  recipeBookUI.onClose = () => {
    if (manager.mode === 'town' && !busy && !dialogueChoices.isOpen() && !warningModalEl.classList.contains('visible')) {
      player.lock();
    }
  };

  // ==========================================================================
  // PHASE 2 FOREST QUEST: "INGREDIENTS FROM THE WOOD" (PINEWHISTLE WOOD)
  // ==========================================================================
  const forestIngredientMeta = new Map(
    forestQuestJson.ingredients.map(item => [item.id, item])
  );
  const spotByObject = new Map<THREE.Object3D, ForestIngredientSpot>(
    world.forest.ingredientSpots.map(s => [s.object, s])
  );

  function cancelGatherHold() {
    holdingGatherKey = false;
    activeGatherSpot = null;
    gatherElapsed = 0;
    gatherPuffCooldown = 0;
    gatherRingEl.classList.remove('active');
    gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC);
  }

  async function runForestCompletionCutscene() {
    if (busy || phaseTwoState.forestCompletionPlayed) return;
    const token = runToken;
    phaseTwoState.forestCompletionPlayed = true;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    cancelGatherHold();

    try {
      await director.play(forestQuestJson.completionCutscene as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: {},
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: {
          murphCelebrateSpin: () => {
            audio.playFoxYip();
            world.murph.setMood('happy');
            world.murph.triggerHeartBurst();
            const spinStart = performance.now();
            const baseYaw = world.murph.rotation.y;
            const stepSpin = () => {
              if (token !== runToken) return;
              const t = Math.min(1, (performance.now() - spinStart) / 950);
              world.murph.rotation.y = baseYaw + t * Math.PI * 4;
              if (t < 1) requestAnimationFrame(stepSpin);
            };
            requestAnimationFrame(stepSpin);
          },
          forestGlowPulse: () => {
            world.forest.triggerCompletionGlow();
          },
          finishForestQuest: () => {
            phaseTwoState.forestCompletionPlayed = true;
          }
        },
        onSkipToEndState: () => {
          phaseTwoState.forestCompletionPlayed = true;
        }
      });
    } finally {
      if (token === runToken) {
        phaseTwoState.forestCompletionPlayed = true;
        busy = false;
        manager.set('town');
        player.lock();
      }
    }
  }

  function collectIngredientSpot(spot: ForestIngredientSpot) {
    if (spot.collected || flags[spot.flagKey]) return;
    cancelGatherHold();

    flags[spot.flagKey] = true;
    if (!phaseTwoState.collectedSpots.includes(spot.spotId)) {
      phaseTwoState.collectedSpots.push(spot.spotId);
    }
    spot.setCollected(true);
    recipeBookUI.refresh();

    // Audio chime + 20m local colour bloom + small global warmth boost (+0.03)
    audio.playGatherComplete();
    world.forest.triggerLocalBloom(spot.position);
    world.forest.triggerGatherPuff(spot.position);
    const nextW = Math.min(1, currentWarmth + forestQuestJson.config.warmthGainPerPickup);
    targetWarmth = nextW;

    // Murph celebrates every pickup with a happy bounce, hearts & yip!
    world.murph.setMood('happy');
    world.murph.triggerHeartBurst();
    audio.playFoxYip();
    idleHintElapsed = 0;
    murphHintSpot = undefined;

    const count = getGatheredIngredientCount(flags);
    const meta = forestIngredientMeta.get(spot.ingredientId);
    const toastMsg = meta
      ? meta.toastFormat.replace('{count}', String(count))
      : `Collected ingredient (${count}/5)`;
    director.showToast(toastMsg, 3400);

    if (allIngredientsGathered(flags) && !phaseTwoState.forestCompletionPlayed) {
      const token = runToken;
      setTimeout(() => {
        if (token === runToken) void runForestCompletionCutscene();
      }, 450);
    }
  }

  // ==========================================================================
  // PHASE 2 COOKING QUEST: "COOK THE SOUP" (RASHIA'S KITCHEN)
  // ==========================================================================
  const stationByObject = new Map<THREE.Object3D, KitchenStationId>();
  const kitchenStationIds: KitchenStationId[] = [
    'firebox',
    'woodBox',
    'matches',
    'waterBucket',
    'prepCounter',
    'mortar',
    'soupPot',
    'servingTray'
  ];

  async function runKitchenIntroCutscene() {
    if (busy || cookingManager.state.introPlayed || !inRashiaHouse || !allIngredientsGathered(flags)) return;
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    cancelKitchenHold();

    const finishIntro = () => {
      cookingManager.markIntroPlayed();
      syncKitchenState();
    };

    try {
      await director.play(cookSoupJson.introCutscene as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: { rashia: world.rashiaNpc },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: {
          placeIngredientBasket: () => {
            cookingManager.markIntroPlayed();
            syncKitchenState();
            audio.playWoodPlace();
          }
        },
        onSkipToEndState: () => {
          finishIntro();
        }
      });
    } finally {
      if (token === runToken) {
        finishIntro();
        busy = false;
        manager.set('town');
        if (!phaseTwoState.murphAtBedside) {
          await runMurphBedsideCutscene();
          if (token !== runToken) return;
        }
        if (!firstCookHintShown) {
          firstCookHintShown = true;
          controlsHintEl.textContent = `${baseControlsHintText} · ${cookSoupJson.lookAround.controlsHintSuffix}`;
          ui.showControlsHint(9500);
        }
        // Open the Recipe Book right after intro + Murph bedside beat so the player sees all 9 unlocked Cooking Steps!
        recipeBookUI.open(cookingManager.state.step, true);
      }
    }
  }

  /**
   * Short skippable (~8s) beat right as cooking begins:
   * Murph trots through the archway, settles on the bedside mat beside Rashia, nuzzles her hand,
   * Rashia switches to her warm happy-weak baseline, and the Grinch watches from the archway.
   */
  async function runMurphBedsideCutscene() {
    if (busy || phaseTwoState.murphAtBedside || !inRashiaHouse) return;
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    cancelKitchenHold();

    const ka = world.rashiaHouse.kitchenAnchors;
    const startPos = ka.archwayCenter.clone().setY(0.08);
    const endPos = ka.murphBedsideSpot.clone();

    const finalizeBedside = () => {
      phaseTwoState.murphAtBedside = true;
      applyMurphBedsideState();
      syncKitchenState();
    };

    try {
      await director.play(cookSoupJson.murphBedsideCutscene as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: { rashia: world.rashiaNpc },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: {
          murphTrotToBedside: () => {
            world.murph.setActive(true);
            world.murph.setBedsideMode(false);
            world.murph.scale.setScalar(1);
            world.murph.position.copy(startPos);
            world.murph.triggerMagicAppearBurst();
            audio.playFoxYip();
            const trotStart = performance.now();
            const stepTrot = () => {
              if (token !== runToken || phaseTwoState.murphAtBedside) return;
              const t = Math.min(1, (performance.now() - trotStart) / 1150);
              const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
              world.murph.position.lerpVectors(startPos, endPos, eased);
              world.murph.position.y = 0.08 + Math.abs(Math.sin(t * Math.PI * 4)) * 0.06;
              world.murph.facePointXZ(endPos.x, endPos.z, 0.35);
              if (t < 1) requestAnimationFrame(stepTrot);
              else {
                world.murph.position.copy(endPos);
                world.murph.facePointXZ(ka.murphBedsideLookAt.x, ka.murphBedsideLookAt.z, 1);
              }
            };
            requestAnimationFrame(stepTrot);
          },
          rashiaStartledThenHappy: () => {
            world.rashiaHouse.setExpression('surprised');
            setTimeout(() => {
              if (token === runToken) world.rashiaHouse.setExpression('small-smile');
            }, 520);
          },
          murphNuzzleRashia: () => {
            world.murph.position.copy(endPos);
            world.murph.setBedsideMode(true, endPos, ka.murphBedsideLookAt);
            world.murph.triggerHeartBurst();
            world.rashiaHouse.setMurphAtBedside(true);
            audio.playFoxNuzzle();
            audio.playSoftGiggle();
          },
          finalizeMurphBedside: () => {
            finalizeBedside();
          }
        },
        onSkipToEndState: () => {
          finalizeBedside();
        }
      });
    } finally {
      if (token === runToken) {
        finalizeBedside();
        busy = false;
        manager.set('town');
      }
    }
  }

  async function runSimmerCutscene() {
    if (busy || !inRashiaHouse || cookingManager.state.step !== 7) return;
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    cancelKitchenHold();

    const finishSimmer = () => {
      world.rashiaHouse.setPotLidOn(false, false);
      const res = cookingManager.completeSimmerCutscene();
      world.rashiaHouse.setExpression('hopeful');
      syncKitchenState();
      if (res.thought) director.showToast(res.thought, 3400);
    };

    // Place fitted red enamel lid on the deep stockpot with gentle rolling boil rattle!
    world.rashiaHouse.setPotLidOn(true, true);
    audio.playLidRattle();
    const lidRattleInterval = window.setInterval(() => {
      if (token === runToken && cookingManager.state.step === 7) {
        audio.playLidRattle();
      }
    }, 1150);

    try {
      await director.play(cookSoupJson.simmerCutscene as unknown as CutsceneDefinition, {
        scene: world.scene,
        camera,
        ui,
        audio,
        npcs: { rashia: world.rashiaNpc },
        getProp: name => world.marketProps.getProp(name),
        startNpcWalk: () => Promise.resolve(),
        callbacks: {
          simmerStageWarming: () => {
            world.rashiaHouse.syncCookingVisuals({ ...cookingManager.state, simmerDone: true }, waterSystem.state);
            audio.setCookingLoops(true, 1.0);
          },
          simmerRashiaHopeful: () => {
            world.rashiaHouse.setExpression('hopeful');
            if (world.murph.visible && phaseTwoState.murphAtBedside) {
              world.murph.triggerBedsideTailThump();
              audio.playFoxYip();
            }
          },
          completeSimmerStep: () => {
            finishSimmer();
          }
        },
        onSkipToEndState: () => {
          finishSimmer();
        }
      });
    } finally {
      clearInterval(lidRattleInterval);
      world.rashiaHouse.setPotLidOn(false, false);
      if (token === runToken) {
        if (cookingManager.state.step === 7) finishSimmer();
        busy = false;
        manager.set('town');
        player.lock();
      }
    }
  }

  async function runMemoryJoyCutscene() {
    if (busy || !inRashiaHouse || cookingManager.state.step !== 8 || cookingManager.state.memoryDone) return;
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.clearDialogue();
    barkSubtitleEl.classList.remove('visible');
    cancelKitchenHold(true);

    // Preserve first-person POV standing by the pot (NEVER switch to third-person or show Grinch's face!)
    const potPos = world.rashiaHouse.kitchenAnchors.pot.clone();
    const fpStartPos = camera.position.clone();
    const fpStartRot = camera.rotation.clone();
    const fpPotLook = new THREE.Vector3(potPos.x, potPos.y + 0.04, potPos.z);

    let joyBloomed = false;
    const bloomJoyOnce = () => {
      if (joyBloomed) return;
      joyBloomed = true;
      cookingManager.completeMemoryCutscene();
      syncKitchenState();
      world.rashiaHouse.setSoupTransformProgress(1);
      world.rashiaHouse.setExpression('small-smile');
      const nextWarmth = Math.min(1, currentWarmth + cookSoupJson.globalWarmthGainOnJoy);
      targetWarmth = nextWarmth;
    };

    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    const animateBeat = (durationMs: number, onStep: (t: number) => void): Promise<boolean> =>
      new Promise(resolve => {
        const start = performance.now();
        const step = (now: number) => {
          if (token !== runToken) {
            resolve(false);
            return;
          }
          const t = Math.min(1, (now - start) / Math.max(1, durationMs));
          onStep(t);
          if (t >= 1) resolve(true);
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

    try {
      // 1. First-person tasting moment: quiet the cooking ambience, bland dull soup in front of player
      audio.setCinematicAmbienceDuck(true, 0.5);
      audio.setCookingLoops(true, 0.18);
      audio.playSpoonStir();
      world.rashiaHouse.setSoupTransformProgress(0);
      await wait(450);
      if (token !== runToken) return;

      await ui.saySequence([memorySeqJson.introLine], false, 'cutscene');
      if (token !== runToken) return;

      // Brief quiet pause so the player absorbs that the soup is bland
      await wait(550);
      if (token !== runToken) return;

      // 2. First-person realization: "JOY IS THE SECRET TO THIS SOUP." over the live pot view
      audio.playHandoffChime();
      // Emotional Moment A: "Glowing Window Warmth" begins strictly at the Final Realisation & Memory Montage
      audio.setCutsceneBgm('glowing-warmth', 2.4);
      joyRealizationEl.classList.add('visible');
      await wait(2900);
      joyRealizationEl.classList.remove('visible');
      if (token !== runToken) return;
      await wait(750);
      if (token !== runToken) return;

      // 3 & 4. Happy Memory Montage + Continuous Realization Monologue + Stitched Underwater Callback!
      const monologueCues = memorySeqJson.monologueSubtitles ?? [];
      let lastLiveSubtitle: string | null = null;
      const updateMonologueSubtitle = (text: string | null) => {
        if (text === lastLiveSubtitle) return;
        lastLiveSubtitle = text;
        if (text) {
          ui.showCinematicSubtitle({ speaker: 'Grinch', text, thought: true });
        } else {
          ui.hideCinematicSubtitle(false);
        }
      };
      const syncSubtitleForTime = (tSec: number) => {
        let matched: string | null = null;
        for (let i = 0; i < monologueCues.length; i++) {
          const c = monologueCues[i];
          if (tSec >= c.startSec && tSec <= c.endSec) {
            matched = c.text;
            break;
          }
        }
        updateMonologueSubtitle(matched);
      };

      const monologue = await voiceManager.startTimedMonologue(
        memorySeqJson.monologueAudioUrl,
        memorySeqJson.monologueDurationSec
      );
      if (token !== runToken) {
        monologue.stop(0.1);
        return;
      }

      let flashbackRes: { skipped: boolean } = { skipped: false };
      let underwaterSkipped = false;

      try {
        memoryFlashbackActive = true;
        flashbackRes = await playMemoryFlashback3D({
          world,
          camera,
          audio,
          bloomPass,
          renderer,
          savedWarmth: currentWarmth,
          isCancelled: () => token !== runToken,
          getAudioTimeSec: () => monologue.getElapsedSec(),
          onSubtitleUpdate: updateMonologueSubtitle,
          stitchExitToFade: true,
          onSyncInteriorFlags: (rashiaFlag, cottageFlag) => {
            inRashiaHouse = rashiaFlag;
            inCottage = cottageFlag;
            syncInteriorEnvironment();
          },
          onCaption: () => {
            memoryCaptionEl.classList.remove('visible');
            memoryCaptionEl.textContent = '';
          },
          onVisibleActorsChange: actors => {
            memoryVisibleActors = actors;
          }
        });
        memoryFlashbackActive = false;
        if (token !== runToken) {
          monologue.stop(0.1);
          return;
        }

        if (flashbackRes.skipped) {
          monologue.stop(0.12);
          ui.hideCinematicSubtitle(true);
          document.querySelector<HTMLElement>('#eyelid-top')?.classList.remove('closed');
          document.querySelector<HTMLElement>('#eyelid-bottom')?.classList.remove('closed');
          inRashiaHouse = true;
          inCottage = false;
          syncInteriorEnvironment();
          applyMurphBedsideState();
          camera.position.copy(fpStartPos);
          camera.lookAt(fpPotLook);
          bloomJoyOnce();
          return;
        }

        // 4b. STITCHED DIRECTLY AFTER RASHIA: Underwater Frozen-Lake Looking Part ("Perhaps... Perhaps Christmas was never in that star...")
        const skipHintEl = document.querySelector<HTMLElement>('#skip-hint');
        const skipFillEl = document.querySelector<HTMLElement>('#skip-fill');
        let holdSkipE = false;
        let holdSkipElapsed = 0;
        const SKIP_UW_SEC = 0.85;
        const onUwKeyDown = (e: KeyboardEvent) => {
          if (e.code === 'KeyE') holdSkipE = true;
        };
        const onUwKeyUp = (e: KeyboardEvent) => {
          if (e.code === 'KeyE') {
            holdSkipE = false;
            holdSkipElapsed = 0;
            if (skipFillEl) skipFillEl.style.width = '0%';
          }
        };
        const onUwBlur = () => {
          holdSkipE = false;
          holdSkipElapsed = 0;
          if (skipFillEl) skipFillEl.style.width = '0%';
        };
        addEventListener('keydown', onUwKeyDown);
        addEventListener('keyup', onUwKeyUp);
        addEventListener('blur', onUwBlur);
        skipHintEl?.classList.add('visible');
        if (skipFillEl) skipFillEl.style.width = '0%';

        try {
          // Hand off seamlessly from Rashia's closed eyelids -> black fade -> Underwater Frozen-Lake Callback
          ui.fade.classList.add('in');
          await wait(180);
          document.querySelector<HTMLElement>('#eyelid-top')?.classList.remove('closed');
          document.querySelector<HTMLElement>('#eyelid-bottom')?.classList.remove('closed');

          // Compute exact remaining hold duration so underwater scene ends cleanly right after "I've been looking in the wrong place."
          const elapsedAtStitch = monologue.getElapsedSec();
          const remainingMonologueSec = Math.max(3.6, memorySeqJson.underwaterEndSec - elapsedAtStitch);
          // UnderwaterReflectionCinematic has descend(0.75) + lean(1.45) + exit(0.80) = 3.0s around holdSec
          const exactHoldSec = Math.max(2.6, remainingMonologueSec - 3.0);

          await underwaterReflection.play({
            mode: 'callback',
            camera,
            audio,
            fadeEl: ui.fade,
            holdSec: exactHoldSec,
            isCancelled: () => token !== runToken || underwaterSkipped,
            onProgress: () => {
              syncSubtitleForTime(monologue.getElapsedSec());
              if (holdSkipE) {
                holdSkipElapsed += 0.016;
                if (skipFillEl) {
                  skipFillEl.style.width = `${Math.min(100, (holdSkipElapsed / SKIP_UW_SEC) * 100)}%`;
                }
                if (holdSkipElapsed >= SKIP_UW_SEC) {
                  underwaterSkipped = true;
                  monologue.stop(0.12);
                  ui.hideCinematicSubtitle(true);
                }
              }
            }
          });
        } finally {
          removeEventListener('keydown', onUwKeyDown);
          removeEventListener('keyup', onUwKeyUp);
          removeEventListener('blur', onUwBlur);
          skipHintEl?.classList.remove('visible');
          if (skipFillEl) skipFillEl.style.width = '0%';
          ui.hideCinematicSubtitle(false);
        }
      } finally {
        monologue.stop(0.2);
      }

      if (token !== runToken) return;

      // 5. FADE BACK TO RASHIA'S KITCHEN POT -> THEN THE SOUP TURNS GOLDEN!
      inRashiaHouse = true;
      inCottage = false;
      syncInteriorEnvironment();
      applyMurphBedsideState();
      camera.position.copy(fpStartPos);
      camera.lookAt(fpPotLook);

      if (underwaterSkipped) {
        ui.fade.classList.remove('in');
        bloomJoyOnce();
        return;
      }

      // Smooth fade back into the kitchen pot (still bland for a beat, then blooms golden!)
      ui.fade.classList.add('in');
      world.rashiaHouse.setSoupTransformProgress(0);
      await wait(320);
      ui.fade.classList.remove('in');
      await wait(520);
      if (token !== runToken) return;

      // 6. Golden particles flow into the pot -> 4-stage smooth animated soup transformation
      audio.playColourWaveMotif();
      audio.setMusicMood('restoration', 1.6);
      audio.setCookingLoops(true, 0.45);
      let lastSpark = 0;

      await animateBeat(3400, t => {
        const e = easeInOut(t);
        world.rashiaHouse.setSoupTransformProgress(e);
        if (t - lastSpark >= 0.18 && t < 0.78) {
          lastSpark = t;
          world.rashiaHouse.triggerKitchenBurst('spark', potPos);
        }
        if (t > 0.45) {
          audio.setCookingLoops(true, 0.72);
        }
        camera.lookAt(fpPotLook);
      });
      if (token !== runToken) return;

      bloomJoyOnce();

      // 7. First-person realization payoff: gentle lean closer to the steaming golden soup + "(...Warm.)"
      const toPot = new THREE.Vector3().subVectors(fpPotLook, fpStartPos).setY(0).normalize();
      const leanPos = fpStartPos.clone().addScaledVector(toPot, 0.13);
      leanPos.y = fpStartPos.y - 0.035;
      const curCam = new THREE.Vector3();

      await animateBeat(1350, t => {
        const e = easeInOut(t);
        curCam.lerpVectors(fpStartPos, leanPos, e);
        camera.position.copy(curCam);
        camera.lookAt(fpPotLook);
      });
      if (token !== runToken) return;

      const warmLine = memorySeqJson.postGoldenLine;
      if (warmLine) {
        ui.showCinematicSubtitle({ speaker: warmLine.speaker, text: warmLine.text, thought: warmLine.thought, voiceId: warmLine.id });
        const warmRes = await voiceManager.speakAndWait({
          speaker: warmLine.speaker,
          text: warmLine.text,
          thought: warmLine.thought,
          voiceId: warmLine.id
        });
        if (!warmRes.played) {
          await wait(warmLine.fallbackDurationMs);
        } else {
          await wait(450);
        }
        ui.hideCinematicSubtitle(false);
      }
      if (token !== runToken) return;

      await animateBeat(850, t => {
        const e = easeInOut(t);
        curCam.lerpVectors(leanPos, fpStartPos, e);
        camera.position.copy(curCam);
        camera.lookAt(fpPotLook);
      });
    } finally {
      memoryFlashbackActive = false;
      document.querySelector<HTMLElement>('#eyelid-top')?.classList.remove('closed');
      document.querySelector<HTMLElement>('#eyelid-bottom')?.classList.remove('closed');
      ui.hideCinematicSubtitle(true);
      ui.fade.classList.remove('in');
      joyRealizationEl.classList.remove('visible');
      memoryCaptionEl.classList.remove('visible');
      memoryCaptionEl.textContent = '';
      if (token === runToken) {
        audio.clearCutsceneBgm(2.2);
        inRashiaHouse = true;
        inCottage = false;
        syncInteriorEnvironment();
        applyMurphBedsideState();
        bloomJoyOnce();
        audio.setCinematicAmbienceDuck(false, 0.5);
        camera.position.copy(fpStartPos);
        camera.rotation.copy(fpStartRot);
        busy = false;
        manager.set('town');
        director.showToast('The soup is warm and ready. Serve a bowl for Rashia.', 3400);
        player.lock();
      }
    }
  }

  function playCookingOutcomeSfx(sfx: CookingActionOutcome['sfx']) {
    switch (sfx) {
      case 'doorCreak': audio.playDoorCreak(); break;
      case 'woodPlace': audio.playWoodPlace(); break;
      case 'matchStrike': audio.playMatchStrike(); break;
      case 'iceCrack': audio.playIceCrack(); break;
      case 'waterPour': audio.playWaterPour(); break;
      case 'knifeChop': audio.playKnifeChop(); break;
      case 'pestleCrush': audio.playPestleCrush(); break;
      case 'potSplash': audio.playPotSplash(); break;
      case 'bowlClink': audio.playHandoffChime(); break;
      case 'receivedChime': audio.playGatherComplete(); break;
    }
  }

  function handleCookingOutcome(outcome: CookingActionOutcome, station: KitchenStationId) {
    if (outcome.changed) {
      kitchenIdleTimer = 0;
      kitchenHintBoosted = false;
    }
    if (outcome.sfx) {
      playCookingOutcomeSfx(outcome.sfx);
      // Loud cooking sounds make bedside Murph briefly perk his ears & turn toward the kitchen!
      if (
        phaseTwoState.murphAtBedside &&
        (outcome.sfx === 'knifeChop' ||
          outcome.sfx === 'potSplash' ||
          outcome.sfx === 'iceCrack' ||
          outcome.sfx === 'matchStrike' ||
          outcome.sfx === 'woodPlace')
      ) {
        world.murph.notifyKitchenSound(world.rashiaHouse.kitchenAnchors.pot);
      }
    }
    if (outcome.sfx === 'potSplash') {
      world.rashiaHouse.triggerPotSplash();
    }
    if (outcome.triggerKnifeAnim) {
      knifeAnimTime = 0.24;
      knifeViewmodel.visible = true;
      world.rashiaHouse.setKnifeInHand(true);
      const chopKind = cookingManager.getNextUnchopped() ?? 'mushrooms';
      world.rashiaHouse.triggerChopSlices(chopKind);
    }
    if (outcome.triggerSparkPuff) {
      world.rashiaHouse.triggerKitchenBurst('spark', world.rashiaHouse.kitchenAnchors.stove);
    }
    if (outcome.triggerHerbPuff) {
      world.rashiaHouse.triggerPestleCrushAnim();
      world.rashiaHouse.triggerKitchenBurst('herb', world.rashiaHouse.kitchenAnchors.mortar);
    }
    if (outcome.stepCompleted === 1 && phaseTwoState.murphAtBedside) {
      world.murph.notifyKitchenSound(world.rashiaHouse.kitchenAnchors.stove);
    }
    if (outcome.stepCompleted === 5 && phaseTwoState.murphAtBedside) {
      world.murph.triggerBedsideTailThump();
    }
    if (outcome.changed) {
      syncKitchenState();
    }
    const triggersCutscene = Boolean(outcome.triggerSimmerCutscene || outcome.triggerMemoryCutscene);
    if (outcome.pickedUpSoup) {
      setSpoonEquipped(false);
      grantRashiaSoupItem();
      ui.showAmbientLine('Grinch', cookSoupJson.serving.toast, 3400, true);
      saveManager.save('rashia soup ready', captureSaveSnapshot());
      refreshMenuSaveButtons();
    } else if (!triggersCutscene && outcome.rashiaBark) {
      // Single dialogue priority: Rashia's spoken line takes precedence over inner thoughts
      const barkText = cookSoupJson.rashiaBarks[outcome.rashiaBark];
      if (barkText) showRashiaBark(barkText);
    } else if (!triggersCutscene && outcome.thought) {
      ui.showAmbientLine('Grinch', outcome.thought, 3200, true);
    } else if (!triggersCutscene && outcome.hint) {
      ui.showAmbientLine('Grinch', outcome.hint, 2600, true);
    }
    if (outcome.triggerSimmerCutscene) {
      void runSimmerCutscene();
    } else if (outcome.triggerMemoryCutscene) {
      void runMemoryJoyCutscene();
    }
    void station;
  }

  type ChapterTransitionStage =
    | 'IDLE'
    | 'STAR_THEFT_COMPLETE'
    | 'FREEZING'
    | 'CHAPTER_ONE_TITLE'
    | 'TIME_TRANSITION'
    | 'PHASE_TWO_REVEAL'
    | 'CHAPTER_TWO_TITLE'
    | 'GAMEPLAY_RESUME';

  const chapterTransition = {
    active: false,
    stage: 'IDLE' as ChapterTransitionStage,
    freezeAmount: 0,
    thawAmount: 0,
    worldTimeScale: 1,
    skipRequested: false,
    skipHoldSec: 0
  };

  interface FrostFrond {
    edge: 0 | 1 | 2 | 3; // 0=top, 1=right, 2=bottom, 3=left
    pos: number; // 0..1 along edge
    angleOffset: number;
    lengthFactor: number;
    branches: number;
    seed: number;
  }

  const FROST_FRONDS: FrostFrond[] = (() => {
    const list: FrostFrond[] = [];
    let s = 1337;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let edge = 0 as 0 | 1 | 2 | 3; edge < 4; edge = (edge + 1) as 0 | 1 | 2 | 3) {
      const count = edge % 2 === 0 ? 18 : 13;
      for (let i = 0; i < count; i++) {
        list.push({
          edge,
          pos: (i + 0.15 + rand() * 0.7) / count,
          angleOffset: (rand() - 0.5) * 0.55,
          lengthFactor: 0.24 + rand() * 0.34,
          branches: 3 + Math.floor(rand() * 3),
          seed: rand() * 100
        });
      }
    }
    return list;
  })();

  function renderChapterFrost(freeze: number, thaw: number) {
    const w = Math.max(1, Math.floor(window.innerWidth));
    const h = Math.max(1, Math.floor(window.innerHeight));
    if (chapterFrostCanvas.width !== w || chapterFrostCanvas.height !== h) {
      chapterFrostCanvas.width = w;
      chapterFrostCanvas.height = h;
    }
    const ctx = chapterFrostCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (freeze <= 0.002 || thaw >= 0.999) {
      chapterFrostVignette.style.opacity = '0';
      return;
    }

    const easedFreeze = Math.min(1, Math.max(0, freeze));
    const easedThaw = Math.min(1, Math.max(0, thaw));
    const vigAlpha = easedFreeze * (1 - easedThaw * 0.92);
    chapterFrostVignette.style.opacity = String(Math.max(0, Math.min(1, vigAlpha)));

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);

    // 1. Soft creeping glacial frost glaze from screen edges inward
    const glaze = ctx.createRadialGradient(
      cx,
      cy,
      maxR * Math.max(0.02, 0.78 - easedFreeze * 0.74),
      cx,
      cy,
      maxR * 1.06
    );
    glaze.addColorStop(0, `rgba(176, 206, 236, ${(0.08 + easedFreeze * 0.42).toFixed(3)})`);
    glaze.addColorStop(0.55, `rgba(196, 224, 248, ${(0.18 + easedFreeze * 0.46).toFixed(3)})`);
    glaze.addColorStop(1, `rgba(222, 240, 255, ${(0.34 + easedFreeze * 0.48).toFixed(3)})`);
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, w, h);

    // 2. Crystalline frost ferns creeping inward from all four edges
    ctx.save();
    ctx.lineCap = 'round';
    const minDim = Math.min(w, h);
    for (const f of FROST_FRONDS) {
      let sx = 0;
      let sy = 0;
      let baseAngle = 0;
      if (f.edge === 0) {
        sx = f.pos * w;
        sy = 0;
        baseAngle = Math.PI * 0.5;
      } else if (f.edge === 1) {
        sx = w;
        sy = f.pos * h;
        baseAngle = Math.PI;
      } else if (f.edge === 2) {
        sx = f.pos * w;
        sy = h;
        baseAngle = -Math.PI * 0.5;
      } else {
        sx = 0;
        sy = f.pos * h;
        baseAngle = 0;
      }
      const len = minDim * f.lengthFactor * easedFreeze;
      if (len < 4) continue;
      const ang = baseAngle + f.angleOffset;
      const ex = sx + Math.cos(ang) * len;
      const ey = sy + Math.sin(ang) * len;

      ctx.strokeStyle = `rgba(232, 245, 255, ${(0.22 + easedFreeze * 0.34).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = `rgba(210, 236, 255, ${(0.14 + easedFreeze * 0.26).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      for (let b = 1; b <= f.branches; b++) {
        const t = b / (f.branches + 1);
        const bx = sx + (ex - sx) * t;
        const by = sy + (ey - sy) * t;
        const blen = len * (0.34 - t * 0.16);
        for (const side of [-1, 1]) {
          const bang = ang + side * (0.58 + (f.seed % 0.22));
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(bang) * blen, by + Math.sin(bang) * blen);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // 3. Delicate radial fracture lines as the ice begins to crack (thaw 0..0.55)
    if (easedThaw > 0.01 && easedThaw < 0.72) {
      const crackAlpha = Math.sin(Math.min(1, easedThaw / 0.72) * Math.PI) * 0.72;
      ctx.save();
      ctx.strokeStyle = `rgba(244, 250, 255, ${crackAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.35;
      const crackReach = maxR * Math.min(1, easedThaw * 2.1);
      const rays = 9;
      for (let i = 0; i < rays; i++) {
        const baseA = (i / rays) * Math.PI * 2 + 0.22;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let px = cx;
        let py = cy;
        for (let seg = 1; seg <= 4; seg++) {
          const r = (crackReach * seg) / 4;
          const jitter = Math.sin(i * 7.3 + seg * 3.1) * 0.14;
          px = cx + Math.cos(baseA + jitter) * r;
          py = cy + Math.sin(baseA + jitter) * r;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Radial center-outward thaw melt mask revealing Phase 2 Cold Morning underneath
    if (easedThaw > 0.04) {
      const meltT = Math.min(1, (easedThaw - 0.04) / 0.96);
      const meltRadius = maxR * 1.18 * (meltT * meltT * (3 - 2 * meltT));
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const cut = ctx.createRadialGradient(cx, cy, Math.max(1, meltRadius * 0.55), cx, cy, Math.max(2, meltRadius));
      cut.addColorStop(0, 'rgba(0,0,0,1)');
      cut.addColorStop(0.75, 'rgba(0,0,0,0.92)');
      cut.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cut;
      ctx.beginPath();
      ctx.arc(cx, cy, meltRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function resetChapterTransitionOverlay() {
    chapterTransition.active = false;
    chapterTransition.stage = 'IDLE';
    chapterTransition.freezeAmount = 0;
    chapterTransition.thawAmount = 0;
    chapterTransition.worldTimeScale = 1;
    chapterTransition.skipRequested = false;
    chapterTransition.skipHoldSec = 0;
    chapterOverlayEl.classList.remove('active');
    chapterTitleStage.classList.remove('visible');
    chapterFrostVignette.style.opacity = '0';
    chapterRomanEl.textContent = '';
    chapterTitleEl.textContent = '';
    chapterSubtitleEl.textContent = '';
    const ctx = chapterFrostCanvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, chapterFrostCanvas.width, chapterFrostCanvas.height);
    audio.stopFrostAmbience(0.08);
    if (!director.isPlaying()) {
      skipHintEl.classList.remove('visible');
      skipFillEl.style.width = '0%';
    }
    appEl.classList.remove('cutscene-hud-hidden');
  }

  function updateChapterTransitionSkip(dt: number) {
    if (!chapterTransition.active || chapterTransition.skipRequested) return;
    if (eKeyHeld) {
      chapterTransition.skipHoldSec = Math.min(1.1, chapterTransition.skipHoldSec + dt);
      skipFillEl.style.width = `${Math.round((chapterTransition.skipHoldSec / 1.1) * 100)}%`;
      if (chapterTransition.skipHoldSec >= 1.1) {
        chapterTransition.skipRequested = true;
        skipHintEl.classList.remove('visible');
        skipFillEl.style.width = '0%';
      }
    } else if (chapterTransition.skipHoldSec > 0) {
      chapterTransition.skipHoldSec = Math.max(0, chapterTransition.skipHoldSec - dt * 2.4);
      skipFillEl.style.width = `${Math.round((chapterTransition.skipHoldSec / 1.1) * 100)}%`;
    }
  }

  /** Ensures the "stolen christmas" checkpoint exists once without duplicating saves. */
  function ensureStolenChristmasCheckpoint() {
    const cottagePorchPos = {
      x: TOWN_LAYOUT.cottage[0],
      y: EYE_HEIGHT,
      z: 25.4,
      yaw: Math.PI,
      inCottage: false
    };
    const existing = saveManager.getByName(STOLEN_CHRISTMAS_FILE);
    const milestone =
      existing && Math.abs(existing.player.x - TOWN_LAYOUT.cottage[0]) < 16
        ? existing
        : saveManager.saveStolenChristmasMilestone(existing?.phaseTwo.discoveredWishes ?? [], cottagePorchPos, false);
    refreshMenuSaveButtons();
    return { milestone, cottagePorchPos };
  }

  /** Smoothly animates a cinematic phase over durationMs; aborts immediately on runToken change or Hold-E skip. */
  function runTransitionBeat(
    token: number,
    durationMs: number,
    onFrame: (t: number) => void
  ): Promise<boolean> {
    return new Promise(resolve => {
      const start = performance.now();
      const step = (now: number) => {
        if (token !== runToken || chapterTransition.skipRequested) {
          resolve(false);
          return;
        }
        const t = Math.min(1, (now - start) / Math.max(1, durationMs));
        onFrame(t);
        if (t >= 1) {
          resolve(true);
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }

  async function enterPhaseTwo(token: number, _skipNarration = false) {
    resetChapterTransitionOverlay();
    ui.showMenu(false);
    busy = true;
    player.unlock();
    audio.stopBgm(0.4);

    const { milestone } = ensureStolenChristmasCheckpoint();
    if (token !== runToken) return;
    await applySaveRecord({
      ...milestone,
      phase: 2,
      phaseTwo: {
        active: true,
        metMurph: Boolean(milestone.phaseTwo.metMurph),
        talkedTownsfolk: [...(milestone.phaseTwo.talkedTownsfolk ?? [])],
        wonderedAboutMurph: Boolean(milestone.phaseTwo.wonderedAboutMurph),
        enteredRashiaHouse: Boolean(milestone.phaseTwo.enteredRashiaHouse),
        rashiaIntroPlayed: Boolean(milestone.phaseTwo.rashiaIntroPlayed),
        exposureAttempts: Number(milestone.phaseTwo.exposureAttempts ?? 0),
        discoveredWishes: [...milestone.phaseTwo.discoveredWishes],
        collectedSpots: [...(milestone.phaseTwo.collectedSpots ?? [])],
        forestCompletionPlayed: Boolean(milestone.phaseTwo.forestCompletionPlayed),
        icicleReflectionSeen: Boolean(milestone.phaseTwo.icicleReflectionSeen),
        murphAtBedside: Boolean(milestone.phaseTwo.murphAtBedside)
      }
    });
  }

  const saveDirUI = new SaveDirectoryUI(saveManager, {
    canSaveCurrent: () => manager.mode === 'town' && !director.isPlaying() && !chapterTransition.active,
    onSaveNamed: name => {
      const rec = saveManager.save(name, captureSaveSnapshot());
      refreshMenuSaveButtons();
      return rec;
    },
    onLoad: rec => {
      void applySaveRecord(rec);
    },
    onClose: () => {
      refreshMenuSaveButtons();
      if (manager.mode === 'town' && !busy && !chapterTransition.active) {
        player.lock();
      }
    },
    onNotify: msg => {
      director.showToast(msg, 3000);
    }
  });

  refreshMenuSaveButtons();

  /**
   * Seamless 7-state cinematic transition from Phase 1 (Star Theft) into Phase 2 (The Cold Morning):
   * STAR_THEFT_COMPLETE -> FREEZING -> CHAPTER_ONE_TITLE -> TIME_TRANSITION ->
   * PHASE_TWO_REVEAL -> CHAPTER_TWO_TITLE -> GAMEPLAY_RESUME.
   */
  async function triggerEndSequence(token: number) {
    if (chapterTransition.active || token !== runToken) return;
    chapterTransition.active = true;
    chapterTransition.stage = 'STAR_THEFT_COMPLETE';
    chapterTransition.freezeAmount = 0;
    chapterTransition.thawAmount = 0;
    chapterTransition.worldTimeScale = 1;
    chapterTransition.skipRequested = false;
    chapterTransition.skipHoldSec = 0;

    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.clearDialogue();
    ui.promptText('');
    ui.hideControlsHint();
    ui.setTreeHint();
    kitchenVignette.classList.remove('active');
    appEl.classList.add('cutscene-hud-hidden');

    // 0. Preserve Save System: automatically record "stolen christmas" milestone ONCE before transition starts
    flags.phaseOneComplete = true;
    flags.starTaken = true;
    flags.sindhuFaded = true;
    const { cottagePorchPos } = ensureStolenChristmasCheckpoint();

    // Helper to initialize Phase 2 world state cleanly underneath the frost or on skip
    const initializePhaseTwoWorld = () => {
      phaseTwoState.active = true;
      flags.phaseOneComplete = true;
      flags.starTaken = true;
      flags.sindhuFaded = true;
      world.tree.reset(true);
      world.sindhu.visible = false;
      world.kitchenModule.showCounterMugs();
      fleeStarted = true;
      inCottage = false;
      inRashiaHouse = false;
      setWarmthImmediate(0);
      applyMurphBedsideState();
      world.murph.setActive(false);
    };

    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    const cx = TOWN_LAYOUT.cottage[0];

    // Reveal Hold-E skip pill (above frost overlay)
    skipFillEl.style.width = '0%';
    skipHintEl.classList.add('visible');
    chapterOverlayEl.classList.add('active');
    renderChapterFrost(0, 0);

    try {
      // ------------------------------------------------------------------
      // STAGE 1: STAR_THEFT_COMPLETE — pull back over the drained village
      // ------------------------------------------------------------------
      audio.stopBgm(1.8);
      targetWarmth = 0;

      // Brief soft transition from fleeing cottage interior to cold exterior Paschia overlook
      ui.fade.style.background = '#070b14';
      await fade(ui.fade, true, 420);
      if (token !== runToken) return;

      inCottage = false;
      inRashiaHouse = false;
      world.tree.reset(true);
      world.sindhu.visible = false;
      setWarmthImmediate(0);

      const s1StartPos = new THREE.Vector3(cx + 0.6, 2.35, 24.4);
      const s1EndPos = new THREE.Vector3(cx - 3.4, 5.9, 17.8);
      const s1StartLook = new THREE.Vector3(cx + 1.2, 2.2, 36.0);
      const s1EndLook = new THREE.Vector3(cx + 2.8, 2.7, 45.0);
      const curPos = new THREE.Vector3();
      const curLook = new THREE.Vector3();

      camera.position.copy(s1StartPos);
      camera.lookAt(s1StartLook);
      void fade(ui.fade, false, 650);

      let cont = await runTransitionBeat(token, 3000, t => {
        const e = easeInOut(t);
        curPos.lerpVectors(s1StartPos, s1EndPos, e);
        curLook.lerpVectors(s1StartLook, s1EndLook, e);
        camera.position.copy(curPos);
        camera.lookAt(curLook);
      });

      // ------------------------------------------------------------------
      // STAGE 2: FREEZING — snow slows, lights dim, crystalline frost creeps inward
      // ------------------------------------------------------------------
      if (cont) {
        chapterTransition.stage = 'FREEZING';
        audio.startFrostAmbience();
        const s2EndPos = new THREE.Vector3(cx - 5.0, 7.2, 15.6);
        const s2EndLook = new THREE.Vector3(cx + 3.2, 2.9, 48.0);
        cont = await runTransitionBeat(token, 3500, t => {
          const e = easeInOut(t);
          curPos.lerpVectors(s1EndPos, s2EndPos, e);
          curLook.lerpVectors(s1EndLook, s2EndLook, e);
          camera.position.copy(curPos);
          camera.lookAt(curLook);
          chapterTransition.worldTimeScale = Math.max(0.04, 1 - e * 0.96);
          chapterTransition.freezeAmount = e;
          renderChapterFrost(chapterTransition.freezeAmount, 0);
        });
      }

      // ------------------------------------------------------------------
      // STAGE 3: CHAPTER_ONE_TITLE — minimal storybook title over frozen village
      // ------------------------------------------------------------------
      if (cont) {
        chapterTransition.stage = 'CHAPTER_ONE_TITLE';
        chapterTransition.worldTimeScale = 0.04;
        chapterTransition.freezeAmount = 1;
        renderChapterFrost(1, 0);

        chapterTitleStage.dataset.chapter = '1';
        chapterRomanEl.textContent = 'CHAPTER I';
        chapterTitleEl.textContent = 'THE NIGHT CHRISTMAS FELL SILENT';
        chapterSubtitleEl.textContent = '';
        audio.playChapterOneAccent();
        chapterTitleStage.classList.add('visible');

        cont = await runTransitionBeat(token, 3400, () => {});
        chapterTitleStage.classList.remove('visible');
        if (cont) {
          cont = await runTransitionBeat(token, 950, () => {});
        }
      }

      // ------------------------------------------------------------------
      // STAGE 4: TIME_TRANSITION & PHASE_TWO_REVEAL — thaw outward into Cold Morning
      // ------------------------------------------------------------------
      if (cont) {
        chapterTransition.stage = 'TIME_TRANSITION';
        initializePhaseTwoWorld();

        const p2RevealStartPos = new THREE.Vector3(cx - 2.4, 3.6, 19.6);
        const p2RevealEndPos = new THREE.Vector3(cx - 0.8, 2.45, 22.8);
        const p2RevealLook = new THREE.Vector3(cx, 1.75, 29.8);
        camera.position.copy(p2RevealStartPos);
        camera.lookAt(p2RevealLook);

        chapterTransition.stage = 'PHASE_TWO_REVEAL';
        audio.playIceCrackThawCue();
        audio.stopFrostAmbience(1.6);
        audio.setMusicMood('cold-morning', 1.4);
        audio.startBgm();

        cont = await runTransitionBeat(token, 2900, t => {
          const e = easeInOut(t);
          chapterTransition.thawAmount = e;
          chapterTransition.worldTimeScale = 0.04 + e * 0.96;
          renderChapterFrost(1, chapterTransition.thawAmount);
          curPos.lerpVectors(p2RevealStartPos, p2RevealEndPos, e);
          camera.position.copy(curPos);
          camera.lookAt(p2RevealLook);
        });
      }

      // ------------------------------------------------------------------
      // STAGE 5: CHAPTER_TWO_TITLE — warm gold storybook title while gliding to porch
      // ------------------------------------------------------------------
      if (cont) {
        chapterTransition.stage = 'CHAPTER_TWO_TITLE';
        chapterTransition.worldTimeScale = 1;
        renderChapterFrost(0, 1);

        chapterTitleStage.dataset.chapter = '2';
        chapterRomanEl.textContent = 'CHAPTER II';
        chapterTitleEl.textContent = 'THE THINGS WE KEEP WARM';
        chapterSubtitleEl.textContent = 'SOMEWHERE, A LITTLE WARMTH STILL REMAINED.';
        audio.playChapterTwoHopeCue();
        chapterTitleStage.classList.add('visible');

        const glideStartPos = camera.position.clone();
        const glideEndPos = new THREE.Vector3(cottagePorchPos.x, cottagePorchPos.y, cottagePorchPos.z);
        const glideStartLook = new THREE.Vector3(cx, 1.75, 29.8);
        const glideEndLook = new THREE.Vector3(cottagePorchPos.x, EYE_HEIGHT - 0.04, cottagePorchPos.z + 6.0);

        cont = await runTransitionBeat(token, 3100, t => {
          const e = easeInOut(t);
          curPos.lerpVectors(glideStartPos, glideEndPos, e);
          curLook.lerpVectors(glideStartLook, glideEndLook, e);
          camera.position.copy(curPos);
          camera.lookAt(curLook);
        });
        chapterTitleStage.classList.remove('visible');
        if (cont) {
          cont = await runTransitionBeat(token, 900, () => {});
        }
      }

      // ------------------------------------------------------------------
      // STAGE 6: GAMEPLAY_RESUME (normal completion OR Hold-E skip)
      // ------------------------------------------------------------------
      if (token !== runToken) return;
      chapterTransition.stage = 'GAMEPLAY_RESUME';
      initializePhaseTwoWorld();
      resetChapterTransitionOverlay();
      setFadeInstant(0);

      // Ensure Cold Morning music is active cleanly if skipped early
      audio.setMusicMood('cold-morning', 0.8);
      audio.startBgm();

      // Snap player cleanly to Phase 2 starting spawn right outside Sindhu's Cottage
      camera.position.set(cottagePorchPos.x, cottagePorchPos.y, cottagePorchPos.z);
      camera.rotation.set(0, cottagePorchPos.yaw, 0);
      player.snapToFloor(getActiveFloorSampler(), undefined);

      manager.set('town');
      busy = false;

      if (phaseTwoState.active && !phaseTwoState.metMurph) {
        await runMurphIntroCutscene(token);
        return;
      }
      player.lock();
    } catch {
      if (token === runToken) {
        resetChapterTransitionOverlay();
        setFadeInstant(0);
        manager.set('town');
        busy = false;
      }
    }
  }

  // ==========================================================================
  // INTERACTABLES REGISTRATION (STRICTLY FLAG-GATED)
  // ==========================================================================
  interactions.items.push(
    {
      object: world.sindhu,
      label: () => (!flags.metSindhu ? 'talk to Elfie' : flags.hasIngredients ? 'give ingredients to Elfie' : 'talk to Elfie'),
      enabled: () => !busy && manager.mode === 'town' && !flags.ingredientsDelivered && inCottage,
      onInteract: () => {
        void talkSindhu();
      }
    },
    {
      object: world.shop,
      label: 'talk to the shopkeeper',
      reach: 4.5,
      enabled: () => !busy && manager.mode === 'town' && flags.metSindhu && !flags.sawMarketScene && !flags.hasIngredients,
      onInteract: () => {
        void runMarketCutscene();
      }
    },
    {
      object: world.arthur,
      label: 'watch at the stall',
      reach: 3.8,
      enabled: () => !busy && manager.mode === 'town' && flags.metSindhu && !flags.sawMarketScene && !flags.hasIngredients,
      onInteract: () => {
        void runMarketCutscene();
      }
    },
    {
      object: world.star,
      label: () => (flags.ingredientsDelivered ? 'take the star' : 'Not yet'),
      rawPrompt: () => !flags.ingredientsDelivered,
      reach: 3.9,
      enabled: () => !busy && manager.mode === 'town' && !flags.starTaken && inCottage,
      onInteract: takeStar
    },
    {
      object: world.townBoard,
      label: 'read the town board',
      enabled: () => !busy && manager.mode === 'town',
      onInteract: () => {
        busy = true;
        player.unlock();
        ui.say({ speaker: 'Paschia Town Board', text: 'Paschia: a small town with a big heart. Winter Market open north of Main Street!' }, () => {
          busy = false;
          player.lock();
        });
      }
    },
    {
      object: world.sign,
      label: 'read the town sign',
      enabled: () => !busy && manager.mode === 'town',
      onInteract: () => {
        busy = true;
        player.unlock();
        ui.say({ speaker: 'Welcome Sign', text: 'Welcome to Paschia — may your winter stay warm and bright.' }, () => {
          busy = false;
          player.lock();
        });
      }
    },
    {
      object: world.cottageDoor.pivot,
      label: 'open',
      enabled: () => !busy && manager.mode === 'town',
      onInteract: () => {
        void useDoor();
      }
    }
  );

  // Ambient Paschia NPCs + Cold-Paschia Shopkeeper & Pettable Fox Murph!
  const townsfolkLines = dialogue.townsfolk as Record<string, string>;
  const townsfolkColdLines = (dialogue as unknown as { townsfolkCold: Record<string, string[]> }).townsfolkCold;
  const nextColdLine = (key: string, fallback: string) => {
    const list = townsfolkColdLines[key];
    if (!list || list.length === 0) return fallback;
    const idx = coldDialogueCursor.get(key) ?? 0;
    coldDialogueCursor.set(key, (idx + 1) % list.length);
    return list[idx];
  };

  const recordTownsfolkTalk = (key: string, displayName: string) => {
    if (!phaseTwoState.active || phaseTwoState.wonderedAboutMurph) return;
    if (phaseTwoState.talkedTownsfolk.includes(key)) return;
    phaseTwoState.talkedTownsfolk.push(key);
    const count = phaseTwoState.talkedTownsfolk.length;
    director.showToast(`Spoke with ${displayName} (${count}/${TOTAL_TOWNSFOLK})`, 2600);
    if (count >= TOTAL_TOWNSFOLK) {
      const token = runToken;
      setTimeout(() => {
        if (token === runToken) void runWhySoSadCutscene(token);
      }, 320);
    }
  };

  world.ambientNpcs.forEach(npc => {
    interactions.items.push({
      object: npc.sprite,
      label: `talk to ${npc.name}`,
      enabled: () => !busy && manager.mode === 'town' && !inCottage && !inRashiaHouse,
      onInteract: () => {
        busy = true;
        player.unlock();
        const text = flags.starTaken
          ? nextColdLine(npc.dialogueKey, '...Everything went so cold all of a sudden.')
          : townsfolkLines[npc.dialogueKey] ?? 'Merry Christmas, stranger!';
        ui.say({ speaker: npc.name, text }, () => {
          busy = false;
          recordTownsfolkTalk(npc.dialogueKey, npc.name);
          if (!murphCutsceneActive) player.lock();
        });
      }
    });
  });

  // Phase 2 Soup Quest Vendor interaction (configurable via rashiaSoupJson.soupVendorNpcId, default: shopkeeper)
  const soupVendorObject =
    rashiaSoupJson.soupVendorNpcId === 'shopkeeper'
      ? world.shop
      : world.ambientNpcs.find(n => n.id === rashiaSoupJson.soupVendorNpcId)?.sprite ?? world.shop;

  interactions.items.push({
    object: soupVendorObject,
    label: 'tell the shopkeeper about Rashia',
    reach: 4.6,
    enabled: () =>
      !busy &&
      manager.mode === 'town' &&
      !inCottage &&
      !inRashiaHouse &&
      phaseTwoState.active &&
      flags.rashiaMet &&
      !flags.storyConveyed,
    onInteract: () => {
      void runSoupConversation();
    }
  });

  // Shopkeeper cold chatter (before rashiaMet) or Recipe Book reminder (after hasRecipeBook)
  interactions.items.push({
    object: world.shop,
    label: 'talk to the shopkeeper',
    reach: 4.5,
    enabled: () =>
      !busy &&
      manager.mode === 'town' &&
      !inCottage &&
      !inRashiaHouse &&
      flags.starTaken &&
      !(phaseTwoState.active && flags.rashiaMet && !flags.storyConveyed),
    onInteract: () => {
      busy = true;
      player.unlock();
      const text = flags.hasRecipeBook
        ? 'Take your time, dear. Press B anytime to read the recipe book for Rashia.'
        : nextColdLine('shopkeeper', 'The soup pot went cold as soon as the lights vanished...');
      ui.say({ speaker: 'Shopkeeper', text }, () => {
        busy = false;
        recordTownsfolkTalk('shopkeeper', 'Shopkeeper');
        if (!murphCutsceneActive) player.lock();
      });
    }
  });

  // Rashia's House front door (Phase 2: opens the "Enter?" popup anytime — accepts early entry!)
  if (world.rashiaDoor) {
    interactions.items.push({
      object: world.rashiaDoor.pivot,
      label: "open Rashia's House",
      reach: 3.4,
      enabled: () =>
        !busy &&
        manager.mode === 'town' &&
        !inCottage &&
        !inRashiaHouse &&
        phaseTwoState.active,
      onInteract: () => {
        openRashiaEnterPopup();
      }
    });
  }

  // Inside Rashia's House: Exit door back to Main Street & bedridden Rashia interaction
  interactions.items.push(
    {
      object: world.rashiaHouse.exitDoor.pivot,
      label: "leave Rashia's House",
      reach: 3.0,
      enabled: () => !busy && manager.mode === 'town' && inRashiaHouse,
      onInteract: () => {
        void exitRashiaHouseInterior();
      }
    },
    {
      object: world.rashiaHouse.rashia,
      debugId: 'rashia',
      label: () =>
        (cookingManager.state.carryingSoup || flags.soupServed) && !flags.soupDelivered
          ? cookSoupJson.deliveryBeat.prompt
          : 'talk to Rashia',
      rawPrompt: () => (cookingManager.state.carryingSoup || flags.soupServed) && !flags.soupDelivered,
      reach: 3.8,
      enabled: () => !busy && manager.mode === 'town' && inRashiaHouse,
      onInteract: () => {
        void talkToRashia();
      }
    }
  );

  // Inside Rashia's Kitchen Wing: Equippable Honey-Wood Spoon on the Utensil Rail left of the stove!
  interactions.items.push({
    object: world.rashiaHouse.spoonRailInteractable,
    debugId: 'spoonRail',
    label: () => (spoonEquipped ? 'hang the wooden spoon back' : 'take the wooden spoon'),
    reach: 2.8,
    enabled: () => !busy && manager.mode === 'town' && inRashiaHouse && !cookingManager.state.carryingSoup,
    onInteract: () => {
      const next = !spoonEquipped;
      setSpoonEquipped(next);
      audio.playWoodPlace();
      director.showToast(
        next ? 'Equipped: Wooden Spoon (head to the red soup pot to stir or taste)' : 'Hung the wooden spoon back on the rail',
        2600
      );
    }
  });

  // Inside Rashia's Kitchen Wing: Lidded Water Barrel (Hold E to refill the wooden bucket so it can never softlock!)
  interactions.items.push({
    object: world.rashiaHouse.waterBarrelInteractable,
    debugId: 'waterBarrel',
    label: () =>
      waterSystem.state.bucketLevel >= 6
        ? 'The water bucket is already full.'
        : cookSoupJson.prompts.refillBucket,
    rawPrompt: () => true,
    reach: 2.8,
    enabled: () => !busy && manager.mode === 'town' && inRashiaHouse,
    onInteract: () => {
      if (waterSystem.state.bucketLevel >= 6) {
        director.showToast('The water bucket is already full.', 2000);
      } else {
        director.showToast('Hold E on the water barrel to refill the bucket.', 2200);
      }
    }
  });

  // Inside Rashia's Kitchen Wing: All 8 functional cooking stations (strictly state-driven via CookingManager + WaterSystem)
  for (const stationId of kitchenStationIds) {
    const obj = world.rashiaHouse.stationObjects[stationId];
    stationByObject.set(obj, stationId);
    interactions.items.push({
      object: obj,
      debugId: stationId,
      label: () => getKitchenStationPrompt(stationId).text,
      rawPrompt: () => getKitchenStationPrompt(stationId).rawPrompt,
      reach: 2.9,
      enabled: () => !busy && manager.mode === 'town' && inRashiaHouse,
      onInteract: () => {
        if (stationId === 'waterBucket' && cookingManager.state.step === 2) {
          if (!waterSystem.state.bucketIceCracked) {
            waterSystem.crackIce();
            const outcome = cookingManager.performTap('waterBucket', flags);
            handleCookingOutcome(outcome, stationId);
            return;
          }
          if (waterSystem.state.bucketLevel <= 0) {
            director.showToast('Bucket empty. Hold E on the water barrel beside it to refill.', 2600);
            return;
          }
          if (waterSystem.state.ladleFull) {
            director.showToast('Ladle is full. Tap E on the red pot to pour it in.', 2200);
            return;
          }
          director.showToast('Hold E on the bucket to scoop a ladle of water.', 2200);
          return;
        }
        if (stationId === 'soupPot' && waterSystem.state.ladleFull && cookingManager.state.step >= 2 && cookingManager.state.step <= 5) {
          const pour = waterSystem.pourIntoPot();
          if (!pour.changed) {
            director.showToast(pour.message ?? cookSoupJson.prompts.thatsPlenty, 2400);
            return;
          }
          audio.playWaterPour();
          audio.playPotSplash();
          world.rashiaHouse.triggerPotSplash();
          if (phaseTwoState.murphAtBedside) {
            world.murph.notifyKitchenSound(world.rashiaHouse.kitchenAnchors.pot);
          }
          cookingManager.state.waterLevel = Math.min(1, waterSystem.state.potWater / 4);
          if (cookingManager.state.step === 2 && pour.reachedFillLine) {
            const outcome = cookingManager.completeHold('waterBucket');
            handleCookingOutcome(outcome, 'soupPot');
          } else {
            syncKitchenState();
            if (pour.message) {
              director.showToast(pour.message, 2400);
            } else {
              director.showToast(`Poured water into the pot (${waterSystem.state.potWater}/4 ladles).`, 2000);
            }
          }
          return;
        }
        const outcome = cookingManager.performTap(stationId, flags);
        handleCookingOutcome(outcome, stationId);
      }
    });
  }

  // Inside Rashia's Kitchen Wing: Read-only flavour props (frozen back door, pantry, bread box, clock, drawing, etc.)
  world.rashiaHouse.flavourObjects.forEach(item => {
    interactions.items.push({
      object: item.object,
      label: item.label,
      reach: 2.6,
      enabled: () => !busy && manager.mode === 'town' && inRashiaHouse,
      onInteract: () => {
        busy = true;
        player.unlock();
        const text = cookSoupJson.flavour[item.id];
        ui.say({ speaker: 'Grinch', text, thought: true }, () => {
          busy = false;
          player.lock();
        });
      }
    });
  });

  // Pettable guiding fox companion Murph (available anytime in Phase 2!)
  interactions.items.push({
    object: world.murph,
    label: 'pet Murph',
    reach: 3.3,
    enabled: () => !busy && manager.mode === 'town' && phaseTwoState.active && world.murph.visible,
    onInteract: () => {
      busy = true;
      player.unlock();
      if (inRashiaHouse && phaseTwoState.murphAtBedside) {
        audio.playFoxChuff();
        world.murph.triggerHeartBurst();
        ui.say({ speaker: 'Murph', text: cookSoupJson.bedsideInteractions.murphAtBedside }, () => {
          busy = false;
          player.lock();
        });
        return;
      }
      audio.playFoxNuzzle();
      world.murph.triggerHeartBurst();
      const leftToTalk = Math.max(0, TOTAL_TOWNSFOLK - phaseTwoState.talkedTownsfolk.length);
      const hintLine = cookingManager.state.carryingSoup
        ? '*Yip! Purr...* (Murph trots happily beside you, gazing at the steaming golden bowl of soup for Rashia.)'
        : inRashiaHouse
          ? '*Yip! Purr...* (Murph curls warmly against your boot, then glances softly up toward Rashia.)'
          : flags.hasRecipeBook && !allIngredientsGathered(flags)
            ? `*Yip! Purr...* (Murph wags his fluffy tail happily in Pinewhistle Wood. You have ${getGatheredIngredientCount(flags)} of 5 ingredients for Rashia's soup.)`
            : flags.hasRecipeBook && allIngredientsGathered(flags)
              ? "*Yip! Purr...* (Murph dances proudly around your boots. Time to head back to Rashia's kitchen and cook the soup!)"
              : phaseTwoState.wonderedAboutMurph
                ? "*Yip! Purr...* (Murph wags his fluffy tail happily and trots toward Rashia's blue-shuttered house on Main Street!)"
                : `*Yip! Purr...* (Murph nuzzles your hand warmly. ${leftToTalk} more ${leftToTalk === 1 ? 'person' : 'townsfolk'} left to speak with in Paschia.)`;
      ui.say({ speaker: 'Murph', text: hintLine }, () => {
        busy = false;
        player.lock();
      });
    }
  });

  // Pinewhistle Wood: All 31 pickable ingredient spots (any order, Hold E ~1s, or "Enough for today." after collected)
  world.forest.ingredientSpots.forEach(spot => {
    const meta = forestIngredientMeta.get(spot.ingredientId);
    interactions.items.push({
      object: spot.object,
      label: () =>
        flags[spot.flagKey]
          ? `inspect ${meta?.name ?? 'spot'}`
          : meta?.pickPrompt ?? 'Hold E to gather',
      rawPrompt: () => !flags[spot.flagKey],
      reach: 2.5,
      enabled: () =>
        !busy &&
        manager.mode === 'town' &&
        !inCottage &&
        !inRashiaHouse &&
        !spot.collected &&
        flags.hasRecipeBook,
      onInteract: () => {
        if (flags[spot.flagKey]) {
          busy = true;
          player.unlock();
          ui.say({ speaker: 'Grinch', text: meta?.alreadyHaveLine ?? 'Enough for today.', thought: true }, () => {
            busy = false;
            player.lock();
          });
        }
      }
    });
  });

  // Environmental discovery: Large frozen-lake icicle in Pinewhistle Wood (one-time underwater reflection cinematic)
  async function runIcicleReflectionDiscovery() {
    if (busy || phaseTwoState.icicleReflectionSeen || world.forest.isIceHoleCracked() || underwaterReflection.isActive()) {
      return;
    }
    const token = runToken;
    busy = true;
    manager.set('cutscene');
    player.unlock();
    ui.promptText('');
    ui.clearDialogue();
    barkSubtitleEl.classList.remove('visible');

    const savedCamPos = camera.position.clone();
    const savedCamRot = camera.rotation.clone();
    const holeWorldPos = new THREE.Vector3();
    world.forest.iceHoleInteractable.getWorldPosition(holeWorldPos);

    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    const animateCam = (durationMs: number, stepFn: (t: number) => void): Promise<boolean> =>
      new Promise(resolve => {
        const start = performance.now();
        const tick = (now: number) => {
          if (token !== runToken) {
            resolve(false);
            return;
          }
          const t = Math.min(1, (now - start) / Math.max(1, durationMs));
          stepFn(t);
          if (t >= 1) resolve(true);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

    try {
      // 1. Trigger tactile icicle fracture animation + ice-cracking SFX (remains permanently broken)
      phaseTwoState.icicleReflectionSeen = true;
      audio.playIcicleFracture();
      world.forest.playIcicleFracture();
      world.forest.triggerGatherPuff(holeWorldPos);

      // Gently frame the fracturing icicle & opening water below
      const icicleLook = new THREE.Vector3(holeWorldPos.x, holeWorldPos.y + 0.35, holeWorldPos.z);
      const waterLook = new THREE.Vector3(holeWorldPos.x, holeWorldPos.y + 0.02, holeWorldPos.z);
      const toHole = new THREE.Vector3().subVectors(holeWorldPos, savedCamPos).setY(0);
      const distToHole = Math.max(0.001, toHole.length());
      toHole.divideScalar(distToHole);
      const edgeViewPos = holeWorldPos.clone().addScaledVector(toHole, -Math.min(1.55, Math.max(1.1, distToHole)));
      edgeViewPos.y = Math.max(savedCamPos.y - 0.12, holeWorldPos.y + 1.25);

      const startLook = savedCamPos.clone().add(new THREE.Vector3(0, 0, -1).applyEuler(savedCamRot).multiplyScalar(2.4));
      const curLook = new THREE.Vector3();
      const curPos = new THREE.Vector3();

      // Watch icicle crack & shards fall (~1.45s)
      const crackOk = await animateCam(1450, t => {
        const e = easeInOut(t);
        curPos.lerpVectors(savedCamPos, edgeViewPos, e * 0.7);
        curLook.lerpVectors(startLook, t < 0.55 ? icicleLook : waterLook, e);
        camera.position.copy(curPos);
        camera.lookAt(curLook);
      });
      if (!crackOk || token !== runToken) return;

      // 2. Player notices the opening -> camera smoothly dips down toward the broken ice surface (~0.75s)
      const dipTargetPos = new THREE.Vector3(
        THREE.MathUtils.lerp(edgeViewPos.x, holeWorldPos.x, 0.55),
        holeWorldPos.y + 0.48,
        THREE.MathUtils.lerp(edgeViewPos.z, holeWorldPos.z, 0.55)
      );
      const preDipPos = camera.position.clone();
      const dipOk = await animateCam(750, t => {
        const e = easeInOut(t);
        curPos.lerpVectors(preDipPos, dipTargetPos, e);
        camera.position.copy(curPos);
        camera.lookAt(waterLook);
      });
      if (!dipOk || token !== runToken) return;

      // 3. Underwater reflection cinematic (preserves Pinewhistle Wood BGM, NO Glowing Window Warmth!)
      await underwaterReflection.play({
        mode: 'discovery',
        camera,
        audio,
        fadeEl: ui.fade,
        isCancelled: () => token !== runToken
      });
    } finally {
      if (token === runToken) {
        world.forest.setIceHoleCrackedImmediate(true);
        camera.position.copy(savedCamPos);
        camera.rotation.copy(savedCamRot);
        audio.setUnderwaterAmbience(false);
        ui.fade.classList.remove('in');
        busy = false;
        manager.set('town');
        player.lock();
      }
    }
  }

  interactions.items.push({
    object: world.forest.iceHoleInteractable,
    label: 'crack the frozen lake icicle',
    reach: 3.2,
    enabled: () =>
      !busy &&
      manager.mode === 'town' &&
      !inCottage &&
      !inRashiaHouse &&
      !world.forest.isIceHoleCracked() &&
      !phaseTwoState.icicleReflectionSeen,
    onInteract: () => {
      void runIcicleReflectionDiscovery();
    }
  });

  // Pinewhistle Wood: Read-only flavour props + Lookout Hill optional rest & checkpoint save bench
  world.forest.flavourProps.forEach(prop => {
    interactions.items.push({
      object: prop.object,
      label: prop.label,
      reach: prop.reach ?? 3.0,
      enabled: () => !busy && manager.mode === 'town' && !inCottage && !inRashiaHouse,
      onInteract: () => {
        busy = true;
        player.unlock();
        const entry = forestQuestJson.flavour[prop.id];
        ui.say({ speaker: entry.speaker, text: entry.text }, () => {
          if (prop.id === 'lookoutBench') {
            const lb = forestQuestJson.flavour.lookoutBench;
            saveManager.save(lb.checkpointName, captureSaveSnapshot());
            refreshMenuSaveButtons();
            director.showToast(lb.savedToast, 3400);
          }
          busy = false;
          player.lock();
        });
      }
    });
  });

  // Readable named wishes on the Hero Tree (before starTaken -> "The ink is too faint to read."; after starTaken -> E opens full wish!)
  world.tree.namedWishes.forEach(tag =>
    interactions.items.push({
      object: tag.object,
      label: () => (flags.starTaken ? 'read the wish' : 'The ink is too faint to read.'),
      rawPrompt: () => !flags.starTaken,
      reach: 2.8,
      enabled: () => !busy && manager.mode === 'town' && inCottage,
      onInteract: () => {
        if (!flags.starTaken) return;
        busy = true;
        player.unlock();
        const newlyDiscovered = phaseTwoState.active && !phaseTwoState.discoveredWishes.includes(tag.name);
        if (newlyDiscovered) {
          phaseTwoState.discoveredWishes.push(tag.name);
        }
        ui.say({ speaker: tag.name, text: `"${tag.wish}"` }, () => {
          busy = false;
          if (newlyDiscovered) {
            director.showToast(
              `Wish discovered: ${tag.name} (${phaseTwoState.discoveredWishes.length}/6)`,
              3000
            );
          }
          player.lock();
        });
      }
    })
  );

  // Read-only Loft lore interactables (bed, telescope, letters, paper star, Paschia map — zero flags touched)
  world.cottageModule.loreInteractables.forEach(item =>
    interactions.items.push({
      object: item.object,
      label: item.label,
      reach: 2.8,
      enabled: () => !busy && manager.mode === 'town' && inCottage,
      onInteract: () => {
        busy = true;
        player.unlock();
        ui.say({ speaker: item.speaker, text: item.text }, () => {
          busy = false;
          player.lock();
        });
      }
    })
  );

  // ==========================================================================
  // DEV DEBUG SHORTCUTS (UNDER F3 ONLY)
  // ==========================================================================
  function jumpToStep(step: number) {
    resetRuntimeState();
    const token = runToken;
    const [cx, cz] = TOWN_LAYOUT.cottage;
    const doorZ = world.cottageDoor.pivot.position.z;

    ui.showMenu(false);
    setFadeInstant(0);

    if (step === 1) {
      void runNarration(token);
      return;
    }

    flags.seenNarration = true;

    if (step === 2) {
      void enterTownEntrance(token);
      return;
    }

    if (step === 3) {
      inCottage = true;
      camera.position.set(cx, EYE_HEIGHT + 0.08, doorZ + 2.6);
      player.snapToFloor(world.cottageModule.anchors.sampleFloorHeight, 0.08);
      camera.lookAt(world.cottageModule.anchors.heroTree.x, 1.85, world.cottageModule.anchors.heroTree.z);
      manager.set('town');
      audio.startBgm();
      return;
    }

    flags.metSindhu = true;

    if (step === 4) {
      inCottage = false;
      camera.position.set(6.2, EYE_HEIGHT, 54.6);
      player.snapToFloor(undefined, 0);
      camera.lookAt(7.1, 1.32, 57.8);
      manager.set('town');
      audio.startBgm();
      return;
    }

    flags.sawMarketScene = true;
    flags.hasIngredients = true;
    finalizeArthurAtHome();

    if (step === 5) {
      inCottage = true;
      camera.position.set(cx, EYE_HEIGHT + 0.08, doorZ + 2.6);
      player.snapToFloor(world.cottageModule.anchors.sampleFloorHeight, 0.08);
      camera.lookAt(world.sindhuHome.x, 1.25, world.sindhuHome.z);
      manager.set('town');
      audio.startBgm();
      return;
    }

    flags.ingredientsDelivered = true;

    if (step === 6) {
      inCottage = true;
      world.startSindhuWalkToKitchen(true);
      const ht = world.cottageModule.anchors.heroTree;
      camera.position.set(ht.x, EYE_HEIGHT + 0.08, ht.z - 2.3);
      player.snapToFloor(world.cottageModule.anchors.sampleFloorHeight, 0.08);
      camera.lookAt(ht.x, 3.25, ht.z);
      manager.set('town');
      audio.startBgm();
      return;
    }

    flags.starTaken = true;
    world.tree.reset(true);
    setWarmthImmediate(0);
    audio.stopBgm(0.1);

    if (step === 7) {
      inCottage = true;
      world.sindhu.visible = false;
      camera.position.set(cx + 1.5, EYE_HEIGHT + 0.08, cz - 0.8);
      player.snapToFloor(world.cottageModule.anchors.sampleFloorHeight, 0.08);
      camera.lookAt(world.kitchenModule.anchors.fireplacePosition.x, 1.1, world.kitchenModule.anchors.fireplacePosition.z);
      manager.set('town');
      return;
    }

    world.showSindhuCollapsed();
    world.sindhu.visible = false;
    world.kitchenModule.showCounterMugs();
    hiddenNote.created = true;
    flags.sindhuFaded = true;
    inCottage = true;
    camera.position.set(cx + 3.4, EYE_HEIGHT + 0.08, cz - 0.8);
    player.snapToFloor(world.cottageModule.anchors.sampleFloorHeight, 0.08);
    camera.lookAt(cx, EYE_HEIGHT, doorZ);

    if (step === 8) {
      manager.set('town');
      void triggerFlee();
      return;
    }

    if (step === 9) {
      void triggerEndSequence(token);
    }
  }

  async function jumpIntoRashiaKitchen(targetStep = 0, withMurphAtBedside = false, showPreloader = false) {
    const ka = world.rashiaHouse.kitchenAnchors;
    // Step 0 spawns right in front of the bedroom archway so stepping forward triggers the Intro + Murph Bedside beat!
    // Step >= 1 spawns cleanly in the open central kitchen lane facing the bright red soup pot & stove!
    const spawnPos =
      targetStep === 0
        ? { x: ka.archwayCenter.x, y: EYE_HEIGHT + 0.08, z: ka.archwayCenter.z - 0.55 }
        : { x: ka.walkingLaneCenter.x, y: EYE_HEIGHT + 0.08, z: ka.walkingLaneCenter.z };

    const rec = saveManager.saveStolenChristmasMilestone(
      [],
      {
        x: spawnPos.x,
        y: spawnPos.y,
        z: spawnPos.z,
        yaw: 0,
        inCottage: false,
        inRashiaHouse: true
      },
      true
    );
    rec.phaseTwo.wonderedAboutMurph = true;
    rec.phaseTwo.enteredRashiaHouse = true;
    rec.phaseTwo.rashiaIntroPlayed = true;
    rec.phaseTwo.forestCompletionPlayed = true;
    rec.phaseTwo.murphAtBedside = withMurphAtBedside;
    rec.flags.rashiaMet = true;
    rec.flags.storyConveyed = true;
    rec.flags.soupOffered = true;
    rec.flags.hasRecipeBook = true;
    rec.flags.hasThyme = true;
    rec.flags.hasCarrots = true;
    rec.flags.hasLeeks = true;
    rec.flags.hasPotatoes = true;
    rec.flags.hasMushrooms = true;
    rec.warmth = Math.min(1, rashiaSoupJson.colourWaveTargetWarmth + 0.15);

    const tempMgr = new CookingManager();
    tempMgr.setDebugStep(targetStep);
    rec.cooking = tempMgr.cloneState();
    const tempWater = new WaterSystem();
    tempWater.syncForDebugStep(targetStep, tempMgr.state.stoveLit, tempMgr.state.soupHasJoy);
    rec.water = tempWater.cloneState();

    await applySaveRecord(rec, undefined, !showPreloader);
    camera.lookAt(ka.pot.x, 1.15, ka.pot.z);
    if (targetStep === 0) {
      director.showToast("Dev: Ready at archway! Step into Rashia's Kitchen to trigger Intro + Murph beat.", 3800);
    } else {
      director.showToast(`Dev: Jumped to Rashia's Kitchen (Step ${targetStep}/10)`, 2800);
    }
  }

  // ==========================================================================
  // INPUT HANDLERS
  // ==========================================================================
  addEventListener('keydown', event => {
    if (kitchenPreloader.isActive()) return;
    if (warningModalEl.classList.contains('visible')) {
      if (event.code === 'KeyE' || event.code === 'Enter') {
        event.preventDefault();
        warningResolve?.();
      }
      return;
    }

    if (dialogueChoices.isOpen() || exposureOverlayEl.classList.contains('visible')) return;

    if (exposureActive) {
      if ((event.code === 'KeyE' || event.code === 'Enter' || event.code === 'Space') && !event.repeat && ui.closeDialogue) {
        event.preventDefault();
        ui.closeDialogue();
      }
      return;
    }

    if (event.code === 'KeyB' && flags.hasRecipeBook && !ui.closeDialogue && !director.isPlaying() && (manager.mode === 'town' || recipeBookUI.isOpen())) {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) return;
      if (!saveDirUI.isOpen() && !enterModalEl.classList.contains('open')) {
        event.preventDefault();
        cancelGatherHold();
        pauseKitchenHold();
        const wasOpen = recipeBookUI.isOpen();
        recipeBookUI.toggle(cookingManager.state.step, cookingManager.state.introPlayed);
        audio.playRecipeBookCue(!wasOpen);
        return;
      }
    }

    if (recipeBookUI.isOpen()) return;

    if (event.code === 'Escape' && enterModalEl.classList.contains('open')) {
      event.preventDefault();
      enterModalEl.classList.remove('open');
      rashiaPorchPromptCooldown = 4.5;
      if (manager.mode === 'town' && !busy) player.lock();
      return;
    }

    if (event.code === 'Enter' && enterModalEl.classList.contains('open')) {
      event.preventDefault();
      void enterRashiaHouseInterior();
      return;
    }

    if (enterModalEl.classList.contains('open')) return;

    if (event.code === 'Escape' && saveDirUI.isOpen()) {
      event.preventDefault();
      saveDirUI.close();
      return;
    }

    if (event.code === 'KeyP' && !ui.closeDialogue && !director.isPlaying() && (manager.mode === 'town' || saveDirUI.isOpen())) {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      if (saveDirUI.isOpen()) {
        saveDirUI.close();
      } else {
        player.unlock();
        saveDirUI.open(phaseTwoState.active ? 'phase 2 progress' : STOLEN_CHRISTMAS_FILE);
      }
      return;
    }

    if (saveDirUI.isOpen()) return;

    // Look-Around Assist (Tab or configured key in cookSoup.json): outlines all kitchen stations with labels for ~2.2s!
    if (
      event.code === cookSoupJson.lookAround.keyCode &&
      manager.mode === 'town' &&
      inRashiaHouse &&
      !busy &&
      !ui.closeDialogue
    ) {
      event.preventDefault();
      lookAroundTimer = cookSoupJson.lookAround.durationSeconds;
      world.rashiaHouse.setLookAroundActive(true);
      setCookingHudCollapsed(false);
      cookingHudAutoCollapseTimer = 6.0;
      return;
    }

    if (event.code === 'KeyM' && manager.mode === 'town' && !ui.closeDialogue && !busy && !pausedInMenu) {
      radar.toggleMap();
      return;
    }

    if (event.code === 'Escape') {
      if (pausedInMenu && !titleScreen.isModalOpen()) {
        event.preventDefault();
        resumeFromPause();
        return;
      }
      if (
        manager.mode === 'town' &&
        ui.menu.hidden &&
        !busy &&
        !exposureActive &&
        !ui.closeDialogue &&
        !waitingForPetResolve &&
        !dialogueChoices.isOpen() &&
        !letterPopupUI.isOpen() &&
        !chapterEndingUI.isOpen() &&
        !warningModalEl.classList.contains('visible') &&
        !chapterTransition.active
      ) {
        event.preventDefault();
        openPauseMenu();
        return;
      }
    }

    if (event.code === 'KeyE') {
      if (event.repeat) return;
      eKeyHeld = true;
      if (waitingForPetResolve) {
        waitingForPetResolve();
      } else if (ui.closeDialogue) {
        ui.closeDialogue();
      } else if (manager.mode === 'town' && !busy && !ui.isDialogueActive() && !ui.recentlyClosed(180)) {
        const curItem = interactions.current;
        const spot = curItem ? spotByObject.get(curItem.object) : undefined;
        const station = curItem ? stationByObject.get(curItem.object) : undefined;
        const isBarrel = Boolean(curItem && curItem.object === world.rashiaHouse.waterBarrelInteractable);
        if (spot && !spot.collected && !flags[spot.flagKey] && flags.hasRecipeBook) {
          holdingGatherKey = true;
          activeGatherSpot = spot;
          gatherElapsed = 0;
          gatherPuffCooldown = 0;
          gatherRingEl.classList.add('active');
          world.forest.triggerGatherPuff(spot.position);
        } else if (isBarrel && waterSystem.state.bucketLevel < 6) {
          const resumed = pausedHoldElapsed.get(holdProgressKey('waterBarrel')) ?? 0;
          activeKitchenHold = {
            station: 'waterBarrel',
            duration: 1.0,
            elapsed: resumed,
            sfxCooldown: 0,
            graceElapsed: 0
          };
          gatherRingEl.classList.add('active');
          gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC * (1 - Math.min(1, resumed / 1.0)));
          audio.playWaterScoop();
        } else if (station) {
          const info = getKitchenStationPrompt(station);
          if (info.mode === 'hold' && info.available) {
            const dur = info.holdDurationSec ?? 1.2;
            const resumed = Math.min(dur * 0.96, pausedHoldElapsed.get(holdProgressKey(station)) ?? 0);
            activeKitchenHold = {
              station,
              duration: dur,
              elapsed: resumed,
              sfxCooldown: 0,
              graceElapsed: 0
            };
            gatherRingEl.classList.add('active');
            gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC * (1 - Math.min(1, resumed / dur)));
            if (station === 'soupPot' && cookingManager.state.step === 6) {
              // Stir NEVER depends on a visible home spoon prop: viewmodel spoon appears on demand!
              spoonViewmodel.visible = true;
              world.rashiaHouse.setSpoonInHand(true);
              world.rashiaHouse.setPotStirVisual(true);
              audio.playSpoonStir();
            } else if (station === 'matches' || station === 'firebox') {
              world.rashiaHouse.triggerKitchenBurst('spark', world.rashiaHouse.kitchenAnchors.stove);
            } else if (station === 'waterBucket') {
              audio.playWaterScoop();
            }
          } else {
            interactions.use();
          }
        } else {
          interactions.use();
        }
      }
    }
  });

  addEventListener('keyup', event => {
    if (event.code === 'KeyE') {
      eKeyHeld = false;
      if (holdingGatherKey) cancelGatherHold();
      if (activeKitchenHold) pauseKitchenHold();
    }
  });

  addEventListener('blur', () => {
    eKeyHeld = false;
    if (holdingGatherKey) cancelGatherHold();
    if (activeKitchenHold) pauseKitchenHold();
  });

  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) {
      eKeyHeld = false;
      if (holdingGatherKey) cancelGatherHold();
      if (activeKitchenHold) pauseKitchenHold();
      // Pressing Esc while pointer-locked exits pointer lock; open the Pause Menu automatically!
      if (
        manager.mode === 'town' &&
        ui.menu.hidden &&
        !pausedInMenu &&
        !busy &&
        !exposureActive &&
        !ui.closeDialogue &&
        !waitingForPetResolve &&
        !saveDirUI.isOpen() &&
        !recipeBookUI.isOpen() &&
        !dialogueChoices.isOpen() &&
        !letterPopupUI.isOpen() &&
        !chapterEndingUI.isOpen() &&
        !warningModalEl.classList.contains('visible') &&
        !chapterTransition.active &&
        !enterModalEl.classList.contains('open')
      ) {
        openPauseMenu();
      }
    }
  });

  addEventListener('click', () => {
    if (
      saveDirUI.isOpen() ||
      recipeBookUI.isOpen() ||
      dialogueChoices.isOpen() ||
      letterPopupUI.isOpen() ||
      chapterEndingUI.isOpen() ||
      warningModalEl.classList.contains('visible') ||
      exposureOverlayEl.classList.contains('visible') ||
      chapterTransition.active ||
      enterModalEl.classList.contains('open')
    ) return;
    if (waitingForPetResolve) {
      waitingForPetResolve();
    } else if (ui.closeDialogue) {
      ui.closeDialogue();
    } else if (!exposureActive && manager.mode === 'town' && !busy && !player.controls.isLocked && ui.menu.hidden) {
      player.lock();
    }
  });

  // Wire Settings -> Save Directory shortcut
  titleScreen.onOpenSaves = () => {
    saveDirUI.open('');
  };

  /** Derives the Story-Aware Title Screen phase & target village warmth safely from existing saves. */
  const syncTitleStoryState = () => {
    try {
      const latest = saveManager.getLatest();
      if (!latest) {
        titleScreen.setStoryPhase('initial');
        world.setWarmth(1.0);
        return;
      }
      const f = latest.flags;
      const p2 = latest.phaseTwo;
      if (f?.rashiaWishFallen) {
        titleScreen.setStoryPhase('completed');
        world.setWarmth(1.0);
      } else if (f?.soupDelivered || f?.soupServed || f?.soupHasJoy) {
        titleScreen.setStoryPhase('colour-restoration');
        world.setWarmth(0.75);
      } else if (f?.starTaken || f?.phaseOneComplete || p2?.active) {
        titleScreen.setStoryPhase('star-theft');
        world.setWarmth(0.36);
      } else {
        titleScreen.setStoryPhase('initial');
        world.setWarmth(1.0);
      }
    } catch {
      titleScreen.setStoryPhase('initial');
      world.setWarmth(1.0);
    }
  };
  let titleWorldSynced = false;
  const titleAnchorPos = new THREE.Vector3(0, 2, 18);

  function openPauseMenu() {
    if (pausedInMenu || manager.mode !== 'town') return;
    pausedInMenu = true;
    menuResumeBtn.hidden = false;
    menuExitBtn.hidden = false;
    ui.menu.classList.add('pause-mode');
    appEl.classList.add('menu-active');
    ui.showMenu(true);
    audio.setCinematicAmbienceDuck(true, 0.25);
    audio.setCookingLoops(false, 0);
    player.unlock();
    audio.playTitleButtonClick();
  }

  function resumeFromPause() {
    if (!pausedInMenu) return;
    pausedInMenu = false;
    menuResumeBtn.hidden = true;
    menuExitBtn.hidden = true;
    ui.menu.classList.remove('pause-mode');
    ui.showMenu(false);
    appEl.classList.remove('menu-active');
    audio.setCinematicAmbienceDuck(false, 0.3);
    if (inRashiaHouse) syncKitchenState();
    audio.playTitleButtonClick();
    player.lock();
  }

  function exitPauseToTitle() {
    pausedInMenu = false;
    menuResumeBtn.hidden = true;
    menuExitBtn.hidden = true;
    ui.menu.classList.remove('pause-mode');
    audio.stopAllSceneLoops(0.2);
    audio.stopBgm(0.5);
    refreshMenuSaveButtons();
    titleWorldSynced = false;
    manager.set('menu');
    appEl.classList.add('menu-active');
    ui.showMenu(true);
    titleScreen.setActive(true);
  }

  document.querySelectorAll<HTMLButtonElement>('#menu .menu-actions button').forEach(
    button =>
    (button.onclick = event => {
      event.stopPropagation();
      if (titleScreen.isTransitioning()) return;
      audio.playTitleButtonClick();
      const action = button.dataset.action;
      if (action === 'resume') {
        resumeFromPause();
      } else if (action === 'exit-to-title') {
        exitPauseToTitle();
      } else if (action === 'play') {
        pausedInMenu = false;
        menuResumeBtn.hidden = true;
        menuExitBtn.hidden = true;
        ui.menu.classList.remove('pause-mode');
        void titleScreen.playTransition().then(() => void startFreshRun());
      } else if (action === 'continue-p2') {
        const latest = saveManager.getLatest();
        if (latest) {
          pausedInMenu = false;
          menuResumeBtn.hidden = true;
          menuExitBtn.hidden = true;
          ui.menu.classList.remove('pause-mode');
          void titleScreen.playTransition().then(() => void applySaveRecord(latest));
        }
      } else if (action === 'settings') {
        titleScreen.openSettings();
      } else if (action === 'about') {
        titleScreen.openModal(
          'A Christmas Story',
          'A first-person 3D winter story about a Grinch finding a small spark of kindness in the snowy town of Paschia. Explore Elfie\'s cottage, gather winter ingredients with Murph in Pinewhistle Wood, and cook a warm bowl of soup for Rashia.\n\nCrafted with love as a playable Phase 1 and Phase 2 winter tale for A Christmas Story, built with Three.js, TypeScript, procedural audio, and handcrafted cozy scenes.'
        );
      } else if (action === 'rewatch-credits') {
        pausedInMenu = false;
        menuResumeBtn.hidden = true;
        menuExitBtn.hidden = true;
        ui.menu.classList.remove('pause-mode');
        void runOpeningCreditsSequence(true);
      }
    })
  );

  // ==========================================================================
  // OBJECTIVES, WAYPOINT & RENDER LOOP
  // ==========================================================================
  function getNextUnvisitedTownsfolkPos(): THREE.Vector3 | undefined {
    const candidates: Array<{ key: string; pos: THREE.Vector3 }> = [
      ...world.ambientNpcs.map(n => ({ key: n.dialogueKey, pos: n.sprite.position.clone() })),
      { key: 'shopkeeper', pos: world.shop.position.clone() }
    ];
    let nearest: THREE.Vector3 | undefined;
    let bestDist = Infinity;
    for (const c of candidates) {
      if (phaseTwoState.talkedTownsfolk.includes(c.key)) continue;
      const d = camera.position.distanceTo(c.pos);
      if (d < bestDist) {
        bestDist = d;
        nearest = c.pos;
      }
    }
    return nearest;
  }

  function objectiveTargets(): ObjectiveTargets {
    const star = world.tree.starAnchor.getWorldPosition(new THREE.Vector3());
    const gatheredMap: Record<ForestIngredientFlagKey, boolean> = {
      hasThyme: flags.hasThyme,
      hasCarrots: flags.hasCarrots,
      hasLeeks: flags.hasLeeks,
      hasPotatoes: flags.hasPotatoes,
      hasMushrooms: flags.hasMushrooms
    };
    const nearestSpot = world.forest.getNearestUncollectedSpot(camera.position, gatheredMap);
    return {
      cottageDoor: world.cottageDoor.pivot.position.clone(),
      sindhu: world.sindhu.position.clone(),
      market: world.shop.position.clone(),
      kitchen: world.kitchen.clone(),
      heroTree: star,
      nextTownsfolk: getNextUnvisitedTownsfolkPos(),
      rashiaDoor: new THREE.Vector3(...TOWN_LAYOUT.rashiaHouse.doorAnchor),
      rashiaNpc: world.rashiaHouse.rashiaPosition.clone(),
      rashiaExit: world.rashiaHouse.exitDoor.pivot.position.clone(),
      forestArch: new THREE.Vector3(FOREST_CONFIG.archPosition[0], 3.2, FOREST_CONFIG.archPosition[2]),
      nearestIngredient: nearestSpot?.position.clone(),
      rashiaKitchenStation: getActiveCookingStationPos()
    };
  }

  function objectivePosition(target: ObjectiveTarget | undefined, targets: ObjectiveTargets) {
    if (!target) return undefined;
    switch (target) {
      case 'cottage-door': return targets.cottageDoor.clone().setY(4.5);
      case 'sindhu': return targets.sindhu.clone().setY(2.1);
      case 'market': return targets.market.clone().setY(2.1);
      case 'kitchen': return targets.kitchen.clone().setY(1.9);
      case 'hero-tree': return targets.heroTree.clone();
      case 'next-townsfolk': return targets.nextTownsfolk?.clone().setY(2.25);
      case 'rashia-door': return targets.rashiaDoor?.clone().setY(2.2);
      case 'rashia-npc': return targets.rashiaNpc?.clone().setY(1.55);
      case 'rashia-exit': return targets.rashiaExit?.clone().setY(1.65);
      case 'forest-arch': return targets.forestArch?.clone();
      case 'nearest-ingredient': return targets.nearestIngredient?.clone().add(new THREE.Vector3(0, 1.1, 0));
      case 'rashia-kitchen-station': return targets.rashiaKitchenStation?.clone().setY(1.35);
    }
  }

  function updateWaypoint(position: THREE.Vector3 | undefined, hudAllowed: boolean, _now: number) {
    if (!position || !hudAllowed) {
      if (waypoint.classList.contains('visible')) {
        waypoint.classList.remove('visible', 'dimmed');
      }
      return;
    }
    waypointProjScratch.copy(position).project(camera);
    const padding = 28;
    let x = waypointProjScratch.x;
    let y = waypointProjScratch.y;
    const behind = waypointProjScratch.z > 1;
    if (behind) {
      x *= -1;
      y *= -1;
    }
    const left = THREE.MathUtils.clamp((x * 0.5 + 0.5) * cachedViewW, padding, cachedViewW - padding);
    const top = THREE.MathUtils.clamp((-y * 0.5 + 0.5) * cachedViewH, padding, cachedViewH - padding);
    waypoint.style.setProperty('--angle', `${((Math.atan2(-y, x) * 180) / Math.PI).toFixed(1)}deg`);
    waypoint.classList.toggle('edge', behind || Math.abs(waypointProjScratch.x) > 1 || Math.abs(waypointProjScratch.y) > 1);
    waypoint.style.left = `${left.toFixed(1)}px`;
    waypoint.style.top = `${top.toFixed(1)}px`;
    const distM = Math.round(camera.position.distanceTo(position));
    if (distM !== lastWaypointDistM) {
      lastWaypointDistM = distM;
      waypointDistance.textContent = `${distM} m`;
    }
    waypoint.classList.add('visible');

    waypointBlocked = behind;
    waypoint.classList.toggle('dimmed', waypointBlocked);
  }

  function loop(now: number) {
    const rawFrameMs = now - last;
    const dt = Math.min(0.05, rawFrameMs / 1000);
    last = now;

    if (rawFrameMs > 0 && rawFrameMs < 150) {
      emaFrameMs = emaFrameMs * 0.92 + rawFrameMs * 0.08;
      if (now - lastDrsAdjustMs > 1100) {
        lastDrsAdjustMs = now;
        const maxDpr = cutscenePerfActive ? 1.1 : Math.min(window.devicePixelRatio || 1, 1.35);
        if (emaFrameMs > 20.5) {
          if (dynamicDpr > 0.88) {
            applyAdaptiveDpr(Math.max(0.85, dynamicDpr - 0.12));
          } else if (!directRenderMode) {
            // Engage direct framebuffer render (bypasses 5 bloom passes for ~45% GPU speedup!)
            directRenderMode = true;
          }
        } else if (emaFrameMs < 13.0) {
          if (directRenderMode && emaFrameMs < 11.5) {
            directRenderMode = false;
          } else if (dynamicDpr < maxDpr) {
            applyAdaptiveDpr(Math.min(maxDpr, dynamicDpr + 0.08));
          }
        }
      }
    }

    if (storybookIntroActive || kitchenPreloader.isActive()) {
      requestAnimationFrame(loop);
      return;
    }

    if (underwaterReflection.isActive()) {
      underwaterReflection.render(renderer, camera, dt);
      requestAnimationFrame(loop);
      return;
    }

    // Paused in-game menu (Esc): freeze gameplay simulation & keep player's exact camera live behind menu
    if (pausedInMenu && !ui.menu.hidden) {
      appEl.classList.add('menu-active');
      composer.render();
      requestAnimationFrame(loop);
      return;
    }

    // Live 3D Cinematic Title Screen: render the real Paschia village, snowfall, smoke & lights!
    if (manager.mode === 'menu' && !ui.menu.hidden) {
      menuResumeBtn.hidden = true;
      menuExitBtn.hidden = true;
      ui.menu.classList.remove('pause-mode');
      appEl.classList.add('menu-active');
      titleScreen.setActive(true);
      objectiveTrail.setVisible(false);
      if (!titleWorldSynced) {
        titleWorldSynced = true;
        setFadeInstant(0);
        world.setActiveZone('outdoor');
        syncTitleStoryState();
      }
      const aspect = renderer.domElement.width / Math.max(1, renderer.domElement.height);
      titleScreen.updateCamera(camera, dt, aspect);
      world.update(dt, titleAnchorPos);
      renderFrame();
      requestAnimationFrame(loop);
      return;
    }
    appEl.classList.remove('menu-active');
    titleWorldSynced = false;
    titleScreen.setActive(false);

    // Adaptive Cinematic Winter Soundtrack: smoothly evolve musical mood & dialogue ducking!
    audio.setDialogueDuck(Boolean(ui.closeDialogue || dialogueChoices.isOpen()));
    if (manager.mode === 'town' || manager.mode === 'cutscene') {
      let desiredMood:
        | 'village'
        | 'cottage'
        | 'market'
        | 'star-theft'
        | 'cold-morning'
        | 'forest'
        | 'rashia'
        | 'cooking'
        | 'memory'
        | 'restoration' = 'village';

      if (flags.rashiaWishFallen || flags.soupDelivered) {
        desiredMood = 'restoration';
      } else if (inRashiaHouse) {
        const cookStep = cookingManager.state.step;
        if (cookStep >= 1 && cookStep <= 9) {
          desiredMood = 'cooking';
          audio.setCookingProgress((cookStep - 1) / 8);
        } else {
          desiredMood = 'rashia';
        }
      } else if (inCottage) {
        desiredMood = flags.starTaken && !flags.soupHasJoy ? 'star-theft' : 'cottage';
      } else if (camera.position.z > 88) {
        desiredMood = 'forest';
      } else if (flags.starTaken && !flags.soupHasJoy) {
        desiredMood = phaseTwoState.active ? 'cold-morning' : 'star-theft';
      } else if (camera.position.z > 48 && Math.abs(camera.position.x) < 18) {
        desiredMood = 'market';
      } else {
        desiredMood = 'village';
      }
      audio.setMusicMood(desiredMood);
    }

    if (colourWaveSyncTimer > 0) {
      colourWaveSyncTimer = Math.max(0, colourWaveSyncTimer - dt);
      currentWarmth = world.getWarmth();
      targetWarmth = currentWarmth;
      syncInteriorEnvironment();
    } else if (Math.abs(currentWarmth - targetWarmth) > 0.001) {
      const step = dt / 1.6;
      currentWarmth =
        currentWarmth > targetWarmth
          ? Math.max(targetWarmth, currentWarmth - step)
          : Math.min(targetWarmth, currentWarmth + step);
      world.setWarmth(currentWarmth);
      syncInteriorEnvironment();
    }

    director.update(dt);
    updateChapterTransitionSkip(dt);

    if (fleeShakeAnim) {
      fleeShakeAnim.elapsed += dt;
      const t = fleeShakeAnim.elapsed;
      const intensity = Math.min(1, t / 0.35);
      camera.position.set(
        fleeShakeAnim.basePos.x + Math.sin(t * 28) * 0.08 * intensity,
        fleeShakeAnim.basePos.y + Math.abs(Math.sin(t * 20)) * 0.11 * intensity,
        fleeShakeAnim.basePos.z + Math.cos(t * 24) * 0.05 * intensity
      );
      camera.rotation.set(
        fleeShakeAnim.baseRot.x + Math.sin(t * 24) * 0.04 * intensity,
        fleeShakeAnim.baseRot.y + Math.cos(t * 19) * 0.05 * intensity,
        Math.sin(t * 21) * 0.045 * intensity
      );
    }

    // Auto-engage Cutscene Performance Mode while any cutscene runs (capped DPR 1.15, throttled non-visible systems)
    const inCutscene = manager.mode === 'cutscene' || director.isPlaying();
    audio.setCinematicAmbienceDuck(inCutscene || pausedInMenu, 0.3);
    setCutscenePerfMode(
      inCutscene,
      inCutscene ? 'cutscene' : inRashiaHouse ? 'rashia-house' : inCottage ? 'cottage' : 'paschia-outdoor'
    );

    if (!inRashiaHouse && !memoryFlashbackActive) {
      world.cottageDoor.update(dt);
      world.tree.update(dt, flags.starTaken);
    }
    if (rashiaPorchPromptCooldown > 0) rashiaPorchPromptCooldown = Math.max(0, rashiaPorchPromptCooldown - dt);
    const modalOpen =
      saveDirUI.isOpen() ||
      recipeBookUI.isOpen() ||
      dialogueChoices.isOpen() ||
      letterPopupUI.isOpen() ||
      chapterEndingUI.isOpen() ||
      warningModalEl.classList.contains('visible') ||
      exposureActive ||
      enterModalEl.classList.contains('open');
    const floorSampler = getActiveFloorSampler();
    if (manager.mode === 'town' && !busy && !modalOpen) {
      const surfaceSampler = !inCottage && !inRashiaHouse ? forestSurfaceSampler : undefined;
      player.update(dt, world.colliders, floorSampler, surfaceSampler, () => {
        audio.playIceCrack();
        director.showToast('The ice looks too thin.', 2400);
      });
    }
    // Lightweight visibility culling so distant/hidden zones don't burn draw calls
    const cullOutdoor = inRashiaHouse && !memoryFlashbackActive;
    if (world.forest.group.visible === cullOutdoor) {
      world.forest.group.visible = !cullOutdoor;
    }
    if (world.tree.group.visible === cullOutdoor) {
      world.tree.group.visible = !cullOutdoor;
    }
    if (!memoryFlashbackActive) {
      const worldDt = chapterTransition.active ? dt * chapterTransition.worldTimeScale : dt;
      world.update(worldDt, camera.position);
      // Centralized audio-synchronized lip-sync (strictly mouth movement, ZERO head-bobbing)
      const activeSpeaker = voiceManager.getActiveSpeaker();
      const speechLevel = activeSpeaker ? voiceManager.getSpeechLevel() : 0;
      world.sindhu.setSpeechMouth(activeSpeaker === 'elfie' && world.sindhu.visible ? speechLevel : 0);
      world.shop.setSpeechMouth(activeSpeaker === 'shopkeeper' && world.shop.visible ? speechLevel : 0);
      world.arthur.setSpeechMouth(activeSpeaker === 'arthur' && world.arthur.visible ? speechLevel : 0);
      world.rashiaHouse.rashia.setSpeechMouth(
        activeSpeaker === 'rashia' && world.rashiaHouse.rashia.visible ? speechLevel : 0
      );
      world.murph.setSpeechMouth(activeSpeaker === 'murph' && world.murph.visible ? speechLevel : 0);
      for (const npc of world.ambientNpcs) {
        const npcCharId = ambientSpeakerMap[npc.dialogueKey];
        npc.sprite.setSpeechMouth(
          activeSpeaker === npcCharId && npc.sprite.visible ? speechLevel : 0
        );
      }
    }

    const inForest = manager.mode === 'town' && !inCottage && !inRashiaHouse && camera.position.z > 88;
    if (inForest && !forestBgmActive) {
      forestBgmActive = true;
      audio.startForestBgm();
    } else if (!inForest && forestBgmActive) {
      forestBgmActive = false;
      audio.stopForestBgm();
    }

    // Murph greets the player at the Pinewhistle Wood arch & hints after idling (default 25s)
    if (
      flags.hasRecipeBook &&
      !allIngredientsGathered(flags) &&
      !inCottage &&
      !inRashiaHouse &&
      manager.mode === 'town' &&
      !busy &&
      !modalOpen
    ) {
      if (!murphGreetedAtArch && camera.position.z > 80 && world.murph.visible) {
        murphGreetedAtArch = true;
        if (world.murph.position.distanceTo(new THREE.Vector3(...FOREST_CONFIG.murphArchSpot)) > 10) {
          const spot = world.murph.findClearSpotNear(
            FOREST_CONFIG.murphArchSpot[0],
            0,
            FOREST_CONFIG.murphArchSpot[2],
            world.colliders
          );
          world.murph.position.copy(spot);
          world.murph.triggerMagicAppearBurst();
          audio.playFoxYip();
        }
      }
      const moved = camera.position.distanceTo(idleHintLastPos);
      if (moved < 0.025 || inForest) {
        idleHintElapsed += dt * (moved < 0.025 ? 1.0 : 0.25);
      } else {
        idleHintElapsed = Math.max(0, idleHintElapsed - dt * 0.5);
      }
      idleHintLastPos.copy(camera.position);

      const hintThreshold =
        idleHintMode === 'off' ? Infinity : idleHintMode === 'fast' ? 4.0 : forestQuestJson.config.idleHintSeconds;
      if (idleHintElapsed >= hintThreshold && !murphHintSpot) {
        const gatheredMap: Record<ForestIngredientFlagKey, boolean> = {
          hasThyme: flags.hasThyme,
          hasCarrots: flags.hasCarrots,
          hasLeeks: flags.hasLeeks,
          hasPotatoes: flags.hasPotatoes,
          hasMushrooms: flags.hasMushrooms
        };
        const nearest = world.forest.getNearestUncollectedSpot(camera.position, gatheredMap);
        if (nearest) {
          murphHintSpot = nearest;
          audio.playFoxYip();
          world.murph.setMood('happy');
          director.showToast(forestQuestJson.murphHintToast, 3200);
        }
      }
    }

    if (world.murph.visible) {
      let murphGuideTarget: THREE.Vector3 | undefined;
      if (phaseTwoState.active && !murphCutsceneActive) {
        if (inRashiaHouse) {
          if (phaseTwoState.murphAtBedside) {
            murphGuideTarget = murphGuideScratch.copy(world.rashiaHouse.kitchenAnchors.murphBedsideSpot);
          } else if (cookingManager.state.step >= 1 && cookingManager.state.step <= 9 && kitchenHintBoosted) {
            murphGuideTarget = getActiveCookingStationPos();
          } else {
            murphGuideTarget = murphGuideScratch.copy(world.rashiaHouse.rashiaPosition);
          }
        } else if (flags.hasRecipeBook && allIngredientsGathered(flags)) {
          murphGuideTarget = murphGuideScratch.set(
            TOWN_LAYOUT.rashiaHouse.doorAnchor[0],
            TOWN_LAYOUT.rashiaHouse.doorAnchor[1],
            TOWN_LAYOUT.rashiaHouse.doorAnchor[2]
          );
        } else if (murphHintSpot && !murphHintSpot.collected && !flags[murphHintSpot.flagKey]) {
          murphGuideTarget = murphGuideScratch.copy(murphHintSpot.position);
        } else if (flags.hasRecipeBook && !allIngredientsGathered(flags)) {
          if (camera.position.z <= 88) {
            murphGuideTarget = murphGuideScratch.set(FOREST_CONFIG.archPosition[0], 0, FOREST_CONFIG.archPosition[2]);
          } else {
            const spot = world.forest.getNearestUncollectedSpot(camera.position, syncGatheredMapScratch());
            if (spot) murphGuideTarget = murphGuideScratch.copy(spot.position);
          }
        } else if (flags.rashiaMet && !flags.storyConveyed) {
          murphGuideTarget = murphGuideScratch.copy(world.shop.position);
        } else if (phaseTwoState.wonderedAboutMurph) {
          murphGuideTarget = murphGuideScratch.set(
            TOWN_LAYOUT.rashiaHouse.doorAnchor[0],
            TOWN_LAYOUT.rashiaHouse.doorAnchor[1],
            TOWN_LAYOUT.rashiaHouse.doorAnchor[2]
          );
        } else {
          const nextNpc = getNextUnvisitedTownsfolkPos();
          murphGuideTarget = nextNpc
            ? murphGuideScratch.copy(nextNpc)
            : murphGuideScratch.set(
                TOWN_LAYOUT.rashiaHouse.doorAnchor[0],
                TOWN_LAYOUT.rashiaHouse.doorAnchor[1],
                TOWN_LAYOUT.rashiaHouse.doorAnchor[2]
              );
        }
      }
      world.murph.updateCompanion(
        dt,
        camera.position,
        murphGuideTarget,
        manager.mode === 'town' && !busy && !murphCutsceneActive && !modalOpen,
        () => audio.playFoxYip(),
        world.colliders,
        floorSampler
      );
    }
    if (!inCutscene && !inRashiaHouse && !inCottage) {
      objectiveTrail.update(dt);
    }

    // Phase 2: Entering Rashia's Kitchen Wing with all 5 ingredients plays the intro cutscene ONCE & unlocks Recipe Book steps!
    if (
      manager.mode === 'town' &&
      !busy &&
      !modalOpen &&
      inRashiaHouse &&
      phaseTwoState.active &&
      allIngredientsGathered(flags) &&
      !cookingManager.state.introPlayed &&
      world.rashiaHouse.kitchenAnchors.isInsideKitchenZone(camera.position)
    ) {
      void runKitchenIntroCutscene();
    }

    // Phase 2: Entering the rashiaScene zone inside Rashia's House triggers her bedside intro cutscene ONCE!
    if (
      manager.mode === 'town' &&
      !busy &&
      !modalOpen &&
      inRashiaHouse &&
      phaseTwoState.active &&
      !phaseTwoState.rashiaIntroPlayed &&
      world.rashiaHouse.anchors.isInsideRashiaZone(camera.position)
    ) {
      void runRashiaBedsideIntro();
    }

    // Phase 2: Arriving right at Rashia's House porch automatically pops up the "Enter?" confirmation dialog!
    if (
      manager.mode === 'town' &&
      !busy &&
      !modalOpen &&
      !inCottage &&
      !inRashiaHouse &&
      phaseTwoState.active &&
      phaseTwoState.wonderedAboutMurph &&
      !flags.rashiaMet &&
      rashiaPorchPromptCooldown <= 0
    ) {
      const [rdx, , rdz] = TOWN_LAYOUT.rashiaHouse.doorAnchor;
      if (Math.hypot(camera.position.x - rdx, camera.position.z - rdz) < 2.25) {
        openRashiaEnterPopup();
      }
    }

    const current = manager.mode === 'town' && !busy && !modalOpen ? interactions.update(camera) : undefined;
    // Subtle cream outline highlight on whichever kitchen station (or hanging wooden spoon!) is targeted!
    const targetedStation = current && inRashiaHouse ? stationByObject.get(current.object) ?? null : null;
    const spoonHovered = Boolean(current && inRashiaHouse && current.object === world.rashiaHouse.spoonRailInteractable);
    world.rashiaHouse.setTargetedStation(targetedStation, spoonHovered);

    // Kitchen idle hint (~25s): brightens active station highlight & icon pip (or guides Murph if not at bedside)
    if (
      inRashiaHouse &&
      manager.mode === 'town' &&
      !busy &&
      !modalOpen &&
      cookingManager.state.step >= 1 &&
      cookingManager.state.step <= 9
    ) {
      const movedK = camera.position.distanceTo(kitchenIdleLastPos);
      kitchenIdleLastPos.copy(camera.position);
      if (movedK < 0.02) kitchenIdleTimer += dt;
      else kitchenIdleTimer = Math.max(0, kitchenIdleTimer - dt * 0.25);

      const threshold = idleHintMode === 'off' ? Infinity : idleHintMode === 'fast' ? 4.0 : 25.0;
      if (kitchenIdleTimer >= threshold && !kitchenHintBoosted) {
        kitchenHintBoosted = true;
        const aff = getActiveAffordanceTarget();
        world.rashiaHouse.setActiveAffordance(aff.station, aff.icon, true);
      }
    } else {
      kitchenIdleTimer = 0;
    }

    // Look-Around assist timer & pooled screen-space station labels (zero per-frame allocations!)
    if (lookAroundTimer > 0) {
      lookAroundTimer = Math.max(0, lookAroundTimer - dt);
      if (lookAroundTimer <= 0 || !inRashiaHouse || busy || modalOpen || manager.mode !== 'town') {
        lookAroundTimer = 0;
        world.rashiaHouse.setLookAroundActive(false);
        hideLookAroundTags();
      } else {
        const ka = world.rashiaHouse.kitchenAnchors;
        const rect = canvas.getBoundingClientRect();
        const appRect = document.querySelector<HTMLElement>('#app')!.getBoundingClientRect();
        for (let i = 0; i < lookAroundStationOrder.length; i++) {
          const id = lookAroundStationOrder[i];
          const tag = lookAroundTags.get(id)!;
          const anchor =
            id === 'firebox'
              ? ka.stove
              : id === 'soupPot'
                ? ka.pot
                : id === 'spoonRail'
                  ? ka.spoonRail
                  : id === 'woodBox'
                    ? ka.woodBox
                    : id === 'matches'
                      ? ka.matches
                      : id === 'waterBucket'
                        ? ka.waterBucket
                        : id === 'waterBarrel'
                          ? ka.waterBarrel
                          : id === 'prepCounter'
                            ? ka.prepCounter
                            : id === 'mortar'
                              ? ka.mortar
                              : id === 'pantry'
                                ? ka.pantryShelf
                                : ka.tray;
          lookProjScratch.set(anchor.x, anchor.y + 0.36, anchor.z).project(camera);
          if (lookProjScratch.z < 1 && Math.abs(lookProjScratch.x) <= 1.05 && Math.abs(lookProjScratch.y) <= 1.05) {
            const sx = (lookProjScratch.x * 0.5 + 0.5) * rect.width;
            const sy = (-lookProjScratch.y * 0.5 + 0.5) * rect.height;
            tag.style.left = `${rect.left - appRect.left + sx}px`;
            tag.style.top = `${rect.top - appRect.top + sy}px`;
            tag.classList.add('visible');
          } else {
            tag.classList.remove('visible');
          }
        }
      }
    }

    if (holdingGatherKey && activeGatherSpot) {
      const lookingAtSame = current && spotByObject.get(current.object) === activeGatherSpot;
      if (!lookingAtSame || busy || modalOpen || manager.mode !== 'town') {
        cancelGatherHold();
      } else {
        gatherElapsed += dt;
        gatherPuffCooldown -= dt;
        if (gatherPuffCooldown <= 0) {
          gatherPuffCooldown = 0.28;
          world.forest.triggerGatherPuff(activeGatherSpot.position);
        }
        const ratio = Math.min(1, gatherElapsed / forestQuestJson.config.holdGatherSeconds);
        gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC * (1 - ratio));
        camera.position.y += Math.sin(gatherElapsed * 28) * 0.004;
        if (ratio >= 1) {
          collectIngredientSpot(activeGatherSpot);
        }
      }
    }

    // Smooth WaterSystem heat & broth tint update while in Rashia's House
    if (inRashiaHouse) {
      waterSystem.updateHeat(
        dt,
        cookingManager.state.stoveLit,
        cookingManager.state.step,
        cookingManager.state.addedBowls.length,
        cookingManager.state.soupHasJoy
      );
      world.rashiaHouse.syncCookingVisuals(cookingManager.state, waterSystem.state);
    }

    // Active Kitchen Hold-E progress (Step 1 match strike, Step 2 bucket scoop & barrel refill, Step 6 wooden spoon stir)
    // Uses strict eKeyHeld tracking, 0.3s crosshair grace, and pauses (never resets) on release/UI/blur/pointerlock!
    if (activeKitchenHold) {
      const targetKey: KitchenHoldKey | null = current
        ? current.object === world.rashiaHouse.waterBarrelInteractable
          ? 'waterBarrel'
          : stationByObject.get(current.object) ?? null
        : null;
      const lookingAtSame = targetKey === activeKitchenHold.station;
      if (!eKeyHeld || busy || modalOpen || manager.mode !== 'town' || !inRashiaHouse) {
        pauseKitchenHold();
      } else if (!lookingAtSame) {
        activeKitchenHold.graceElapsed += dt;
        if (activeKitchenHold.graceElapsed >= 0.3) {
          pauseKitchenHold();
        }
      } else {
        activeKitchenHold.graceElapsed = 0;
        activeKitchenHold.elapsed += dt;
        activeKitchenHold.sfxCooldown -= dt;
        const ratio = Math.min(1, activeKitchenHold.elapsed / activeKitchenHold.duration);
        gatherRingFill.style.strokeDashoffset = String(GATHER_RING_CIRC * (1 - ratio));

        if (activeKitchenHold.station === 'matches' || activeKitchenHold.station === 'firebox') {
          if (activeKitchenHold.sfxCooldown <= 0) {
            activeKitchenHold.sfxCooldown = 0.32;
            world.rashiaHouse.triggerKitchenBurst('spark', world.rashiaHouse.kitchenAnchors.stove);
          }
        } else if (activeKitchenHold.station === 'waterBucket' || activeKitchenHold.station === 'waterBarrel') {
          if (activeKitchenHold.sfxCooldown <= 0) {
            activeKitchenHold.sfxCooldown = 0.45;
            audio.playWaterScoop();
          }
        } else if (activeKitchenHold.station === 'soupPot' && cookingManager.state.step === 6) {
          spoonViewmodel.visible = true;
          world.rashiaHouse.setPotStirVisual(true);
          const angle = activeKitchenHold.elapsed * 4.2;
          spoonViewmodel.position.set(0.16 + Math.cos(angle) * 0.055, -0.22 + Math.sin(angle * 2) * 0.012, -0.48 + Math.sin(angle) * 0.04);
          spoonViewmodel.rotation.set(0.12, Math.cos(angle) * 0.16, Math.sin(angle) * 0.18);
          if (activeKitchenHold.sfxCooldown <= 0) {
            activeKitchenHold.sfxCooldown = 0.72;
            audio.playSpoonStir();
          }
        }

        if (ratio >= 1) {
          const completedStation = activeKitchenHold.station;
          pausedHoldElapsed.delete(holdProgressKey(completedStation));
          cancelKitchenHold(false);
          if (completedStation === 'waterBarrel') {
            waterSystem.refillBucketFromBarrel();
            audio.playWaterPour();
            syncKitchenState();
            director.showToast('Refilled the wooden bucket from the water barrel.', 2400);
          } else if (completedStation === 'waterBucket' && cookingManager.state.step === 2) {
            const scooped = waterSystem.scoopFromBucket();
            if (scooped) {
              audio.playWaterScoop();
              syncKitchenState();
              director.showToast('Scooped a full ladle of water. Tap E at the red pot to pour.', 2400);
            }
          } else {
            const outcome = cookingManager.completeHold(completedStation as KitchenStationId);
            handleCookingOutcome(outcome, completedStation as KitchenStationId);
          }
        }
      }
    }

    // First-person Viewmodel Animations (knife chop, dripping water ladle, spoon, carried golden soup bowl)
    viewmodelAge += dt;
    ladleViewmodel.visible =
      inRashiaHouse && waterSystem.state.ladleFull && !cookingManager.state.carryingSoup && !activeKitchenHold;
    if (ladleViewmodel.visible) {
      ladleViewmodel.position.set(
        0.22 + Math.sin(viewmodelAge * 2.1) * 0.005,
        -0.21 + Math.cos(viewmodelAge * 2.8) * 0.006,
        -0.46
      );
      const dropPhase = (viewmodelAge * 1.8) % 1;
      vmLadleDrop.position.set(0, -0.09 - dropPhase * 0.14, -0.17);
      vmLadleDrop.scale.setScalar(Math.sin(dropPhase * Math.PI) * 1.15);
    }
    if (knifeAnimTime > 0) {
      knifeAnimTime = Math.max(0, knifeAnimTime - dt);
      const t = 1 - knifeAnimTime / 0.24;
      const swing = Math.sin(t * Math.PI);
      knifeViewmodel.position.set(0.24, -0.22 - swing * 0.08, -0.46 - swing * 0.03);
      knifeViewmodel.rotation.set(-swing * 0.65, 0, -0.15);
      if (knifeAnimTime === 0) {
        knifeViewmodel.visible = false;
        world.rashiaHouse.setKnifeInHand(false);
      }
    }
    if (spoonEquipped && !activeKitchenHold && !carriedSoupViewmodel.visible) {
      spoonViewmodel.visible = true;
      spoonViewmodel.position.set(
        0.24 + Math.sin(viewmodelAge * 1.9) * 0.006,
        -0.22 + Math.cos(viewmodelAge * 2.6) * 0.007,
        -0.46
      );
      spoonViewmodel.rotation.set(0.08 + Math.sin(viewmodelAge * 1.8) * 0.03, -0.12, 0.06);
    }
    if (carriedSoupViewmodel.visible) {
      carriedSoupViewmodel.position.set(
        0.24 + Math.sin(viewmodelAge * 2.2) * 0.005,
        -0.24 + Math.cos(viewmodelAge * 3.1) * 0.006,
        -0.52
      );
      for (let i = 0; i < vmSteamPuffs.length; i++) {
        const p = (viewmodelAge * 0.55 + i * 0.25) % 1;
        vmSteamPuffs[i].position.set(Math.sin(viewmodelAge * 2 + i * 1.7) * 0.025, 0.05 + p * 0.14, Math.cos(viewmodelAge * 1.8 + i) * 0.025);
        vmSteamPuffs[i].scale.setScalar(Math.sin(p * Math.PI) * 1.15);
      }
    }

    const inKitchenZone = inCottage && world.kitchenModule.anchors.isInsideKitchenZone(camera.position);
    const currentFloor = inCottage ? world.cottageModule.anchors.getFloorLabel(camera.position, EYE_HEIGHT) : 'Ground';

    const hudAllowed =
      manager.mode === 'town' &&
      !busy &&
      !modalOpen &&
      !chapterTransition.active &&
      !ui.closeDialogue &&
      !ui.golden.classList.contains('shown') &&
      Number(ui.fade.style.opacity || 0) < 0.05;

    if (manager.mode === 'town') {
      const targets = objectiveTargets();
      const currentCookLabel =
        cookingManager.state.step >= 1 && cookingManager.state.step <= 9
          ? cookSoupJson.stepLabels[cookingManager.state.step - 1]
          : undefined;
      const snapshot = objectiveManager.update(
        flags,
        camera.position,
        targets,
        dt,
        inCottage,
        phaseTwoState,
        TOTAL_TOWNSFOLK,
        inRashiaHouse,
        cookingManager.state.step,
        currentCookLabel
      );

      // Extract optional trailing progress counter like "(0 / 8)" or "(2/5)" for right-aligned display + thin bar
      const rawObjText = snapshot.objective.text;
      const countMatch = rawObjText.match(/\s*\((\d+)\s*\/\s*(\d+)\)\s*$/);
      if (countMatch) {
        const curNum = Number(countMatch[1]);
        const totNum = Math.max(1, Number(countMatch[2]));
        const formattedCount = `${curNum}/${totNum}`;
        objectiveText.textContent = rawObjText.slice(0, countMatch.index).trim();
        if (objectiveCountEl.textContent !== formattedCount) {
          const hadPrev = Boolean(objectiveCountEl.textContent);
          objectiveCountEl.textContent = formattedCount;
          if (hadPrev) {
            objectiveCountEl.classList.remove('bumped');
            void objectiveCountEl.offsetWidth;
            objectiveCountEl.classList.add('bumped');
            window.setTimeout(() => objectiveCountEl.classList.remove('bumped'), 420);
          }
        }
        objectiveCountEl.classList.add('visible');
        objectiveProgressWrapEl.classList.add('visible');
        objectiveProgressFillEl.style.width = `${Math.min(100, Math.round((curNum / totNum) * 100))}%`;
      } else {
        objectiveText.textContent = rawObjText;
        objectiveCountEl.textContent = '';
        objectiveCountEl.classList.remove('visible', 'bumped');
        objectiveProgressWrapEl.classList.remove('visible');
      }

      const categoryTitle = snapshot.objective.questTracker
        ? snapshot.objective.questTracker.toUpperCase()
        : 'CURRENT QUEST';
      if (objectiveLabelEl.textContent !== categoryTitle) {
        objectiveLabelEl.textContent = categoryTitle;
      }
      if (snapshot.objective.questTracker) {
        questTrackerEl.textContent = snapshot.objective.questTracker;
        questTrackerEl.classList.add('visible');
      } else {
        questTrackerEl.textContent = '';
        questTrackerEl.classList.remove('visible');
      }
      if (snapshot.changed) {
        objectiveTrail.setObjective(snapshot.objective.id);
        if (!snapshot.objective.hidden) {
          objectiveHud.classList.add('completed');
          window.setTimeout(() => objectiveHud.classList.remove('completed'), 460);
          objectiveHud.classList.remove('changed');
          void objectiveHud.offsetWidth;
          objectiveHud.classList.add('changed');
          audio.playObjectiveCue();
        }
      }

      objectiveTrail.setVisible(hudAllowed && !inCottage && !inRashiaHouse);
      objectiveHint.textContent = '';
      objectiveHint.classList.remove('visible');
      ui.setTreeHint(hudAllowed ? snapshot.hint : undefined);

      const markerPosition = objectivePosition(snapshot.objective.target, targets);
      updateWaypoint(markerPosition, hudAllowed && !snapshot.objective.hidden, now);

      if (hudAllowed) {
        ui.promptText(interactions.formatPrompt(current));
      } else {
        ui.promptText('');
      }

      // STEP 7: THE KITCHEN (uses named kitchenZone trigger; subtle vignette + quiet heartbeat; no forced camera movement)
      if (flags.starTaken && !flags.sindhuFaded && inCottage) {
        kitchenVignette.classList.toggle('active', inKitchenZone || kitchenSceneStarted);
        if (!kitchenSceneStarted && inKitchenZone) {
          kitchenSceneStarted = true;
          kitchenLingerTimer = 0;
          heartbeatTimer = 0;
          world.showSindhuCollapsed();
          audio.playHeartbeat(true);
        }

        if (kitchenSceneStarted) {
          kitchenLingerTimer += dt;
          heartbeatTimer += dt;
          if (!kitchenFadeStarted && heartbeatTimer >= 1.15) {
            heartbeatTimer = 0;
            audio.playHeartbeat(true);
          }
          // 2.7s free-control linger, then Sindhu dissolves into golden motes up toward the cold chimney
          if (!kitchenFadeStarted && kitchenLingerTimer >= 2.7) {
            kitchenFadeStarted = true;
            world.startSindhuFade(1.25);
          }
          if (kitchenFadeStarted && world.getSindhuState() === 'faded') {
            world.kitchenModule.showCounterMugs();
            hiddenNote.created = true;
            hiddenNote.text = 'For the Grinch';
            hiddenNote.underMugIndex = 0;
            hiddenNote.visible = false;
            hiddenNote.interactable = false;
            flags.sindhuFaded = true;
            fleeFallbackTimer = 0;
          }
        }
      } else if (!flags.starTaken) {
        kitchenVignette.classList.remove('active');
      }

      // STEP 8: FLEE (Phase 1 only — on leaving kitchenZone OR 6s fallback timer after sindhuFaded)
      if (flags.sindhuFaded && !fleeStarted && !phaseTwoState.active) {
        kitchenVignette.classList.toggle('active', inKitchenZone);
        fleeFallbackTimer += dt;
        const leftZone = !inKitchenZone;
        if (leftZone || fleeFallbackTimer >= 6.0) {
          void triggerFlee();
        }
      }

      document.querySelector<HTMLElement>('#app')?.classList.toggle('cutscene-hud-hidden', inCutscene);
      radar.setVisible(hudAllowed);
      objectiveHud.style.display = hudAllowed && !snapshot.objective.hidden ? 'block' : 'none';
      updateCookingHud(hudAllowed, dt);
      if (hudAllowed && now - lastRadarUpdate >= 1000 / 30) {
        const ingredientBlips = flags.hasRecipeBook
          ? [
            { pos: new THREE.Vector3(FOREST_CONFIG.stops.herbMeadow.center[0], 0, FOREST_CONFIG.stops.herbMeadow.center[1]), gathered: flags.hasThyme },
            { pos: new THREE.Vector3(FOREST_CONFIG.stops.oldGarden.center[0], 0, FOREST_CONFIG.stops.oldGarden.center[1]), gathered: flags.hasCarrots },
            { pos: new THREE.Vector3(FOREST_CONFIG.stops.frozenPond.center[0], 0, FOREST_CONFIG.stops.frozenPond.center[1]), gathered: flags.hasLeeks },
            { pos: new THREE.Vector3(FOREST_CONFIG.stops.rootGrove.center[0], 0, FOREST_CONFIG.stops.rootGrove.center[1]), gathered: flags.hasPotatoes },
            { pos: new THREE.Vector3(FOREST_CONFIG.stops.hearthcapGrove.center[0], 0, FOREST_CONFIG.stops.hearthcapGrove.center[1]), gathered: flags.hasMushrooms }
          ]
          : undefined;
        radar.update(
          camera.position,
          camera.rotation.y,
          snapshot.objective,
          markerPosition,
          inCottage,
          currentFloor,
          inRashiaHouse,
          {
            murphPos: world.murph.visible ? world.murph.position : undefined,
            ingredientBlips
          }
        );
        lastRadarUpdate = now;
      }
    } else {
      document.querySelector<HTMLElement>('#app')?.classList.toggle('cutscene-hud-hidden', inCutscene);
      radar.setVisible(false);
      objectiveHud.style.display = 'none';
      updateCookingHud(false, dt);
      objectiveTrail.setVisible(false);
      waypoint.classList.remove('visible');
      ui.setTreeHint();
      kitchenVignette.classList.remove('active');
      if (!ui.closeDialogue && !waitingForPetResolve) ui.promptText('');
    }

    renderFrame();
    const zoneLabel = inRashiaHouse ? "Rashia's Cottage" : inCottage ? "Elfie's Cottage" : inForest ? 'Pinewhistle Wood' : 'Paschia';
    perfOverlay.sample(now, rawFrameMs, emaFrameMs, renderer, dynamicDpr, directRenderMode, zoneLabel);
    requestAnimationFrame(loop);
  }

  // Authoritative, idempotent Opening Cinematic -> Main Menu Transition State Machine
  type OpeningTransitionState =
    | 'CINEMATIC_ACTIVE'
    | 'CINEMATIC_ENDING'
    | 'FADING_TO_BLACK'
    | 'MAIN_MENU_INITIALIZING'
    | 'MAIN_MENU_READY'
    | 'FADING_IN'
    | 'MAIN_MENU_ACTIVE';

  let openingTransitionState: OpeningTransitionState = 'CINEMATIC_ACTIVE';
  let openingTransitionPromise: Promise<void> | null = null;
  const openingTransitionVeil = document.createElement('div');
  openingTransitionVeil.id = 'opening-transition-veil';
  openingTransitionVeil.style.cssText =
    'position:fixed;inset:0;z-index:92;background:#050811;opacity:0;pointer-events:none;display:none;' +
    'transition:opacity 1.15s cubic-bezier(0.22, 1, 0.36, 1);';
  document.body.appendChild(openingTransitionVeil);

  function lockBlackTransitionVeil() {
    openingTransitionVeil.style.transition = 'none';
    openingTransitionVeil.style.display = 'block';
    openingTransitionVeil.style.opacity = '1';
    openingTransitionVeil.style.pointerEvents = 'all';
    void openingTransitionVeil.offsetWidth;
  }

  function transitionFromOpeningToMainMenu(): Promise<void> {
    if (openingTransitionPromise) return openingTransitionPromise;
    openingTransitionState = 'CINEMATIC_ENDING';

    openingTransitionPromise = (async () => {
      // 1. Ensure screen is opaque black & input is locked while initializing behind the veil
      openingTransitionState = 'FADING_TO_BLACK';
      lockBlackTransitionVeil();
      voiceManager.stop(0.35);
      audio.stopStorybookIntroAudio(0.6);
      audio.bgm.clearLayer('opening', 0.6);

      // 2. Initialize & mount the Main Menu completely behind the opaque black veil
      openingTransitionState = 'MAIN_MENU_INITIALIZING';
      openingCreditsEl.style.display = 'none';
      appEl.classList.remove('cutscene-hud-hidden');
      setFadeInstant(0);
      world.setActiveZone('outdoor');
      syncTitleStoryState();
      refreshMenuSaveButtons();
      manager.set('menu');
      appEl.classList.add('menu-active');
      ui.showMenu(true);
      titleScreen.setActive(true);
      titleWorldSynced = true;

      // Position camera & render 2 full warm-up frames behind the black veil so menu is 100% stable
      const aspect = renderer.domElement.width / Math.max(1, renderer.domElement.height);
      titleScreen.updateCamera(camera, 0.016, aspect);
      world.update(0.016, titleAnchorPos);
      renderFrame();
      await nextFrame();
      titleScreen.updateCamera(camera, 0.016, aspect);
      world.update(0.016, titleAnchorPos);
      renderFrame();
      await nextFrame();

      // 3. Main Menu is verified ready — resume main loop & smoothly fade in from black!
      openingTransitionState = 'MAIN_MENU_READY';
      storybookIntroActive = false;
      if (!audio.isTitleMuted()) {
        audio.startTitleTheme();
      }

      openingTransitionState = 'FADING_IN';
      openingTransitionVeil.style.transition = 'opacity 1.15s cubic-bezier(0.22, 1, 0.36, 1)';
      void openingTransitionVeil.offsetWidth;
      openingTransitionVeil.style.opacity = '0';
      await new Promise(r => window.setTimeout(r, 1180));

      openingTransitionVeil.style.display = 'none';
      openingTransitionVeil.style.pointerEvents = 'none';
      openingTransitionState = 'MAIN_MENU_ACTIVE';
    })();

    return openingTransitionPromise;
  }

  async function runOpeningCreditsSequence(fromMenu = false): Promise<void> {
    if (storybookIntroActive) return;

    if (fromMenu) {
      // Smoothly fade the main menu to black before launching the opening credits
      openingTransitionVeil.style.display = 'block';
      openingTransitionVeil.style.pointerEvents = 'all';
      openingTransitionVeil.style.transition = 'opacity 0.65s ease';
      openingTransitionVeil.style.opacity = '0';
      void openingTransitionVeil.offsetWidth;
      openingTransitionVeil.style.opacity = '1';
      audio.stopTitleTheme();
      await new Promise(r => window.setTimeout(r, 680));
      ui.showMenu(false);
      titleScreen.setActive(false);
      appEl.classList.remove('menu-active');
    }

    openingTransitionState = 'CINEMATIC_ACTIVE';
    openingTransitionPromise = null;
    storybookIntroActive = true;
    openingCreditsEl.classList.remove('done', 'dissolving');
    openingCreditsEl.style.display = 'block';
    appEl.classList.add('cutscene-hud-hidden');

    if (fromMenu) {
      openingTransitionVeil.style.transition = 'none';
      openingTransitionVeil.style.opacity = '0';
      openingTransitionVeil.style.display = 'none';
      openingTransitionVeil.style.pointerEvents = 'none';
    }

    try {
      await playStorybookIntro({
        renderer,
        audio,
        voice: voiceManager,
        skipHintEl,
        skipFillEl,
        creditTextEl: openingCreditTextEl,
        skipButtonEl: openingCreditsSkipBtn,
        isEKeyHeld: () => eKeyHeld,
        isAborted: () => false,
        isGameReady: () => bootReady,
        onBlackScreenHandoff: () => {
          lockBlackTransitionVeil();
        }
      });
    } finally {
      await transitionFromOpeningToMainMenu();
    }
  }

  // Critical assets are 100% loaded & initialized — hide loading screen, THEN show Welcome / Fullscreen recommendation!
  bootReady = true;
  await bootLoader.hide();
  activeBootLoader = null;
  requestAnimationFrame(loop);

  void welcomeScreen.show().then(async () => {
    await runOpeningCreditsSequence(false);
  });
}

void boot().catch(err => {
  console.error('[Boot] Initialization error:', err);
  activeBootLoader?.hide();
});
