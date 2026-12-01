import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type OpeningStage = 'particles' | 'emblem' | 'brand' | 'exit';

export interface OpeningIntroOptions {
  container: HTMLElement;
  mode: 'intro' | 'preview';
  reducedMotion: boolean;
  onFirstFrame?: () => void;
  onStageChange?: (stage: OpeningStage) => void;
  onComplete?: () => void;
  onWebGLError?: () => void;
}

export interface OpeningIntroController {
  setReducedMotion: (reduced: boolean) => void;
  triggerExit: () => void;
  dispose: () => void;
}

const _camTarget = new THREE.Vector3(0, 0.05, 0);
const _camPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function isOpeningWebGLSupported(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl) return false;
    (gl as WebGLRenderingContext)
      .getExtension('WEBGL_lose_context')
      ?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function createLuminousParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 250, 232, 1)');
    grad.addColorStop(0.22, 'rgba(242, 206, 134, 0.95)');
    grad.addColorStop(0.55, 'rgba(212, 175, 55, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFourPointStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outer = 0.66;
  const inner = 0.16;

  // Sculpted couture 4-point sparkle emblem
  shape.moveTo(0, outer);
  shape.quadraticCurveTo(inner * 0.65, inner * 0.65, outer, 0);
  shape.quadraticCurveTo(inner * 0.65, -inner * 0.65, 0, -outer);
  shape.quadraticCurveTo(-inner * 0.65, -inner * 0.65, -outer, 0);
  shape.quadraticCurveTo(-inner * 0.65, inner * 0.65, 0, outer);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 4,
    curveSegments: 28,
  });
  geom.center();
  return geom;
}

function createRibbonCurve(
  radiusX: number,
  radiusY: number,
  depthSpan: number,
  turns: number,
  phaseOffset: number
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const count = 28;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const angle = t * Math.PI * 2 * turns + phaseOffset;
    const shrink = 1.35 - t * 0.72;
    const x = Math.cos(angle) * radiusX * shrink;
    const y = Math.sin(angle * 0.85) * radiusY * shrink + (t - 0.5) * 0.6;
    const z = (t - 0.5) * depthSpan + Math.sin(angle * 0.5) * 0.45;
    pts.push(new THREE.Vector3(x, y, z));
  }
  return new THREE.CatmullRomCurve3(pts);
}

export function createOpeningIntroScene(
  options: OpeningIntroOptions
): OpeningIntroController {
  const {
    container,
    mode,
    onFirstFrame,
    onStageChange,
    onComplete,
    onWebGLError,
  } = options;

  let reducedMotion = options.reducedMotion;
  let disposed = false;
  let currentStage: OpeningStage = 'particles';
  let exitTriggered = false;
  let exitStartElapsed = 0;

  const isSoftwareGl = detectSoftwareWebGL();
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const isLowPower =
    isSoftwareGl ||
    Boolean(nav.connection?.saveData) ||
    (nav.hardwareConcurrency ?? 4) <= 2 ||
    (nav.deviceMemory ?? 4) <= 2 ||
    container.clientWidth < 500;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    onWebGLError?.();
    return {
      setReducedMotion: () => undefined,
      triggerExit: () => onComplete?.(),
      dispose: () => undefined,
    };
  }

  const dpr = window.devicePixelRatio || 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : isLowPower ? Math.min(dpr, 1.35) : Math.min(dpr, 1.85)
  );
  renderer.shadowMap.enabled = false;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const initW = Math.max(container.clientWidth, 1);
  const initH = Math.max(container.clientHeight, 1);
  renderer.setSize(initW, initH, false);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030204);
  scene.fog = new THREE.FogExp2(0x030204, 0.065);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTex = track(pmrem.fromScene(roomEnv, 0.04));
  scene.environment = envTex.texture;
  roomEnv.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 40);
  const baseZ = initW < initH ? 6.4 : 4.9;
  camera.position.set(0, 0.15, baseZ);
  camera.lookAt(_camTarget);

  // Studio cinematic lights
  const hemi = new THREE.HemisphereLight(0x3a2e1e, 0x050406, 0.7);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffe4ad, 2.4);
  keyLight.position.set(2.5, 3.0, 3.8);
  scene.add(keyLight);

  const orbitGlowLight = new THREE.PointLight(0xe5c484, 4.5, 11, 1.4);
  orbitGlowLight.position.set(-1.8, 0.9, 1.8);
  scene.add(orbitGlowLight);

  // ============================================================================
  // 1. LUMINOUS CHAMPAGNE & GOLD PARTICLES
  // ============================================================================
  const particleTex = track(createLuminousParticleTexture());
  const particleCount = isSoftwareGl ? 55 : isLowPower ? 105 : 190;
  const pPositions = new Float32Array(particleCount * 3);
  const pBaseData = new Float32Array(particleCount * 4); // radius, angle, y, speed

  for (let i = 0; i < particleCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.55 + Math.random() * 3.4;
    const y = (Math.random() - 0.5) * 3.8;
    const speed = 0.25 + Math.random() * 0.55;

    pBaseData[i * 4] = radius;
    pBaseData[i * 4 + 1] = angle;
    pBaseData[i * 4 + 2] = y;
    pBaseData[i * 4 + 3] = speed;

    pPositions[i * 3] = Math.cos(angle) * radius;
    pPositions[i * 3 + 1] = y;
    pPositions[i * 3 + 2] = Math.sin(angle) * radius * 0.5 - 0.4;
  }

  const pGeom = track(new THREE.BufferGeometry());
  pGeom.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));

  const pMat = track(
    new THREE.PointsMaterial({
      map: particleTex,
      color: 0xf7e1b5,
      size: mode === 'preview' ? 0.13 : 0.1,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const particleField = new THREE.Points(pGeom, pMat);
  scene.add(particleField);

  // ============================================================================
  // 2. THREE-DIMENSIONAL CHAMPAGNE & GOLD LIGHT RIBBONS
  // ============================================================================
  const ribbonGroup = new THREE.Group();
  scene.add(ribbonGroup);

  const ribbonUniforms = {
    uTime: { value: 0 },
    uReveal: { value: 0 },
  };

  const ribbonConfigs = [
    { rx: 2.3, ry: 1.35, dz: 2.8, turns: 1.35, phase: 0, radius: 0.024, colorA: 0xf6dfb0, colorB: 0xc99c4a },
    { rx: 1.95, ry: 1.6, dz: 2.4, turns: 1.25, phase: 2.1, radius: 0.019, colorA: 0xffecc7, colorB: 0xe5c484 },
    { rx: 2.55, ry: 1.15, dz: 3.1, turns: 1.45, phase: 4.2, radius: 0.016, colorA: 0xe5c484, colorB: 0xb68635 },
  ];

  const ribbonSegments = isLowPower ? 56 : 88;
  ribbonConfigs.forEach((cfg, idx) => {
    const curve = createRibbonCurve(cfg.rx, cfg.ry, cfg.dz, cfg.turns, cfg.phase);
    const tubeGeom = track(
      new THREE.TubeGeometry(curve, ribbonSegments, cfg.radius, 8, false)
    );
    const mat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: ribbonUniforms.uTime,
          uReveal: ribbonUniforms.uReveal,
          uOffset: { value: idx * 0.27 },
          uColorA: { value: new THREE.Color(cfg.colorA) },
          uColorB: { value: new THREE.Color(cfg.colorB) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uReveal;
          uniform float uOffset;
          uniform vec3 uColorA;
          uniform vec3 uColorB;

          void main() {
            float head = fract(uTime * 0.26 + uOffset);
            float dist = fract(head - vUv.x);
            float trail = smoothstep(0.65, 0.0, dist);
            float core = smoothstep(0.14, 0.0, dist);

            float fadeEdges = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
            float alpha = (trail * 0.65 + core * 0.55) * fadeEdges * uReveal;
            vec3 col = mix(uColorB, uColorA, core + 0.25);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const mesh = new THREE.Mesh(tubeGeom, mat);
    ribbonGroup.add(mesh);
  });

  // ============================================================================
  // 3. COMPOSITE 3D BRAND EMBLEM (Salão da Lili Progressive Formation)
  // ============================================================================
  const emblemGroup = new THREE.Group();
  emblemGroup.position.set(0, mode === 'preview' ? 0.22 : 0.42, 0);
  scene.add(emblemGroup);

  const brushedGoldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe5c484,
      metalness: 0.96,
      roughness: 0.16,
      clearcoat: 0.7,
      clearcoatRoughness: 0.1,
      emissive: 0x3b2809,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0,
    })
  );

  const champagneBrightMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8e5be,
      metalness: 0.98,
      roughness: 0.11,
      clearcoat: 0.85,
      emissive: 0x5c4214,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0,
    })
  );

  // Part 1: Outer Luxury Halo Ring
  const outerRingGeom = track(new THREE.TorusGeometry(0.96, 0.026, 16, 72));
  const outerRing = new THREE.Mesh(outerRingGeom, brushedGoldMat);
  emblemGroup.add(outerRing);

  // Part 2: Inner Filigree Ring
  const innerRingGeom = track(new THREE.TorusGeometry(0.81, 0.012, 12, 64));
  const innerRing = new THREE.Mesh(innerRingGeom, champagneBrightMat);
  emblemGroup.add(innerRing);

  // Part 3: Center Couture 4-Point Sparkle Diamond
  const starGeom = track(createFourPointStarGeometry());
  const starMesh = new THREE.Mesh(starGeom, champagneBrightMat);
  emblemGroup.add(starMesh);

  // Part 4 & 5: Crown Crest Arc + 3 Diamond Jewels
  const crownArcGeom = track(
    new THREE.TorusGeometry(0.46, 0.014, 12, 36, Math.PI * 0.62)
  );
  const crownArc = new THREE.Mesh(crownArcGeom, brushedGoldMat);
  crownArc.position.set(0, 0.56, 0.02);
  crownArc.rotation.z = Math.PI * 0.19;
  emblemGroup.add(crownArc);

  const jewelGeom = track(new THREE.OctahedronGeometry(0.055, 0));
  const jewelPositions: Array<[number, number, number, number]> = [
    [0, 1.04, 0.04, 1.25],
    [-0.28, 0.94, 0.03, 0.85],
    [0.28, 0.94, 0.03, 0.85],
  ];
  jewelPositions.forEach(([x, y, z, s]) => {
    const jewel = new THREE.Mesh(jewelGeom, champagneBrightMat);
    jewel.position.set(x, y, z);
    jewel.scale.setScalar(s);
    emblemGroup.add(jewel);
  });

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // ============================================================================
  // ANIMATION & STAGE ORCHESTRATION
  // ============================================================================
  const clock = new THREE.Clock();
  let frameId = 0;
  let timeoutId = 0;
  let firstFrameSent = false;
  let isTabHidden = document.hidden;

  const setStage = (next: OpeningStage) => {
    if (currentStage !== next) {
      currentStage = next;
      onStageChange?.(next);
    }
  };

  const handleResize = () => {
    if (disposed) return;
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (reducedMotion) {
      renderPose(2.4, 0);
    }
  };

  const handleVisibility = () => {
    isTabHidden = document.hidden;
    if (!isTabHidden && !reducedMotion && !disposed) {
      clock.getDelta();
      scheduleFrame();
    }
  };

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    stopLoop();
    onWebGLError?.();
  };

  window.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibility);
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

  function stopLoop() {
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
    if (timeoutId) {
      window.clearTimeout(timeoutId);
      timeoutId = 0;
    }
  }

  function afterDraw(cb: () => void) {
    if (disposed) return;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    } else {
      timeoutId = window.setTimeout(cb, 80);
    }
  }

  function renderPose(elapsed: number, delta: number) {
    if (disposed) return;

    // Loop time in preview mode (6.0s cycle), linear in intro mode
    const seqTime = mode === 'preview' ? elapsed % 6.2 : elapsed;

    // Stage transitions
    if (mode === 'intro') {
      if (exitTriggered || seqTime >= 4.4) {
        setStage('exit');
      } else if (seqTime >= 2.0) {
        setStage('brand');
      } else if (seqTime >= 0.75) {
        setStage('emblem');
      } else {
        setStage('particles');
      }
    } else {
      if (seqTime >= 2.0) setStage('brand');
      else if (seqTime >= 0.65) setStage('emblem');
      else setStage('particles');
    }

    // Progressive emblem formation (0.6s -> 2.3s)
    const emblemReveal = THREE.MathUtils.smoothstep(seqTime, 0.55, 2.25);
    const starReveal = THREE.MathUtils.smoothstep(seqTime, 0.85, 2.1);
    const ringReveal = THREE.MathUtils.smoothstep(seqTime, 0.65, 1.9);

    let exitFade = 1;
    let exitZoom = 0;
    if (mode === 'intro' && (exitTriggered || seqTime >= 4.4)) {
      const exitT = exitTriggered
        ? (elapsed - exitStartElapsed) / 0.65
        : (seqTime - 4.4) / 0.75;
      const clamped = THREE.MathUtils.clamp(exitT, 0, 1);
      exitFade = 1 - clamped;
      exitZoom = clamped * 1.45;
      if (clamped >= 1) {
        stopLoop();
        onComplete?.();
        return;
      }
    }

    brushedGoldMat.opacity = ringReveal * exitFade;
    champagneBrightMat.opacity = starReveal * exitFade;
    brushedGoldMat.emissiveIntensity = 0.35 + Math.sin(elapsed * 2.2) * 0.15;
    champagneBrightMat.emissiveIntensity = 0.5 + Math.cos(elapsed * 1.8) * 0.2;

    outerRing.scale.setScalar(0.55 + ringReveal * 0.45);
    innerRing.scale.setScalar(0.45 + ringReveal * 0.55);
    starMesh.scale.setScalar(0.25 + starReveal * 0.75);
    starMesh.rotation.y = Math.sin(elapsed * 0.9) * 0.22 + (1 - starReveal) * 1.1;
    outerRing.rotation.y = Math.sin(elapsed * 0.45) * 0.18;
    innerRing.rotation.x = Math.cos(elapsed * 0.55) * 0.12;
    emblemGroup.scale.setScalar(0.88 + emblemReveal * 0.12);

    // 3D Ribbons sweep
    ribbonUniforms.uTime.value = elapsed;
    ribbonUniforms.uReveal.value =
      THREE.MathUtils.smoothstep(seqTime, 0.1, 1.1) * exitFade;
    ribbonGroup.rotation.y = elapsed * 0.18;
    ribbonGroup.rotation.z = Math.sin(elapsed * 0.35) * 0.12;

    // Orbiting warm highlight
    orbitGlowLight.position.x = Math.cos(elapsed * 0.95) * 2.1;
    orbitGlowLight.position.y = Math.sin(elapsed * 0.7) * 1.1 + 0.3;
    orbitGlowLight.intensity = (3.8 + Math.sin(elapsed * 1.6) * 0.8) * exitFade;

    // Luminous particles spiral & drift
    const posAttr = pGeom.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < particleCount; i++) {
      const r = pBaseData[i * 4];
      const baseAngle = pBaseData[i * 4 + 1];
      const baseY = pBaseData[i * 4 + 2];
      const speed = pBaseData[i * 4 + 3];

      const angle = baseAngle + elapsed * speed * 0.35;
      const pulseR = r * (0.85 + 0.15 * Math.sin(elapsed * 0.6 + baseAngle));
      arr[i * 3] = Math.cos(angle) * pulseR;
      arr[i * 3 + 1] =
        ((baseY + elapsed * speed * 0.25 + 2.2) % 4.4) - 2.2;
      arr[i * 3 + 2] = Math.sin(angle) * pulseR * 0.5 - 0.35;
    }
    posAttr.needsUpdate = true;
    pMat.opacity = 0.88 * exitFade;

    // Cinematic camera glide
    const curW = Math.max(container.clientWidth, 1);
    const curH = Math.max(container.clientHeight, 1);
    const camZ = curW < curH ? 6.4 : 4.9;
    _camPos.set(
      Math.sin(elapsed * 0.42) * 0.32,
      0.14 + Math.cos(elapsed * 0.32) * 0.1,
      camZ - exitZoom - emblemReveal * 0.35
    );
    if (delta > 0) {
      camera.position.lerp(_camPos, Math.min(1, delta * 4 + 0.15));
    } else {
      camera.position.copy(_camPos);
    }
    camera.lookAt(_camTarget);

    renderer.render(scene, camera);
    if (!firstFrameSent) {
      firstFrameSent = true;
      onFirstFrame?.();
    }
  }

  function scheduleFrame() {
    if (disposed || reducedMotion || isTabHidden) return;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  function tick() {
    if (disposed || reducedMotion || isTabHidden) return;
    const delta = Math.min(clock.getDelta(), 0.08);
    const elapsed = clock.getElapsedTime();
    renderPose(elapsed, delta);
    scheduleFrame();
  }

  if (reducedMotion) {
    setStage('brand');
    renderPose(2.5, 0);
  } else {
    renderPose(0.05, 0.016);
    scheduleFrame();
  }

  return {
    setReducedMotion: (nextReduced: boolean) => {
      if (disposed || reducedMotion === nextReduced) return;
      reducedMotion = nextReduced;
      stopLoop();
      if (reducedMotion) {
        setStage('brand');
        renderPose(2.5, 0);
      } else {
        clock.getDelta();
        scheduleFrame();
      }
    },
    triggerExit: () => {
      if (disposed || exitTriggered) return;
      if (reducedMotion) {
        setStage('exit');
        onComplete?.();
        return;
      }
      exitTriggered = true;
      exitStartElapsed = clock.getElapsedTime();
      setStage('exit');
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      stopLoop();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      for (const d of disposables) {
        d.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
