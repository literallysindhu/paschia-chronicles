import * as THREE from 'three';
import memorySeqJson from '../data/quests/memorySequence.json';
import { World } from '../scenes/World';
import { AudioManager } from './Audio';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export interface MemoryFlashbackOptions {
  world: World;
  camera: THREE.PerspectiveCamera;
  audio: AudioManager;
  bloomPass: UnrealBloomPass;
  renderer: THREE.WebGLRenderer;
  savedWarmth: number;
  /** Optional debug filter: play only a single clip (e.g. 'sindhu'). */
  onlyClipId?: 'arthur' | 'sindhu' | 'children' | 'rashia';
  /** Optional owner-only diagnostic overlay (never enabled in player build). */
  debugOverlay?: boolean;
  isCancelled: () => boolean;
  onSyncInteriorFlags: (inRashia: boolean, inCottage: boolean) => void;
  onCaption: (text: string) => void;
  onVisibleActorsChange?: (actors: string[]) => void;
  /** Optional live audio clock (seconds) to sync all 4 memory clips & subtitles to the realization monologue. */
  getAudioTimeSec?: () => number;
  /** Called each frame with the active subtitle phrase (or null during pauses). */
  onSubtitleUpdate?: (text: string | null) => void;
  /** If true, keeps the fade/eyelids closed on clean exit so caller can stitch directly into the underwater callback. */
  stitchExitToFade?: boolean;
}

interface ActorSnapshot {
  arthurVisible: boolean;
  arthurPos: THREE.Vector3;
  arthurRotY: number;
  sindhuVisible: boolean;
  sindhuOpacity: number;
  sindhuPos: THREE.Vector3;
  sindhuRotY: number;
  sindhuLeftArmRot: THREE.Euler;
  sindhuRightArmRot: THREE.Euler;
  sindhuHeadRot: THREE.Euler;
  mugsVisible: boolean[];
  ambientPositions: THREE.Vector3[];
  ambientRotYs: number[];
  ambientVisible: boolean[];
  murphVisible: boolean;
  murphPos: THREE.Vector3;
  camPos: THREE.Vector3;
  camRot: THREE.Euler;
  camFov: number;
  camChildrenVisible: boolean[];
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomThreshold: number;
  bloomRadius: number;
  exposure: number;
}

/**
 * Replays real 3D memories (Market, Sindhu's Cottage, Townsfolk/Children in snow, Rashia & Murph)
 * using existing 3D actors & world geometry in warm sepia memory grade with eyelid transitions,
 * muffled audio, and Hold-E skip. Disposes all temporary props and restores every actor cleanly.
 */
/** Pre-warms Sindhu's happy face texture during the golden kitchen loading screen (zero Step 8 hitch). */
export function prewarmMemoryActors(renderer: THREE.WebGLRenderer) {
  // Pre-warmed via Textures.ts warmTextureCaches + world.sindhu already compiled in world.scene
  void renderer;
}

export async function playMemoryFlashback3D(opts: MemoryFlashbackOptions): Promise<{ skipped: boolean }> {
  const {
    world,
    camera,
    audio,
    bloomPass,
    renderer,
    savedWarmth,
    onlyClipId,
    isCancelled,
    onSyncInteriorFlags,
    onCaption,
    onVisibleActorsChange,
    getAudioTimeSec,
    onSubtitleUpdate,
    stitchExitToFade
  } = opts;

  const monologueCues = memorySeqJson.monologueSubtitles ?? [];
  let lastSubtitleText: string | null = null;
  const syncSubtitleFromAudio = () => {
    if (!getAudioTimeSec || !onSubtitleUpdate) return;
    const t = getAudioTimeSec();
    let matched: string | null = null;
    for (let i = 0; i < monologueCues.length; i++) {
      const c = monologueCues[i];
      if (t >= c.startSec && t <= c.endSec) {
        matched = c.text;
        break;
      }
    }
    if (matched !== lastSubtitleText) {
      lastSubtitleText = matched;
      onSubtitleUpdate(matched);
    }
  };

  const gradeEl = document.querySelector<HTMLElement>('#memory-grade-overlay');
  const eyelidTop = document.querySelector<HTMLElement>('#eyelid-top');
  const eyelidBot = document.querySelector<HTMLElement>('#eyelid-bottom');
  const skipHint = document.querySelector<HTMLElement>('#skip-hint');
  const skipFill = document.querySelector<HTMLElement>('#skip-fill');
  const canvasEl = renderer.domElement;

  // Snapshot all existing 3D actors & rendering settings so nothing is left in a memory pose
  const snap: ActorSnapshot = {
    arthurVisible: world.arthur.visible,
    arthurPos: world.arthur.position.clone(),
    arthurRotY: world.arthur.rotation.y,
    sindhuVisible: world.sindhu.visible,
    sindhuOpacity: world.sindhu.material.opacity,
    sindhuPos: world.sindhu.position.clone(),
    sindhuRotY: world.sindhu.rotation.y,
    sindhuLeftArmRot: world.sindhu.leftArmPivot.rotation.clone(),
    sindhuRightArmRot: world.sindhu.rightArmPivot.rotation.clone(),
    sindhuHeadRot: world.sindhu.headPivot.rotation.clone(),
    mugsVisible: world.mugs.map(m => m.visible),
    ambientPositions: world.ambientNpcs.map(n => n.sprite.position.clone()),
    ambientRotYs: world.ambientNpcs.map(n => n.sprite.rotation.y),
    ambientVisible: world.ambientNpcs.map(n => n.sprite.visible),
    murphVisible: world.murph.visible,
    murphPos: world.murph.position.clone(),
    camPos: camera.position.clone(),
    camRot: camera.rotation.clone(),
    camFov: camera.fov,
    camChildrenVisible: camera.children.map(c => c.visible),
    bloomEnabled: bloomPass.enabled,
    bloomStrength: bloomPass.strength,
    bloomThreshold: bloomPass.threshold,
    bloomRadius: bloomPass.radius,
    exposure: renderer.toneMappingExposure
  };

  // Hide any first-person viewmodels attached to cameraRig so nothing blocks memory shots
  camera.children.forEach(c => {
    c.visible = false;
  });

  // Temporary disposable memory-only props (instantiated only for this sequence & disposed in finally)
  const tempGroup = new THREE.Group();
  const tempGeos: THREE.BufferGeometry[] = [];
  const tempMats: THREE.Material[] = [];
  world.scene.add(tempGroup);

  const trackMesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    tempGeos.push(geo);
    tempMats.push(mat);
    return new THREE.Mesh(geo, mat);
  };

  // Reuse the pre-compiled world.sindhu actor (world.update is paused during memoryFlashbackActive,
  // and using existing cottage lights avoids adding any dynamic PointLight that causes WebGL shader stalls!)
  const sindhuSpot = world.cottageModule.anchors.sindhuGreeting.clone().setY(0.08);

  // Optional owner-only diagnostic overlay (never active in player builds)
  const debugMemoryEnabled = Boolean(opts.debugOverlay);
  let debugOverlayEl: HTMLDivElement | null = null;
  if (debugMemoryEnabled) {
    debugOverlayEl = document.createElement('div');
    debugOverlayEl.style.cssText =
      'position:fixed;left:14px;bottom:14px;z-index:30;padding:10px 14px;border-radius:8px;background:rgba(8,14,26,0.92);border:1px solid #ffd27a;color:#fff2cc;font:11.5px/1.45 monospace;white-space:pre;pointer-events:none;';
    document.body.appendChild(debugOverlayEl);
  }
  const inspectRay = new THREE.Raycaster();
  const inspectActors = (clipId: string, entries: Array<{ name: string; obj: THREE.Object3D }>) => {
    if (!debugMemoryEnabled) return;
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    );
    const lines = [`[?debug=memory] Clip: ${clipId} | Cam: (${camera.position.x.toFixed(2)}, ${camera.position.y.toFixed(2)}, ${camera.position.z.toFixed(2)})`];
    for (const { name, obj } of entries) {
      obj.updateMatrixWorld(true);
      let ancVis = true;
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) { ancVis = false; break; }
        cur = cur.parent;
      }
      const inScene = Boolean(world.scene.getObjectById(obj.id));
      const wPos = obj.getWorldPosition(new THREE.Vector3());
      const dist = wPos.distanceTo(camera.position);
      const box = new THREE.Box3().setFromObject(obj);
      const inFrustum = !box.isEmpty() && frustum.intersectsBox(box);
      const op = (obj as unknown as { material?: { opacity?: number } }).material?.opacity ?? 1;
      const aimPt = wPos.clone().add(new THREE.Vector3(0, 1.0, 0));
      const dir = aimPt.clone().sub(camera.position).normalize();
      inspectRay.set(camera.position, dir);
      inspectRay.far = Math.max(0.2, camera.position.distanceTo(aimPt) - 0.25);
      const hits = inspectRay.intersectObjects(world.scene.children, true).filter(h => {
        let p: THREE.Object3D | null = h.object;
        while (p) {
          if (p === obj) return false;
          p = p.parent;
        }
        return h.object.visible;
      });
      const occluder = hits.length > 0 ? `${hits[0].object.name || hits[0].object.type}@${hits[0].distance.toFixed(2)}m` : 'none';
      lines.push(
        `  ${name}: inScene=${inScene} vis=${ancVis} op=${op} pos=(${wPos.x.toFixed(1)},${wPos.y.toFixed(1)},${wPos.z.toFixed(1)}) dist=${dist.toFixed(2)}m inFrustum=${inFrustum} blockedBy=${occluder}`
      );
    }
    console.log(lines.join('\n'));
    if (debugOverlayEl) debugOverlayEl.textContent = lines.join('\n');
  };

  // Build temporary steaming cocoa tray held out by Sindhu for Memory 2
  const sindhuCocoaGroup = new THREE.Group();
  const trayGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.025, 14);
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.78 });
  sindhuCocoaGroup.add(trackMesh(trayGeo, trayMat));
  const mugGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.1, 12);
  const mugMat = new THREE.MeshStandardMaterial({ color: 0xc93a32, roughness: 0.42 });
  const cocoaGeo = new THREE.CircleGeometry(0.048, 12);
  const cocoaMat = new THREE.MeshStandardMaterial({ color: 0x4b2814, roughness: 0.35 });
  for (const mx of [-0.09, 0.09]) {
    const mug = trackMesh(mugGeo, mugMat);
    mug.position.set(mx, 0.06, 0);
    const top = trackMesh(cocoaGeo, cocoaMat);
    top.rotation.x = -Math.PI / 2;
    top.position.set(mx, 0.112, 0);
    sindhuCocoaGroup.add(mug, top);
  }
  sindhuCocoaGroup.visible = false;
  tempGroup.add(sindhuCocoaGroup);

  // Hold-E skip listener active only during the 3D memory replay
  let skipped = false;
  let holdE = false;
  let holdElapsed = 0;
  const SKIP_HOLD_SEC = 0.85;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'KeyE') holdE = true;
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'KeyE') {
      holdE = false;
      holdElapsed = 0;
      if (skipFill) skipFill.style.width = '0%';
    }
  };
  const onBlur = () => {
    holdE = false;
    holdElapsed = 0;
    if (skipFill) skipFill.style.width = '0%';
  };
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', onBlur);

  const waitMs = (ms: number) =>
    new Promise<void>(resolve => {
      const start = performance.now();
      const step = () => {
        if (isCancelled() || skipped) {
          resolve();
          return;
        }
        syncSubtitleFromAudio();
        if (holdE) {
          holdElapsed += 0.016;
          if (skipFill) skipFill.style.width = `${Math.min(100, (holdElapsed / SKIP_HOLD_SEC) * 100)}%`;
          if (holdElapsed >= SKIP_HOLD_SEC) {
            skipped = true;
            resolve();
            return;
          }
        }
        if (performance.now() - start >= ms) {
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

  const setEyelidsClosed = (closed: boolean) => {
    eyelidTop?.classList.toggle('closed', closed);
    eyelidBot?.classList.toggle('closed', closed);
  };

  try {
    skipHint?.classList.add('visible');
    if (skipFill) skipFill.style.width = '0%';

    // Close eyes (eyelid vignette) & engage muffled warm memory grade
    setEyelidsClosed(true);
    audio.setMemoryMuffle(true);
    await waitMs(memorySeqJson.eyelidFadeMs);
    if (isCancelled() || skipped) return { skipped };

    gradeEl?.classList.add('active');
    // Disable expensive multi-pass bloom during memory clips for butter-smooth 60 FPS (golden grade + key light handle warmth!)
    bloomPass.enabled = false;
    renderer.toneMappingExposure = 1.12;
    const savedFog = world.scene.fog;

    const startPos = new THREE.Vector3();
    const endPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const clipsToPlay = onlyClipId
      ? memorySeqJson.clips.filter(c => c.id === onlyClipId)
      : memorySeqJson.clips;

    for (const clip of clipsToPlay) {
      if (isCancelled() || skipped) break;

      // Setup existing 3D actors for this clip (avoid full-world setWarmth stalls!)
      sindhuCocoaGroup.visible = false;
      world.sindhu.visible = false;
      world.marketProps.hideAllCutsceneProps();

      // Always keep distant Pinewhistle Forest hidden during all 4 memory clips for high FPS!
      world.forest.group.visible = false;

      if (clip.sceneId === 'market') {
        onSyncInteriorFlags(false, false);
        canvasEl.classList.remove('dull');
        bloomPass.enabled = false;
        world.forest.group.visible = false;
        world.arthur.visible = true;
        world.arthur.setOpacity(1);
        world.arthur.position.set(6.3, 0, 57.32);
        world.arthur.rotation.y = 0.45;
        world.arthurNpc.setExpression('sad', 0.05);
        world.shop.visible = true;
        world.shop.setOpacity(1);
        world.shopkeeperNpc.setExpression('warm-smile', 0.05);
        const loaf = world.marketProps.getProp('loaf');
        const soup = world.marketProps.getProp('soup');
        if (loaf) {
          loaf.visible = true;
          loaf.position.set(7.08, 1.06, 57.92);
        }
        if (soup) {
          soup.visible = true;
          soup.position.set(6.88, 1.06, 57.78);
        }
        startPos.set(clip.cameraStart[0], clip.cameraStart[1], clip.cameraStart[2]);
        endPos.set(clip.cameraEnd[0], clip.cameraEnd[1], clip.cameraEnd[2]);
        lookTarget.set(clip.lookAt[0], clip.lookAt[1], clip.lookAt[2]);
        onVisibleActorsChange?.(['Arthur (3D, opacity=1)', 'Shopkeeper (3D, opacity=1)', 'Hot Loaf & Soup']);
      } else if (clip.sceneId === 'cottage') {
        onSyncInteriorFlags(false, true);
        // Clear dull desaturation & fog and keep bloom disabled AFTER syncInteriorEnvironment()
        canvasEl.classList.remove('dull');
        bloomPass.enabled = false;
        renderer.toneMappingExposure = 1.24;
        world.forest.group.visible = false;
        world.scene.fog = null;

        // Warm up the cottage's existing pre-compiled interior lights (fireplace, chandelier, loft, candles, Hero Tree)
        world.cottageModule.setWarmth(1);
        world.kitchenModule.setWarmth(1);
        world.tree.setTreeWarmth(1);
        world.cottageModule.landmark.lights?.forEach(l => {
          l.visible = true;
        });

        // Stage the pre-compiled world.sindhu directly at cottageModule.anchors.sindhuGreeting!
        world.sindhu.visible = true;
        world.sindhu.setOpacity(1);
        world.sindhu.setRole('sindhu-happy');
        world.sindhu.traverse(o => {
          o.frustumCulled = false;
        });
        world.sindhu.position.copy(sindhuSpot);
        world.sindhu.scale.setScalar(1);

        // Clear, unobstructed medium close-up inside the cottage looking straight at Sindhu's face & cocoa tray
        startPos.set(sindhuSpot.x + 0.52, 1.38, sindhuSpot.z - 2.2);
        endPos.set(sindhuSpot.x + 0.24, 1.32, sindhuSpot.z - 1.6);
        lookTarget.set(sindhuSpot.x, 1.12, sindhuSpot.z);
        world.sindhu.facePointXZ(startPos.x, startPos.z, 1);
        world.sindhu.leftArmPivot.rotation.set(-0.74, 0.14, -0.08);
        world.sindhu.rightArmPivot.rotation.set(-0.74, -0.14, 0.08);

        // Place steaming cocoa tray at her outstretched hands (below her smiling face, never blocking her mouth)
        sindhuCocoaGroup.position.set(sindhuSpot.x + 0.08, 0.86, sindhuSpot.z - 0.38);
        sindhuCocoaGroup.visible = true;
        onVisibleActorsChange?.(['Sindhu (3D, joyous smile, opacity=1)', 'Two Hot Chocolates', 'Hero Tree']);
      } else if (clip.sceneId === 'street') {
        onSyncInteriorFlags(false, false);
        canvasEl.classList.remove('dull');
        bloomPass.enabled = false;
        renderer.toneMappingExposure = 1.12;
        world.forest.group.visible = false;
        const center = new THREE.Vector3(0, 0, 57.6);
        const radius = 2.4;
        const visibleNames: string[] = [];
        world.ambientNpcs.forEach((npc, idx) => {
          npc.sprite.visible = true;
          npc.sprite.setOpacity(1);
          const ang = (idx / Math.max(1, world.ambientNpcs.length)) * Math.PI * 2;
          npc.sprite.position.set(center.x + Math.cos(ang) * radius, 0, center.z + Math.sin(ang) * radius);
          npc.sprite.facePointXZ(center.x, center.z, 1);
          visibleNames.push(npc.name);
        });
        startPos.set(clip.cameraStart[0], clip.cameraStart[1], clip.cameraStart[2]);
        endPos.set(clip.cameraEnd[0], clip.cameraEnd[1], clip.cameraEnd[2]);
        lookTarget.set(clip.lookAt[0], clip.lookAt[1], clip.lookAt[2]);
        onVisibleActorsChange?.(visibleNames);
      } else if (clip.sceneId === 'rashia') {
        onSyncInteriorFlags(true, false);
        canvasEl.classList.remove('dull');
        bloomPass.enabled = false;
        world.scene.fog = null;
        world.rashiaHouse.rashia.visible = true;
        world.rashiaHouse.rashia.setOpacity(1);
        world.rashiaHouse.setExpression('small-smile');
        world.murph.setActive(true);
        world.murph.setMood('happy');
        world.murph.triggerHeartBurst();
        startPos.set(clip.cameraStart[0], clip.cameraStart[1], clip.cameraStart[2]);
        endPos.set(clip.cameraEnd[0], clip.cameraEnd[1], clip.cameraEnd[2]);
        lookTarget.set(clip.lookAt[0], clip.lookAt[1], clip.lookAt[2]);
        onVisibleActorsChange?.(['Rashia (3D, small-smile, opacity=1)', 'Murph (3D, happy)']);
      }

      camera.fov = clip.fov;
      camera.updateProjectionMatrix();
      camera.position.copy(startPos);
      camera.lookAt(lookTarget);

      if (clip.sceneId === 'market') {
        inspectActors(clip.id, [{ name: 'Arthur', obj: world.arthur }, { name: 'Shopkeeper', obj: world.shop }]);
      } else if (clip.sceneId === 'cottage') {
        inspectActors(clip.id, [{ name: 'Sindhu', obj: world.sindhu }, { name: 'CocoaTray', obj: sindhuCocoaGroup }, { name: 'HeroTree', obj: world.tree.group }]);
      } else if (clip.sceneId === 'street') {
        inspectActors(clip.id, world.ambientNpcs.slice(0, 3).map(n => ({ name: n.name, obj: n.sprite })));
      } else if (clip.sceneId === 'rashia') {
        inspectActors(clip.id, [{ name: 'Rashia', obj: world.rashiaHouse.rashia }, { name: 'Murph', obj: world.murph }]);
      }

      onCaption(clip.caption);
      setEyelidsClosed(false);

      // Play slow-motion drifting 3D memory clip synced to monologue audio clock (or clip.durationSec fallback)
      const clipStart = performance.now();
      const durationMs = clip.durationSec * 1000;
      const clipStartSec = typeof clip.startSec === 'number' ? clip.startSec : 0;
      const clipEndSec = typeof clip.endSec === 'number' ? clip.endSec : clipStartSec + clip.durationSec;
      const clipSpanSec = Math.max(0.1, clipEndSec - clipStartSec);
      let arthurTurnedHappy = false;

      await new Promise<void>(resolve => {
        const tick = () => {
          if (isCancelled() || skipped) {
            resolve();
            return;
          }
          syncSubtitleFromAudio();
          const now = performance.now();
          const rawT = getAudioTimeSec
            ? Math.max(0, Math.min(1, (getAudioTimeSec() - clipStartSec) / clipSpanSec))
            : Math.min(1, (now - clipStart) / durationMs);
          // Smooth slight slow-motion drift
          const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
          camera.position.lerpVectors(startPos, endPos, eased);
          camera.lookAt(lookTarget);

          if (clip.sceneId === 'market' && !arthurTurnedHappy && rawT >= 0.45) {
            arthurTurnedHappy = true;
            world.arthurNpc.setExpression('happy', 0.35);
            audio.playHandoffChime();
          } else if (clip.sceneId === 'street') {
            // Gentle joyful slow-motion bounce for children/townsfolk in the snow
            const tSec = (now - clipStart) * 0.0022;
            world.ambientNpcs.forEach((npc, idx) => {
              npc.sprite.position.y = Math.abs(Math.sin(tSec * 2.2 + idx * 0.9)) * 0.14;
            });
          } else if (clip.sceneId === 'cottage') {
            const elapsedSec = (now - clipStart) * 0.001;
            sindhuCocoaGroup.position.y = 0.86 + Math.sin(elapsedSec * 2.1) * 0.02;
            world.sindhu.headPivot.rotation.set(-0.04, Math.sin(elapsedSec * 1.1) * 0.06, 0.07);
          }

          if (holdE) {
            holdElapsed += 0.016;
            if (skipFill) skipFill.style.width = `${Math.min(100, (holdElapsed / SKIP_HOLD_SEC) * 100)}%`;
            if (holdElapsed >= SKIP_HOLD_SEC) {
              skipped = true;
              resolve();
              return;
            }
          }

          if (rawT >= 1) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      if (isCancelled() || skipped) break;

      // Eyelid blink between memories (shorter when driven by continuous voiceover so audio never gets cut)
      setEyelidsClosed(true);
      await waitMs(getAudioTimeSec ? 240 : memorySeqJson.eyelidFadeMs);
    }
  } finally {
    removeEventListener('keydown', onKeyDown);
    removeEventListener('keyup', onKeyUp);
    removeEventListener('blur', onBlur);

    skipHint?.classList.remove('visible');
    if (skipFill) skipFill.style.width = '0%';
    gradeEl?.classList.remove('active');
    onCaption('');
    onVisibleActorsChange?.([]);
    debugOverlayEl?.remove();
    audio.setMemoryMuffle(false);

    // Dispose temporary tray props
    world.scene.remove(tempGroup);
    tempGeos.forEach(g => g.dispose());
    tempMats.forEach(m => m.dispose());

    // Restore every 3D actor, prop, camera, viewmodel, warmth & room state exactly
    world.marketProps.hideAllCutsceneProps();
    world.arthur.visible = snap.arthurVisible;
    world.arthur.position.copy(snap.arthurPos);
    world.arthur.rotation.y = snap.arthurRotY;
    world.sindhu.visible = snap.sindhuVisible;
    world.sindhu.setOpacity(snap.sindhuOpacity);
    world.sindhu.position.copy(snap.sindhuPos);
    world.sindhu.rotation.y = snap.sindhuRotY;
    world.sindhu.leftArmPivot.rotation.copy(snap.sindhuLeftArmRot);
    world.sindhu.rightArmPivot.rotation.copy(snap.sindhuRightArmRot);
    world.sindhu.headPivot.rotation.copy(snap.sindhuHeadRot);
    world.setSindhuExpression(null);
    camera.children.forEach((c, i) => {
      c.visible = snap.camChildrenVisible[i] ?? c.visible;
    });
    world.mugs.forEach((m, i) => {
      m.visible = snap.mugsVisible[i] ?? false;
    });
    world.ambientNpcs.forEach((npc, i) => {
      npc.sprite.position.copy(snap.ambientPositions[i]);
      npc.sprite.rotation.y = snap.ambientRotYs[i];
      npc.sprite.visible = snap.ambientVisible[i];
    });
    world.murph.setActive(snap.murphVisible);
    world.murph.position.copy(snap.murphPos);

    onSyncInteriorFlags(true, false);
    world.setWarmth(savedWarmth);
    bloomPass.enabled = snap.bloomEnabled;
    bloomPass.strength = snap.bloomStrength;
    bloomPass.threshold = snap.bloomThreshold;
    bloomPass.radius = snap.bloomRadius;
    renderer.toneMappingExposure = snap.exposure;

    camera.fov = snap.camFov;
    camera.updateProjectionMatrix();
    camera.position.copy(snap.camPos);
    camera.rotation.copy(snap.camRot);

    if (!stitchExitToFade || skipped || isCancelled()) {
      setEyelidsClosed(false);
    }
  }

  return { skipped };
}
