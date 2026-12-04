import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

type Stage =
  | 'loading'
  | 'intro_run'
  | 'running_center'
  | 'idle_howdy'
  | 'throwing'
  | 'choose_hand'
  | 'zoom_hand'
  | 'result';

type HandSide = 'left' | 'right';

export function AdriiBirthday2026() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playAgainRef = useRef<(() => void) | null>(null);
  const startGameRef = useRef<(() => void) | null>(null);

  const [dialogue, setDialogue] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [showYesButton, setShowYesButton] = useState<boolean>(false);
  const [resultStatus, setResultStatus] = useState<'winner' | 'loser' | null>(null);
  const [cursorStyle, setCursorStyle] = useState<'pointer' | 'default'>('pointer');
  const [diamondCount, setDiamondCount] = useState<number>(0);
  const [diamondDelta, setDiamondDelta] = useState<boolean>(false);
  const [lossCount, setLossCount] = useState<number>(0);
  const [lossDelta, setLossDelta] = useState<boolean>(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const getSize = () => ({
      width: container.clientWidth || window.innerWidth || 390,
      height: container.clientHeight || window.innerHeight || 844,
    });

    const { width: initW, height: initH } = getSize();

    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x2a1b3d);
    scene.background = fogColor;
    scene.fog = new THREE.Fog(fogColor, 10, 34);

    const camera = new THREE.PerspectiveCamera(45, initW / initH, 0.01, 100);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(initW, initH);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // PS2 GTA dusk lighting
    const ambientLight = new THREE.AmbientLight(0xffd6b3, 1.05);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xff9e64, 1.9);
    sunLight.position.set(3, 5, 4);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 0.75);
    rimLight.position.set(-3, 3, -3);
    scene.add(rimLight);

    // Responsive camera framing helpers (mobile-first vertical view + desktop support)
    const getRunFraming = (aspect: number) => {
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const tanHalf = Math.tan(fovRad / 2);
      const distV = 2.65 / (2 * tanHalf);
      const distH = 2.05 / (2 * tanHalf * Math.max(aspect, 0.45));
      const dist = Math.max(distV, distH);
      // Character is 0..1.7 (center 0.85). Looking at 1.02 places character slightly below vertical center.
      return {
        pos: new THREE.Vector3(0, 1.12, dist),
        target: new THREE.Vector3(0, 1.02, 0),
      };
    };

    const getUpperBodyFraming = (aspect: number) => {
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const tanHalf = Math.tan(fovRad / 2);
      const distV = 1.48 / (2 * tanHalf);
      const distH = 1.12 / (2 * tanHalf * Math.max(aspect, 0.4));
      const dist = Math.max(distV, distH);
      // Leave headroom above the character's head (~1.7m) for the speech bubble
      const yCenter = aspect < 0.75 ? 1.24 : 1.22;
      return {
        pos: new THREE.Vector3(0, yCenter + 0.02, dist),
        target: new THREE.Vector3(0, yCenter, 0),
      };
    };

    const getHandZoomDistance = (aspect: number) => {
      return aspect < 0.75 ? 0.82 : 0.64;
    };

    const initialFraming = getRunFraming(initW / initH);
    camera.position.copy(initialFraming.pos);
    const currentLookAt = initialFraming.target.clone();
    const desiredLookAt = initialFraming.target.clone();
    const desiredCamPos = initialFraming.pos.clone();
    camera.lookAt(currentLookAt);

    // Procedural radial glow texture for PS2 GTA pickup-style pulsing coronas
    const createGlowTexture = (innerColor: string, midColor: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
        grad.addColorStop(0, innerColor);
        grad.addColorStop(0.35, midColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
      }
      const tex = new THREE.CanvasTexture(canvas);
      return tex;
    };

    const goldGlowTex = createGlowTexture(
      'rgba(255, 250, 205, 1)',
      'rgba(251, 191, 36, 0.78)'
    );
    const blueGlowTex = createGlowTexture('rgba(224, 242, 254, 0.9)', 'rgba(56, 189, 248, 0.5)');
    const redGlowTex = createGlowTexture('rgba(254, 226, 226, 0.9)', 'rgba(239, 68, 68, 0.5)');

    // PS2 GTA street environment aligned along the 45-degree run axis (-Math.PI / 4)
    const envGroup = new THREE.Group();
    envGroup.rotation.y = -Math.PI / 4;
    scene.add(envGroup);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
      disposableGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T) => {
      disposableMats.push(m);
      return m;
    };

    // Dusk horizon sun disc
    const sunGeo = trackGeo(new THREE.CircleGeometry(4.5, 16));
    const sunMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xf97316, fog: false, transparent: true, opacity: 0.75 })
    );
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(0, 4.2, -32);
    envGroup.add(sunMesh);

    // Asphalt road + sidewalks
    const roadGeo = trackGeo(new THREE.PlaneGeometry(5.6, 80));
    const roadMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x22222a }));
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = -0.005;
    envGroup.add(road);

    const sidewalkGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.12, 80));
    const sidewalkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x4b4858 }));
    const leftSidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    leftSidewalk.position.set(-4.4, 0.04, 0);
    const rightSidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    rightSidewalk.position.set(4.4, 0.04, 0);
    envGroup.add(leftSidewalk, rightSidewalk);

    // Scrolling street props (dashed road lines, buildings, streetlamps)
    const scrollItems: THREE.Object3D[] = [];
    const scrollSpan = 48;
    const halfSpan = scrollSpan / 2;

    const dashGeo = trackGeo(new THREE.PlaneGeometry(0.18, 1.5));
    const dashMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    for (let z = -halfSpan; z < halfSpan; z += 4) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.004, z);
      envGroup.add(dash);
      scrollItems.push(dash);
    }

    const buildingColors = [0x312e4a, 0x3d2c4d, 0x2b3347, 0x472d3f];
    const windowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 3.6, 6));
    const poleMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x1f2937 }));
    const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.35, 0.1, 0.18));
    const lampHeadMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));

    for (let i = 0; i < 8; i++) {
      const zPos = -halfSpan + i * 6;
      for (const side of [-1, 1]) {
        const bGroup = new THREE.Group();
        const bHeight = 4.5 + ((i * 1.7 + (side > 0 ? 2 : 0)) % 5);
        const bWidth = 3.2;
        const bDepth = 4.2;
        const bGeo = trackGeo(new THREE.BoxGeometry(bWidth, bHeight, bDepth));
        const bMat = trackMat(
          new THREE.MeshLambertMaterial({
            color: buildingColors[(i + (side > 0 ? 1 : 0)) % buildingColors.length],
          })
        );
        const bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.position.y = bHeight / 2;
        bGroup.add(bMesh);

        // Simple PS2-style lit window strips facing the street
        const winGeo = trackGeo(new THREE.PlaneGeometry(0.45, 0.6));
        for (let wy = 1.4; wy < bHeight - 0.8; wy += 1.3) {
          for (const wz of [-1.0, 1.0]) {
            const win = new THREE.Mesh(winGeo, windowMat);
            win.position.set(-side * (bWidth / 2 + 0.01), wy, wz);
            win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
            bGroup.add(win);
          }
        }

        bGroup.position.set(side * 6.4, 0, zPos);
        envGroup.add(bGroup);
        scrollItems.push(bGroup);

        // Streetlamp on sidewalk edge
        if (i % 2 === 0) {
          const lamp = new THREE.Group();
          const pole = new THREE.Mesh(poleGeo, poleMat);
          pole.position.y = 1.8;
          const head = new THREE.Mesh(lampHeadGeo, lampHeadMat);
          head.position.set(-side * 0.2, 3.6, 0);
          lamp.add(pole, head);
          lamp.position.set(side * 3.1, 0, zPos);
          envGroup.add(lamp);
          scrollItems.push(lamp);
        }
      }
    }

    // Intense gold pulsing hand glows (emanating from the palms)
    const createHandGlow = () => {
      const group = new THREE.Group();
      const spriteMat = trackMat(
        new THREE.SpriteMaterial({
          map: goldGlowTex,
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(0.4, 0.4, 1);
      group.add(sprite);

      const coreMat = trackMat(
        new THREE.SpriteMaterial({
          map: goldGlowTex,
          color: 0xfef08a,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const core = new THREE.Sprite(coreMat);
      core.scale.set(0.2, 0.2, 1);
      group.add(core);

      const light = new THREE.PointLight(0xfbbf24, 1.5, 1.2);
      group.add(light);

      group.visible = false;
      return { group, sprite, spriteMat, core, coreMat, light };
    };

    const leftHandGlow = createHandGlow();
    const rightHandGlow = createHandGlow();
    scene.add(leftHandGlow.group, rightHandGlow.group);

    // 3D Diamond + pulsing blue PS2 GTA glow
    const createDiamond = () => {
      const group = new THREE.Group();
      const mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0284c7,
          emissiveIntensity: 0.55,
          metalness: 0.25,
          roughness: 0.08,
          flatShading: true,
        })
      );

      const crownGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.056, 0.024, 8));
      const crown = new THREE.Mesh(crownGeo, mat);
      crown.position.y = 0.012;
      group.add(crown);

      const pavilionGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.001, 0.064, 8));
      const pavilion = new THREE.Mesh(pavilionGeo, mat);
      pavilion.position.y = -0.032;
      group.add(pavilion);

      const glowMat = trackMat(
        new THREE.SpriteMaterial({
          map: blueGlowTex,
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.scale.set(0.32, 0.32, 1);
      group.add(glowSprite);

      const sparkleLight = new THREE.PointLight(0x38bdf8, 1.6, 1.8);
      group.add(sparkleLight);

      group.visible = false;
      return { group, glowSprite, glowMat, sparkleLight };
    };

    const diamondObj = createDiamond();
    scene.add(diamondObj.group);

    // 3D Red L (PS2 GTA style) + pulsing red glow
    const createRedL = () => {
      const group = new THREE.Group();
      const mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0x991b1b,
          emissiveIntensity: 0.55,
          metalness: 0.15,
          roughness: 0.25,
          flatShading: true,
        })
      );

      const vertGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.11, 0.032));
      const vertBar = new THREE.Mesh(vertGeo, mat);
      vertBar.position.set(-0.022, 0.006, 0);
      group.add(vertBar);

      const horizGeo = trackGeo(new THREE.BoxGeometry(0.076, 0.032, 0.032));
      const horizBar = new THREE.Mesh(horizGeo, mat);
      horizBar.position.set(0.0, -0.033, 0);
      group.add(horizBar);

      const glowMat = trackMat(
        new THREE.SpriteMaterial({
          map: redGlowTex,
          color: 0xef4444,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.scale.set(0.32, 0.32, 1);
      group.add(glowSprite);

      const redLight = new THREE.PointLight(0xef4444, 1.5, 1.8);
      group.add(redLight);

      group.visible = false;
      return { group, glowSprite, glowMat, redLight };
    };

    const redLObj = createRedL();
    scene.add(redLObj.group);

    // Invisible generous hitboxes for left & right hands (synced to bone world positions)
    const hitboxGeo = trackGeo(new THREE.SphereGeometry(0.18, 12, 12));
    const hitboxMat = trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const leftHitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
    const rightHitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
    leftHitbox.userData.hand = 'left' as HandSide;
    rightHitbox.userData.hand = 'right' as HandSide;
    leftHitbox.visible = false;
    rightHitbox.visible = false;
    scene.add(leftHitbox, rightHitbox);

    const loader = new FBXLoader();
    let characterRoot: THREE.Group | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let fastRunAction: THREE.AnimationAction | null = null;
    let idleAction: THREE.AnimationAction | null = null;
    let mainAction: THREE.AnimationAction | null = null;
    let tailAction: THREE.AnimationAction | null = null;
    let stompAction: THREE.AnimationAction | null = null;
    let tauntAction: THREE.AnimationAction | null = null;

    let rawFastRunClip: THREE.AnimationClip | null = null;
    let rawAnimClip: THREE.AnimationClip | null = null;
    let rawStompClip: THREE.AnimationClip | null = null;
    let rawTauntClip: THREE.AnimationClip | null = null;

    const chestAudio = new Audio('/zelda_chest.mp3');
    chestAudio.preload = 'auto';
    const tromboneAudio = new Audio('/sad_trombone.mp3');
    tromboneAudio.preload = 'auto';

    let leftHandBone: THREE.Object3D | null = null;
    let rightHandBone: THREE.Object3D | null = null;
    let leftPalmBone: THREE.Object3D | null = null;
    let rightPalmBone: THREE.Object3D | null = null;

    let stage: Stage = 'loading';
    let pendingThrow = false;
    let runElapsed = 0;
    const runDuration = 1.35;
    let runStartPos = new THREE.Vector3(3.2, 0, -3.2);
    let targetCharRotY = -Math.PI / 4;
    let streetScrollSpeed = 0;

    let selectedHand: HandSide | null = null;
    let wonDiamond = false;
    let revealLocked = false;
    let revealPhase = 0;
    let diamondAnimElapsed = 0;
    const diamondOrigin = new THREE.Vector3();

    let howdyTimer: number | null = null;
    let revealTimer: number | null = null;
    let postRevealTimer: number | null = null;
    let deltaTimer: number | null = null;
    let audioFallbackTimer: number | null = null;
    let frameId: number | null = null;
    let disposed = false;

    const totalAssets = 7; // 5 FBX models + 2 audio files
    const loadedAssets = new Set<string>();
    let allAssetsReady = false;

    const markAssetLoaded = (key: string) => {
      if (disposed || loadedAssets.has(key)) return;
      loadedAssets.add(key);
      setLoadProgress(Math.round((loadedAssets.size / totalAssets) * 100));
      if (loadedAssets.size >= totalAssets && !allAssetsReady) {
        allAssetsReady = true;
        setIsLoaded(true);
        tryStartIntroRun();
      }
    };

    const trackAudioLoad = (audio: HTMLAudioElement, key: string) => {
      if (audio.readyState >= 2) {
        markAssetLoaded(key);
        return;
      }
      const onReady = () => {
        audio.removeEventListener('canplaythrough', onReady);
        audio.removeEventListener('loadeddata', onReady);
        audio.removeEventListener('error', onReady);
        markAssetLoaded(key);
      };
      audio.addEventListener('canplaythrough', onReady);
      audio.addEventListener('loadeddata', onReady);
      audio.addEventListener('error', onReady);
      audio.load();
    };

    trackAudioLoad(chestAudio, 'audio_chest');
    trackAudioLoad(tromboneAudio, 'audio_trombone');

    // Mobile browsers sometimes defer audio preload until user gesture; never stall past 2.5s
    audioFallbackTimer = window.setTimeout(() => {
      markAssetLoaded('audio_chest');
      markAssetLoaded('audio_trombone');
    }, 2500);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const tmpVec = new THREE.Vector3();
    const tmpVec2 = new THREE.Vector3();

    const toRotationOnlyClip = (clip: THREE.AnimationClip) => {
      const rotationOnlyTracks = clip.tracks.filter(
        (track) => !track.name.endsWith('.position')
      );
      return rotationOnlyTracks.length > 0
        ? new THREE.AnimationClip(clip.name, clip.duration, rotationOnlyTracks)
        : clip;
    };

    const normalizeCharacterScale = (obj: THREE.Object3D, targetHeight = 1.7) => {
      obj.scale.setScalar(1);
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      if (size.y > 0) {
        const factor = targetHeight / size.y;
        obj.scale.setScalar(factor);
        obj.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(obj);
        const center = scaledBox.getCenter(new THREE.Vector3());
        obj.position.x -= center.x;
        obj.position.y -= scaledBox.min.y;
        obj.position.z -= center.z;
      }
    };

    const findHandBone = (root: THREE.Object3D, side: HandSide): THREE.Object3D | null => {
      const preferred =
        side === 'left' ? ['LeftHandMiddle1', 'LeftHand'] : ['RightHandMiddle1', 'RightHand'];
      for (const name of preferred) {
        const found = root.getObjectByName(name);
        if (found) return found;
      }
      let fallback: THREE.Object3D | null = null;
      const pattern = side === 'left' ? /left.*hand/i : /right.*hand/i;
      root.traverse((child) => {
        if (!fallback && pattern.test(child.name)) {
          fallback = child;
        }
      });
      return fallback;
    };

    const tryStartIntroRun = () => {
      if (!allAssetsReady || !characterRoot || !mixer || !rawFastRunClip || stage !== 'loading') return;

      const runClip = toRotationOnlyClip(rawFastRunClip);
      fastRunAction = mixer.clipAction(runClip);
      fastRunAction.setLoop(THREE.LoopRepeat, Infinity);
      fastRunAction.play();

      const { width, height } = getSize();
      const aspect = width / height;
      const runFraming = getRunFraming(aspect);
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const halfW = Math.tan(fovRad / 2) * aspect * runFraming.pos.z;
      const startOffset = Math.max(2.6, halfW + 1.3);

      runStartPos.set(startOffset, 0, -startOffset);
      characterRoot.position.copy(runStartPos);
      targetCharRotY = -Math.PI / 4;
      characterRoot.rotation.y = targetCharRotY;

      runElapsed = 0;
      stage = 'intro_run';
    };

    const setupThrowActions = () => {
      if (!characterRoot || !mixer || !rawAnimClip || mainAction) return;

      const baseClip = toRotationOnlyClip(rawAnimClip);
      mainAction = mixer.clipAction(baseClip);
      mainAction.setLoop(THREE.LoopOnce, 1);
      mainAction.clampWhenFinished = true;

      const tailWindow = 1.0;
      const fps = 30;
      const tailClip =
        baseClip.duration > tailWindow
          ? THREE.AnimationUtils.subclip(
              baseClip,
              `${baseClip.name}_last1s`,
              Math.round((baseClip.duration - tailWindow) * fps),
              Math.round(baseClip.duration * fps),
              fps
            )
          : baseClip;

      tailAction = mixer.clipAction(tailClip);
      tailAction.setLoop(THREE.LoopPingPong, Infinity);
      tailAction.clampWhenFinished = false;

      if (pendingThrow) {
        pendingThrow = false;
        triggerThrow();
      }
    };

    const triggerThrow = () => {
      if (!mainAction) {
        pendingThrow = true;
        return;
      }
      stage = 'throwing';
      setDialogue(null);
      setShowYesButton(false);
      setResultStatus(null);
      setCursorStyle('default');

      mainAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (idleAction && idleAction.isRunning()) {
        idleAction.crossFadeTo(mainAction, 0.35, true);
      }
    };

    const getHandWorldPos = (side: HandSide, out: THREE.Vector3) => {
      const wrist = side === 'left' ? leftHandBone : rightHandBone;
      const finger = side === 'left' ? leftPalmBone : rightPalmBone;
      if (wrist && finger) {
        wrist.getWorldPosition(out);
        finger.getWorldPosition(tmpVec2);
        out.lerp(tmpVec2, 0.45);
        return true;
      }
      if (wrist) {
        wrist.getWorldPosition(out);
        return true;
      }
      return false;
    };

    const enableHandChoice = () => {
      if (stage === 'choose_hand') return;
      stage = 'choose_hand';
      leftHitbox.visible = true;
      rightHitbox.visible = true;
      leftHandGlow.group.visible = true;
      rightHandGlow.group.visible = true;
    };

    const setupExtraActions = () => {
      if (!characterRoot || !mixer) return;
      if (rawStompClip && !stompAction) {
        stompAction = mixer.clipAction(toRotationOnlyClip(rawStompClip));
        stompAction.setLoop(THREE.LoopOnce, 1);
        stompAction.clampWhenFinished = true;
      }
      if (rawTauntClip && !tauntAction) {
        tauntAction = mixer.clipAction(toRotationOnlyClip(rawTauntClip));
        tauntAction.setLoop(THREE.LoopOnce, 1);
        tauntAction.clampWhenFinished = true;
      }
    };

    const handleFinished = (e: { action: THREE.AnimationAction }) => {
      if (mainAction && e.action === mainAction && tailAction) {
        mainAction.stop();
        tailAction.reset().setLoop(THREE.LoopPingPong, Infinity).play();
        if (stage === 'throwing') {
          enableHandChoice();
        }
        return;
      }
      if (
        ((stompAction && e.action === stompAction) ||
          (tauntAction && e.action === tauntAction)) &&
        idleAction &&
        stage === 'result'
      ) {
        e.action.stop();
        idleAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      }
    };

    startGameRef.current = () => {
      if (disposed || stage !== 'idle_howdy') return;
      if (howdyTimer !== null) {
        window.clearTimeout(howdyTimer);
        howdyTimer = null;
      }
      triggerThrow();
    };

    playAgainRef.current = () => {
      if (disposed || !idleAction) return;
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
        revealTimer = null;
      }
      if (postRevealTimer !== null) {
        window.clearTimeout(postRevealTimer);
        postRevealTimer = null;
      }
      chestAudio.pause();
      chestAudio.currentTime = 0;
      tromboneAudio.pause();
      tromboneAudio.currentTime = 0;
      setDialogue(null);
      setShowYesButton(false);
      setResultStatus(null);
      setCursorStyle('pointer');
      diamondObj.group.visible = false;
      redLObj.group.visible = false;
      leftHitbox.visible = false;
      rightHitbox.visible = false;
      leftHandGlow.group.visible = false;
      rightHandGlow.group.visible = false;
      selectedHand = null;
      revealLocked = false;

      stage = 'idle_howdy';
      targetCharRotY = 0;

      idleAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (tailAction && tailAction.isRunning()) {
        tailAction.crossFadeTo(idleAction, 0.35, true);
      } else if (stompAction && stompAction.isRunning()) {
        stompAction.crossFadeTo(idleAction, 0.35, true);
      } else if (tauntAction && tauntAction.isRunning()) {
        tauntAction.crossFadeTo(idleAction, 0.35, true);
      }

      const { width, height } = getSize();
      const upper = getUpperBodyFraming(width / height);
      desiredCamPos.copy(upper.pos);
      desiredLookAt.copy(upper.target);
    };

    loader.load(
      '/character.fbx',
      (fbx) => {
        if (disposed) return;
        characterRoot = new THREE.Group();
        normalizeCharacterScale(fbx, 1.7);
        characterRoot.add(fbx);
        scene.add(characterRoot);

        leftHandBone = findHandBone(fbx, 'left');
        rightHandBone = findHandBone(fbx, 'right');
        leftPalmBone = fbx.getObjectByName('LeftHandIndex1') ?? null;
        rightPalmBone = fbx.getObjectByName('RightHandIndex1') ?? null;

        mixer = new THREE.AnimationMixer(fbx);
        mixer.addEventListener('finished', handleFinished);

        if (fbx.animations?.length) {
          const charClip = toRotationOnlyClip(fbx.animations[0]);
          idleAction = mixer.clipAction(charClip);
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
        }

        tryStartIntroRun();
        setupThrowActions();
        setupExtraActions();
        markAssetLoaded('fbx_character');
      },
      undefined,
      (err) => {
        console.error('Error loading /character.fbx:', err);
        markAssetLoaded('fbx_character');
      }
    );

    loader.load(
      '/fast_run.fbx',
      (runFbx) => {
        if (disposed) return;
        if (runFbx.animations?.length) {
          rawFastRunClip = runFbx.animations[0];
          tryStartIntroRun();
        }
        markAssetLoaded('fbx_fast_run');
      },
      undefined,
      (err) => {
        console.error('Error loading /fast_run.fbx:', err);
        markAssetLoaded('fbx_fast_run');
      }
    );

    loader.load(
      '/animation.fbx',
      (animFbx) => {
        if (disposed) return;
        if (animFbx.animations?.length) {
          rawAnimClip = animFbx.animations[0];
          setupThrowActions();
        }
        markAssetLoaded('fbx_animation');
      },
      undefined,
      (err) => {
        console.error('Error loading /animation.fbx:', err);
        markAssetLoaded('fbx_animation');
      }
    );

    loader.load(
      '/stomp.fbx',
      (stompFbx) => {
        if (disposed) return;
        if (stompFbx.animations?.length) {
          rawStompClip = stompFbx.animations[0];
          setupExtraActions();
        }
        markAssetLoaded('fbx_stomp');
      },
      undefined,
      (err) => {
        console.error('Error loading /stomp.fbx:', err);
        markAssetLoaded('fbx_stomp');
      }
    );

    loader.load(
      '/taunt.fbx',
      (tauntFbx) => {
        if (disposed) return;
        if (tauntFbx.animations?.length) {
          rawTauntClip = tauntFbx.animations[0];
          setupExtraActions();
        }
        markAssetLoaded('fbx_taunt');
      },
      undefined,
      (err) => {
        console.error('Error loading /taunt.fbx:', err);
        markAssetLoaded('fbx_taunt');
      }
    );

    const getHitHand = (clientX: number, clientY: number): HandSide | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects([leftHitbox, rightHitbox], false);
      if (hits.length > 0) {
        return hits[0].object.userData.hand as HandSide;
      }
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (stage !== 'choose_hand') return;
      const hit = getHitHand(e.clientX, e.clientY);
      setCursorStyle(hit ? 'pointer' : 'default');
    };

    const handleClick = (e: MouseEvent) => {
      if (stage === 'intro_run' || stage === 'running_center') {
        if (!characterRoot || !idleAction) return;
        stage = 'idle_howdy';
        targetCharRotY = 0;

        idleAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        if (fastRunAction && fastRunAction.isRunning()) {
          fastRunAction.crossFadeTo(idleAction, 0.45, true);
        }

        const { width, height } = getSize();
        const upper = getUpperBodyFraming(width / height);
        desiredCamPos.copy(upper.pos);
        desiredLookAt.copy(upper.target);

        if (howdyTimer !== null) window.clearTimeout(howdyTimer);
        howdyTimer = window.setTimeout(() => {
          if (!disposed && stage === 'idle_howdy') {
            setDialogue('Want to play a game?');
            setShowYesButton(true);
          }
        }, 500);
        return;
      }

      if (stage === 'idle_howdy') {
        // After "Play Again", there is no "Yes" button, so clicking screen starts throwing
        if (!showYesButton) {
          startGameRef.current?.();
        }
        return;
      }

      if (stage === 'zoom_hand' && revealLocked) {
        finishZoomToResult();
        return;
      }

      if (stage === 'choose_hand') {
        const hit = getHitHand(e.clientX, e.clientY);
        if (!hit) return;

        selectedHand = hit;
        wonDiamond = Math.random() < 0.5;
        revealLocked = false;
        revealPhase = 0;
        stage = 'zoom_hand';
        leftHitbox.visible = false;
        rightHitbox.visible = false;
        leftHandGlow.group.visible = false;
        rightHandGlow.group.visible = false;
        setCursorStyle('default');

        if (!getHandWorldPos(selectedHand, diamondOrigin)) {
          diamondOrigin.set(selectedHand === 'left' ? 0.3 : -0.3, 1.0, 0.3);
        }

        diamondAnimElapsed = 0;
        diamondObj.group.position.copy(diamondOrigin);
        diamondObj.group.scale.setScalar(0.001);
        diamondObj.group.rotation.set(0, 0, 0);
        diamondObj.group.visible = true;

        redLObj.group.position.copy(diamondOrigin);
        redLObj.group.scale.setScalar(0.001);
        redLObj.group.rotation.set(0, 0, 0);
        redLObj.group.visible = false;

        chestAudio.currentTime = 1.0;
        chestAudio.play().catch(() => {});

        if (revealTimer !== null) window.clearTimeout(revealTimer);
        if (postRevealTimer !== null) window.clearTimeout(postRevealTimer);

        // After 7s of alternating suspense, lock onto Diamond (win) or Red L (lose)
        revealTimer = window.setTimeout(() => {
          if (disposed || stage !== 'zoom_hand') return;
          revealLocked = true;
          diamondObj.group.visible = wonDiamond;
          redLObj.group.visible = !wonDiamond;

          if (wonDiamond) {
            setDiamondCount((c) => c + 1);
            setDiamondDelta(true);
            if (deltaTimer !== null) window.clearTimeout(deltaTimer);
            deltaTimer = window.setTimeout(() => {
              if (!disposed) setDiamondDelta(false);
            }, 1600);
          } else {
            chestAudio.pause();
            chestAudio.currentTime = 0;
            tromboneAudio.currentTime = 0;
            tromboneAudio.play().catch(() => {});
            setLossCount((c) => c + 1);
            setLossDelta(true);
            if (deltaTimer !== null) window.clearTimeout(deltaTimer);
            deltaTimer = window.setTimeout(() => {
              if (!disposed) setLossDelta(false);
            }, 1600);
          }

          // Stay spinning until screen click or 5 seconds pass
          postRevealTimer = window.setTimeout(() => {
            finishZoomToResult();
          }, 5000);
        }, 7000);
      }
    };

    const finishZoomToResult = () => {
      if (disposed || stage !== 'zoom_hand') return;
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
        revealTimer = null;
      }
      if (postRevealTimer !== null) {
        window.clearTimeout(postRevealTimer);
        postRevealTimer = null;
      }
      stage = 'result';
      revealLocked = false;
      diamondObj.group.visible = false;
      redLObj.group.visible = false;
      chestAudio.pause();
      chestAudio.currentTime = 0;
      tromboneAudio.pause();
      tromboneAudio.currentTime = 0;

      const { width, height } = getSize();
      const upper = getUpperBodyFraming(width / height);
      desiredCamPos.copy(upper.pos);
      desiredLookAt.copy(upper.target);

      if (wonDiamond) {
        if (stompAction) {
          stompAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
          if (tailAction && tailAction.isRunning()) {
            tailAction.crossFadeTo(stompAction, 0.25, true);
          }
        }
        setResultStatus('winner');
        setDialogue('yeah you must have cheated. Double or nothing?');
      } else {
        if (tauntAction) {
          tauntAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
          if (tailAction && tailAction.isRunning()) {
            tailAction.crossFadeTo(tauntAction, 0.25, true);
          }
        }
        setResultStatus('loser');
        setDialogue('You suck! Want to play again?');
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('click', handleClick);

    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed) return;
      frameId = requestAnimationFrame(animate);

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      if (mixer) {
        mixer.update(delta);
      }

      // Allow clicking hands 1.0s before throwing animation finishes
      if (stage === 'throwing' && mainAction) {
        const clipDur = mainAction.getClip().duration;
        if (clipDur > 0 && mainAction.time >= Math.max(0, clipDur - 1.0)) {
          enableHandChoice();
        }
      }

      // Scroll PS2 GTA street at full speed during run-in and center run
      if (stage === 'intro_run' || stage === 'running_center') {
        streetScrollSpeed = 7.5;
      } else {
        streetScrollSpeed += (0 - streetScrollSpeed) * Math.min(1, delta * 5);
      }
      if (streetScrollSpeed > 0.02) {
        for (const item of scrollItems) {
          item.position.z -= streetScrollSpeed * delta;
          if (item.position.z < -halfSpan) {
            item.position.z += scrollSpan;
          }
        }
      }

      if (characterRoot) {
        if (stage === 'intro_run') {
          runElapsed += delta;
          const t = Math.min(runElapsed / runDuration, 1);
          const eased = 1 - Math.pow(1 - t, 3);
          characterRoot.position.lerpVectors(runStartPos, new THREE.Vector3(0, 0, 0), eased);
          if (t >= 1) {
            characterRoot.position.set(0, 0, 0);
            stage = 'running_center';
            streetScrollSpeed = 7.5;
          }
        } else if (stage !== 'loading') {
          characterRoot.position.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, delta * 8));
          const rotDiff = targetCharRotY - characterRoot.rotation.y;
          characterRoot.rotation.y += rotDiff * Math.min(1, delta * 7);
        }

        // Sync hand hitboxes and subtle gold glows to palm centers
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
        if (getHandWorldPos('left', tmpVec)) {
          leftHitbox.position.copy(tmpVec);
          leftHandGlow.group.position.copy(tmpVec);
        }
        if (getHandWorldPos('right', tmpVec)) {
          rightHitbox.position.copy(tmpVec);
          rightHandGlow.group.position.copy(tmpVec);
        }

        if (stage === 'choose_hand') {
          const glowScale = 0.36 + pulse * 0.16;
          const coreScale = 0.18 + pulse * 0.08;
          const glowOpacity = 0.65 + pulse * 0.35;
          for (const g of [leftHandGlow, rightHandGlow]) {
            g.sprite.scale.set(glowScale, glowScale, 1);
            g.spriteMat.opacity = glowOpacity;
            g.core.scale.set(coreScale, coreScale, 1);
            g.coreMat.opacity = 0.8 + pulse * 0.2;
            g.light.intensity = 1.0 + pulse * 1.4;
          }
        }
      }

      // Track selected hand during zoom_hand & animate alternating Diamond / Red L
      if (stage === 'zoom_hand' && selectedHand) {
        if (!getHandWorldPos(selectedHand, tmpVec)) {
          tmpVec.copy(diamondOrigin);
        }

        const { width, height } = getSize();
        const zoomDist = getHandZoomDistance(width / height);
        const yOffset = 0.07;

        desiredLookAt.set(tmpVec.x, tmpVec.y + yOffset, tmpVec.z);
        desiredCamPos.set(tmpVec.x, tmpVec.y + yOffset + 0.04, tmpVec.z + zoomDist);

        diamondAnimElapsed += delta;
        const emergeT = Math.min(diamondAnimElapsed / 7.0, 1);
        // Slow gradual growth & rise over 7s
        const slowGrow = Math.pow(emergeT, 1.45);
        const itemPosX = tmpVec.x;
        const itemPosY = tmpVec.y + 0.17 * slowGrow;
        const itemPosZ = tmpVec.z + 0.04 * slowGrow;
        const itemScale = Math.max(0.001, slowGrow);

        if (!revealLocked) {
          // Fast alternation at start (12 Hz), moderately slowing down (4.5 Hz) toward 7s
          const freq = THREE.MathUtils.lerp(12.0, 4.5, emergeT);
          revealPhase += delta * freq;
          const showDiamondNow = Math.floor(revealPhase) % 2 === 0;
          diamondObj.group.visible = showDiamondNow;
          redLObj.group.visible = !showDiamondNow;
        } else {
          diamondObj.group.visible = wonDiamond;
          redLObj.group.visible = !wonDiamond;
        }

        const itemPulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
        const glowScale = (0.28 + itemPulse * 0.14) * Math.max(0.25, itemScale);
        const itemGlowOpacity = revealLocked ? 0.55 + itemPulse * 0.4 : 0.08 + itemPulse * 0.07;
        const itemLightIntensity = revealLocked ? 1.2 + itemPulse * 1.1 : 0.25 + itemPulse * 0.2;

        diamondObj.group.position.set(itemPosX, itemPosY, itemPosZ);
        diamondObj.group.scale.setScalar(itemScale);
        diamondObj.group.rotation.y += delta * 1.6;
        diamondObj.glowSprite.scale.set(glowScale, glowScale, 1);
        diamondObj.glowMat.opacity = itemGlowOpacity;
        diamondObj.sparkleLight.intensity = itemLightIntensity;

        redLObj.group.position.set(itemPosX, itemPosY, itemPosZ);
        redLObj.group.scale.setScalar(itemScale);
        redLObj.group.rotation.y += delta * 1.6;
        redLObj.glowSprite.scale.set(glowScale, glowScale, 1);
        redLObj.glowMat.opacity = itemGlowOpacity;
        redLObj.redLight.intensity = itemLightIntensity;
      }

      // Smooth camera interpolation
      const camLerp = Math.min(1, delta * 6.5);
      camera.position.lerp(desiredCamPos, camLerp);
      currentLookAt.lerp(desiredLookAt, camLerp);
      camera.lookAt(currentLookAt);

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const { width: w, height: h } = getSize();
      const aspect = w / h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);

      if (stage === 'loading' || stage === 'intro_run' || stage === 'running_center') {
        const framing = getRunFraming(aspect);
        desiredCamPos.copy(framing.pos);
        desiredLookAt.copy(framing.target);
      } else if (
        stage === 'idle_howdy' ||
        stage === 'throwing' ||
        stage === 'choose_hand' ||
        stage === 'result'
      ) {
        const framing = getUpperBodyFraming(aspect);
        desiredCamPos.copy(framing.pos);
        desiredLookAt.copy(framing.target);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      playAgainRef.current = null;
      startGameRef.current = null;
      if (howdyTimer !== null) window.clearTimeout(howdyTimer);
      if (revealTimer !== null) window.clearTimeout(revealTimer);
      if (postRevealTimer !== null) window.clearTimeout(postRevealTimer);
      if (deltaTimer !== null) window.clearTimeout(deltaTimer);
      if (audioFallbackTimer !== null) window.clearTimeout(audioFallbackTimer);
      chestAudio.pause();
      tromboneAudio.pause();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('click', handleClick);
      window.removeEventListener('resize', handleResize);
      if (mixer) {
        mixer.removeEventListener('finished', handleFinished);
      }
      if (frameId !== null) cancelAnimationFrame(frameId);
      goldGlowTex.dispose();
      blueGlowTex.dispose();
      redGlowTex.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100dvh',
        overflow: 'hidden',
        backgroundColor: '#2a1b3d',
        touchAction: 'manipulation',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        cursor: cursorStyle,
      }}
    >
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Oswald:wght@600;700&display=swap');`}</style>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {!isLoaded && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            background: 'linear-gradient(180deg, #160f24 0%, #2a1b3d 60%, #1c1427 100%)',
            padding: '24px',
          }}
        >
          <div
            style={{
              fontFamily: "'Oswald', 'Arial Black', Impact, sans-serif",
              fontSize: 'clamp(1.75rem, 7vw, 2.5rem)',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#f59e0b',
              textShadow: '3px 3px 0 #000, -2px -2px 0 #000',
            }}
          >
            Loading...
          </div>

          <div
            style={{
              width: 'min(78vw, 320px)',
              height: '20px',
              backgroundColor: 'rgba(0, 0, 0, 0.85)',
              border: '3px solid #000000',
              outline: '2px solid #f59e0b',
              boxShadow: '4px 4px 0px #000000',
              padding: '2px',
            }}
          >
            <div
              style={{
                width: `${loadProgress}%`,
                height: '100%',
                backgroundColor: '#f59e0b',
                transition: 'width 0.18s ease-out',
              }}
            />
          </div>

          <div
            style={{
              fontFamily: "'Oswald', 'Arial Narrow', Impact, sans-serif",
              fontSize: 'clamp(1rem, 4vw, 1.2rem)',
              fontWeight: 600,
              color: '#f5f5f5',
              letterSpacing: '0.06em',
              textShadow: '2px 2px 0 #000',
            }}
          >
            {loadProgress}%
          </div>
        </div>
      )}

      {/* GTA IV-style Diamond Counter (Top Left) */}
      <div
        style={{
          position: 'absolute',
          top: 'max(14px, env(safe-area-inset-top, 14px))',
          left: 'max(16px, env(safe-area-inset-left, 16px))',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: '4px',
          pointerEvents: 'none',
          fontFamily: "'Oswald', 'Arial Narrow', Impact, sans-serif",
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: '#76c476',
            fontSize: 'clamp(1.65rem, 6vw, 2.25rem)',
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: '0.03em',
            textShadow:
              '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 3px 6px rgba(0,0,0,0.6)',
          }}
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            style={{
              filter: 'drop-shadow(2px 2px 0px #000) drop-shadow(-1px -1px 0px #000)',
              flexShrink: 0,
            }}
          >
            <polygon
              points="6,3 18,3 22,9 12,21 2,9"
              fill="#7dd3fc"
              stroke="#000000"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <polyline
              points="2,9 22,9"
              stroke="#e0f2fe"
              strokeWidth="1.2"
              opacity="0.85"
            />
            <polygon points="8,9 12,3 16,9 12,21" fill="#38bdf8" opacity="0.55" />
          </svg>
          <span>{diamondCount}</span>
        </div>

        {diamondDelta && (
          <div
            style={{
              color: '#86efac',
              fontSize: 'clamp(1rem, 4vw, 1.25rem)',
              fontWeight: 700,
              textShadow: '2px 2px 0 #000, -1px -1px 0 #000',
            }}
          >
            +1
          </div>
        )}
      </div>

      {/* GTA IV-style Loss Counter (Top Right) */}
      <div
        style={{
          position: 'absolute',
          top: 'max(14px, env(safe-area-inset-top, 14px))',
          right: 'max(16px, env(safe-area-inset-right, 16px))',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: '4px',
          pointerEvents: 'none',
          fontFamily: "'Oswald', 'Arial Narrow', Impact, sans-serif",
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: '#ef4444',
            fontSize: 'clamp(1.65rem, 6vw, 2.25rem)',
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: '0.03em',
            textShadow:
              '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 3px 6px rgba(0,0,0,0.6)',
          }}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            style={{
              filter: 'drop-shadow(2px 2px 0px #000) drop-shadow(-1px -1px 0px #000)',
              flexShrink: 0,
            }}
          >
            <polygon
              points="5,3 11,3 11,16 19,16 19,21 5,21"
              fill="#ef4444"
              stroke="#000000"
              strokeWidth="2"
              strokeLinejoin="miter"
            />
          </svg>
          <span>{lossCount}</span>
        </div>

        {lossDelta && (
          <div
            style={{
              color: '#fca5a5',
              fontSize: 'clamp(1rem, 4vw, 1.25rem)',
              fontWeight: 700,
              textShadow: '2px 2px 0 #000, -1px -1px 0 #000',
            }}
          >
            +1
          </div>
        )}
      </div>

      {dialogue && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: '50%',
            top: 'max(68px, 10dvh)',
            transform: 'translateX(-50%)',
            width: 'min(88vw, 390px)',
            padding: '12px 16px',
            borderRadius: '4px',
            backgroundColor: 'rgba(6, 6, 8, 0.9)',
            border: '3px solid #000000',
            outline:
              resultStatus === 'winner'
                ? '2px solid #38bdf8'
                : resultStatus === 'loser'
                ? '2px solid #ef4444'
                : '2px solid #f59e0b',
            boxShadow: '6px 6px 0px #000000',
            color: '#f5f5f5',
            textAlign: 'center',
            fontFamily: '"Trebuchet MS", "Arial Black", Impact, sans-serif',
            fontSize: 'clamp(0.98rem, 3.8vw, 1.2rem)',
            fontWeight: 700,
            lineHeight: 1.3,
            letterSpacing: '0.03em',
            textShadow: '2px 2px 0px #000000, -1px -1px 0px #000000',
            pointerEvents: showYesButton || resultStatus ? 'auto' : 'none',
          }}
        >
          <div>{dialogue}</div>

          {showYesButton && !resultStatus && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startGameRef.current?.();
              }}
              style={{
                marginTop: '10px',
                padding: '7px 24px',
                borderRadius: '2px',
                backgroundColor: '#f59e0b',
                color: '#000000',
                border: '2px solid #000000',
                boxShadow: '3px 3px 0px #000000',
                fontFamily: '"Arial Black", Impact, sans-serif',
                fontSize: 'clamp(0.85rem, 3.5vw, 0.95rem)',
                fontWeight: 900,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                cursor: 'pointer',
              }}
            >
              Yes
            </button>
          )}

          {resultStatus && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playAgainRef.current?.();
              }}
              style={{
                marginTop: '10px',
                padding: '7px 18px',
                borderRadius: '2px',
                backgroundColor: resultStatus === 'winner' ? '#38bdf8' : '#f59e0b',
                color: '#000000',
                border: '2px solid #000000',
                boxShadow: '3px 3px 0px #000000',
                fontFamily: '"Arial Black", Impact, sans-serif',
                fontSize: 'clamp(0.85rem, 3.5vw, 0.95rem)',
                fontWeight: 900,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                cursor: 'pointer',
              }}
            >
              Play Again
            </button>
          )}

          {/* Speech bubble tail pointing down toward the character's head */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: '-16px',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '12px solid transparent',
              borderRight: '12px solid transparent',
              borderTop: '16px solid #000000',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: '-11px',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '9px solid transparent',
              borderRight: '9px solid transparent',
              borderTop: '12px solid rgba(6, 6, 8, 0.94)',
            }}
          />
        </div>
      )}
    </div>
  );
}
