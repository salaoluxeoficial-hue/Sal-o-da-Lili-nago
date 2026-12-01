import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type SceneQualityTier = 'high' | 'balanced' | 'eco';

export interface LoginSceneController {
  setReducedMotion: (reduced: boolean) => void;
  dispose: () => void;
}

export interface LoginSceneOptions {
  container: HTMLElement;
  reducedMotion: boolean;
  onFirstFrame?: () => void;
  onWebGLError?: () => void;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _targetCamPos = new THREE.Vector3();
const _lookAtTarget = new THREE.Vector3(0, 0.25, -0.3);

interface HairStrandEntry {
  mesh: THREE.Mesh;
  baseRotX: number;
  baseRotY: number;
  baseRotZ: number;
  phase: number;
  speed: number;
  ampZ: number;
  ampX: number;
}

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

export function isWebGLAvailable(): boolean {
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

function detectQualityTier(isSoftwareGl: boolean): SceneQualityTier {
  if (isSoftwareGl) return 'eco';
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (nav.connection?.saveData) return 'eco';

  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  const isSmallScreen = window.innerWidth < 768;

  if (cores <= 2 || mem <= 2) return 'eco';
  if (isSmallScreen || cores <= 4 || mem <= 4) return 'balanced';
  return 'high';
}

function createChampagneParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 248, 225, 1)');
    grad.addColorStop(0.25, 'rgba(240, 206, 138, 0.9)');
    grad.addColorStop(0.6, 'rgba(212, 175, 55, 0.3)');
    grad.addColorStop(1.0, 'rgba(212, 175, 55, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createHaloBackdropTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 226, 160, 0.9)');
    grad.addColorStop(0.28, 'rgba(240, 204, 134, 0.55)');
    grad.addColorStop(0.58, 'rgba(196, 152, 76, 0.24)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createBrushedGoldRoughnessTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const lum = 44 + Math.floor(Math.sin(y * 0.45) * 16 + (y % 5) * 4);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(0, y, size, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  texture.needsUpdate = true;
  return texture;
}

function createArchFrameGeometry(
  outerW: number,
  outerH: number,
  thickness: number,
  depth: number
): THREE.ExtrudeGeometry {
  const halfW = outerW / 2;
  const archR = halfW;
  const straightH = outerH - archR;

  const outerShape = new THREE.Shape();
  outerShape.moveTo(-halfW, -outerH / 2);
  outerShape.lineTo(halfW, -outerH / 2);
  outerShape.lineTo(halfW, -outerH / 2 + straightH);
  outerShape.absarc(0, -outerH / 2 + straightH, archR, 0, Math.PI, false);
  outerShape.closePath();

  const innerW = halfW - thickness;
  const innerArchR = innerW;
  const innerBottom = -outerH / 2 + thickness;
  const innerHole = new THREE.Path();
  innerHole.moveTo(-innerW, innerBottom);
  innerHole.lineTo(-innerW, -outerH / 2 + straightH);
  innerHole.absarc(0, -outerH / 2 + straightH, innerArchR, Math.PI, 0, true);
  innerHole.lineTo(innerW, innerBottom);
  innerHole.closePath();

  outerShape.holes.push(innerHole);

  const geom = new THREE.ExtrudeGeometry(outerShape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 36,
  });
  geom.center();
  return geom;
}

function createArchGlassGeometry(width: number, height: number): THREE.ShapeGeometry {
  const halfW = width / 2;
  const archR = halfW;
  const straightH = height - archR;

  const shape = new THREE.Shape();
  shape.moveTo(-halfW, -height / 2);
  shape.lineTo(halfW, -height / 2);
  shape.lineTo(halfW, -height / 2 + straightH);
  shape.absarc(0, -height / 2 + straightH, archR, 0, Math.PI, false);
  shape.closePath();

  const geom = new THREE.ShapeGeometry(shape, 36);
  geom.center();
  return geom;
}

export function createLoginCinematicScene(
  options: LoginSceneOptions
): LoginSceneController {
  const { container, onFirstFrame, onWebGLError } = options;
  let reducedMotion = options.reducedMotion;
  let disposed = false;

  const isSoftwareGl = detectSoftwareWebGL();
  const initialTier = detectQualityTier(isSoftwareGl);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && initialTier !== 'eco',
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    onWebGLError?.();
    return {
      setReducedMotion: () => undefined,
      dispose: () => undefined,
    };
  }

  const getPixelRatioForTier = (tier: SceneQualityTier): number => {
    if (isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (tier === 'eco') return Math.min(dpr, 1.15);
    if (tier === 'balanced') return Math.min(dpr, 1.4);
    return Math.min(dpr, 1.8);
  };

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.38;
  renderer.setPixelRatio(getPixelRatioForTier(initialTier));
  renderer.shadowMap.enabled = false;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const initW = Math.max(container.clientWidth, window.innerWidth, 1);
  const initH = Math.max(container.clientHeight, window.innerHeight, 1);
  renderer.setSize(initW, initH, false);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050406);
  scene.fog = new THREE.FogExp2(0x050406, 0.038);

  // Studio environment reflections for dark mirror glass and brushed champagne gold
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = track(pmremGenerator.fromScene(roomEnv, 0.04));
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 40);
  const baseCamZ = initW < 640 ? 5.85 : 5.15;
  camera.position.set(0, 0.3, baseCamZ);
  camera.lookAt(_lookAtTarget);

  // ============================================================================
  // LIGHTING RIG (Warm Champagne Key + Cool Twilight Fill + Golden Rim Sweeps)
  // ============================================================================
  const hemiLight = new THREE.HemisphereLight(0x3a3048, 0x160f08, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffe2a3, 2.85);
  keyLight.position.set(2.8, 3.2, 3.6);
  scene.add(keyLight);

  const rimLightLeft = new THREE.SpotLight(0xf3d38e, 7.2, 16, Math.PI / 3.6, 0.72, 1.35);
  rimLightLeft.position.set(-2.4, 2.4, 1.6);
  rimLightLeft.target.position.set(0, 0.2, -0.6);
  scene.add(rimLightLeft);
  scene.add(rimLightLeft.target);

  const rimLightRight = new THREE.PointLight(0xe5c484, 4.6, 12, 1.4);
  rimLightRight.position.set(2.2, 1.1, 1.2);
  scene.add(rimLightRight);

  const mirrorBackGlow = new THREE.PointLight(0xf5d694, 4.4, 11, 1.4);
  mirrorBackGlow.position.set(0, 0.45, -1.6);
  scene.add(mirrorBackGlow);

  // ============================================================================
  // ARCHITECTURAL SALON DEPTH & FLOOR REFLECTION
  // ============================================================================
  const brushedRoughMap = track(createBrushedGoldRoughnessTexture());
  const haloTexture = track(createHaloBackdropTexture());
  const particleTexture = track(createChampagneParticleTexture());

  const floorGeom = track(new THREE.PlaneGeometry(24, 18));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x070608,
      roughness: 0.22,
      metalness: 0.55,
      envMapIntensity: 0.8,
    })
  );
  const floor = new THREE.Mesh(floorGeom, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.85, -1.0);
  scene.add(floor);

  // Subtle architectural obsidian fluted pilasters flanking the mirror
  const pilasterGeom = track(new THREE.CylinderGeometry(0.18, 0.2, 6.2, 16));
  const pilasterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e0c10,
      roughness: 0.48,
      metalness: 0.25,
    })
  );
  [-2.7, 2.7].forEach((px) => {
    const col = new THREE.Mesh(pilasterGeom, pilasterMat);
    col.position.set(px, 0.4, -1.6);
    scene.add(col);
  });

  // Warm ambient radial halo behind mirror
  const haloGeom = track(new THREE.PlaneGeometry(8.4, 8.4));
  const haloMat = track(
    new THREE.MeshBasicMaterial({
      map: haloTexture,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const haloMesh = new THREE.Mesh(haloGeom, haloMat);
  haloMesh.position.set(0, 0.35, -1.95);
  scene.add(haloMesh);

  // Luminous champagne golden circular halos framing the mirror & login card
  const outerHaloRingGeom = track(new THREE.TorusGeometry(2.55, 0.018, 12, 96));
  const outerHaloRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf4d38a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const outerHaloRing = new THREE.Mesh(outerHaloRingGeom, outerHaloRingMat);
  outerHaloRing.position.set(0, 0.22, -1.55);
  scene.add(outerHaloRing);

  const innerHaloRingGeom = track(new THREE.TorusGeometry(1.92, 0.013, 10, 84));
  const innerHaloRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffe8b5,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const innerHaloRing = new THREE.Mesh(innerHaloRingGeom, innerHaloRingMat);
  innerHaloRing.position.set(0, 0.28, -1.38);
  scene.add(innerHaloRing);

  // ============================================================================
  // DARK LUXURY ARCHED MIRROR (Glass + Beveled Gold Frame + Light Sweep Shader)
  // ============================================================================
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 0.15, 0);
  scene.add(mirrorGroup);

  const goldFrameGeom = track(createArchFrameGeometry(3.26, 4.36, 0.11, 0.12));
  const goldFrameMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe5c484,
      metalness: 0.94,
      roughness: 0.22,
      roughnessMap: brushedRoughMap,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.6,
    })
  );
  const goldFrameMesh = new THREE.Mesh(goldFrameGeom, goldFrameMat);
  goldFrameMesh.position.set(0, 0, 0.02);
  mirrorGroup.add(goldFrameMesh);

  const innerTrimGeom = track(createArchFrameGeometry(3.04, 4.14, 0.032, 0.06));
  const innerTrimMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7e1b5,
      metalness: 0.98,
      roughness: 0.14,
      envMapIntensity: 1.9,
    })
  );
  const innerTrimMesh = new THREE.Mesh(innerTrimGeom, innerTrimMat);
  innerTrimMesh.position.set(0, 0, 0.05);
  mirrorGroup.add(innerTrimMesh);

  // Smoked obsidian mirror glass (allows reflected feminine silhouette behind it to read crisply)
  const glassGeom = track(createArchGlassGeometry(3.02, 4.12));
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b090f,
      metalness: 0.14,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 2.4,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  const glassMesh = new THREE.Mesh(glassGeom, glassMat);
  glassMesh.position.set(0, 0, -0.02);
  glassMesh.renderOrder = 2;
  mirrorGroup.add(glassMesh);

  // Animated diagonal golden light reflection sweep across the dark mirror glass
  const sweepUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: initialTier === 'eco' ? 0.95 : 1.35 },
  };
  const sweepMat = track(
    new THREE.ShaderMaterial({
      uniforms: sweepUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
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
        uniform float uIntensity;

        void main() {
          // Normalized coords inside arch glass
          float diag1 = (vUv.x * 0.72 + vUv.y * 0.45);
          float wave1 = sin(diag1 * 3.8 - uTime * 0.42);
          float band1 = smoothstep(0.62, 1.0, wave1);

          float diag2 = (vUv.x * -0.55 + vUv.y * 0.85);
          float wave2 = sin(diag2 * 4.5 + uTime * 0.28 + 1.4);
          float band2 = smoothstep(0.7, 1.0, wave2);

          // Soft vertical rim glow inside mirror bevel
          float edgeX = smoothstep(0.0, 0.38, abs(vUv.x - 0.5) * 2.0);
          vec3 champagne = vec3(0.97, 0.84, 0.56);
          vec3 warmRose = vec3(0.86, 0.66, 0.44);

          float alpha = (band1 * 0.30 + band2 * 0.22 + edgeX * 0.10) * uIntensity;
          vec3 col = mix(champagne, warmRose, band2 * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  const sweepMesh = new THREE.Mesh(glassGeom, sweepMat);
  sweepMesh.position.set(0, 0, 0.01);
  sweepMesh.renderOrder = 3;
  mirrorGroup.add(sweepMesh);

  // Dark recess backing inside mirror chamber
  const backWallGeom = track(new THREE.PlaneGeometry(3.5, 4.6));
  const backWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x060508,
      roughness: 0.85,
      metalness: 0.1,
    })
  );
  const backWall = new THREE.Mesh(backWallGeom, backWallMat);
  backWall.position.set(0, 0, -1.45);
  mirrorGroup.add(backWall);

  // ============================================================================
  // REFLECTED ELEGANT FEMININE SILHOUETTE (10+ Part Composite Group + Flowing Hair)
  // ============================================================================
  const silhouetteGroup = new THREE.Group();
  // Offset slightly left/right inside mirror reflection depth for editorial poise
  silhouetteGroup.position.set(-0.42, -0.45, -0.68);
  silhouetteGroup.rotation.y = 0.22;
  mirrorGroup.add(silhouetteGroup);

  const skinMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b2c27,
      emissive: 0x160e0a,
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.08,
      sheen: 0.85,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color(0xe5c484),
      clearcoat: 0.25,
      clearcoatRoughness: 0.45,
    })
  );

  const gownMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x110e14,
      roughness: 0.65,
      metalness: 0.2,
      sheen: 1.0,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xc9a461),
    })
  );

  const hairMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a120e,
      emissive: 0x140b05,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.32,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
      sheen: 1.0,
      sheenRoughness: 0.25,
      sheenColor: new THREE.Color(0xe5c484),
    })
  );

  const jewelryMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4d799,
      metalness: 0.98,
      roughness: 0.12,
      emissive: 0x5c4318,
      emissiveIntensity: 0.35,
    })
  );

  // 1. Torso & sculpted evening gown bodice (LatheGeometry)
  const torsoProfile = [
    new THREE.Vector2(0.0, -1.15),
    new THREE.Vector2(0.46, -1.15),
    new THREE.Vector2(0.36, -0.65),
    new THREE.Vector2(0.24, -0.25),
    new THREE.Vector2(0.29, 0.05),
    new THREE.Vector2(0.26, 0.22),
    new THREE.Vector2(0.0, 0.26),
  ];
  const torsoGeom = track(new THREE.LatheGeometry(torsoProfile, 28));
  const torsoMesh = new THREE.Mesh(torsoGeom, gownMaterial);
  torsoMesh.scale.set(1.05, 1.0, 0.68);
  silhouetteGroup.add(torsoMesh);

  // 2. Sculpted shoulders & upper decollete (LatheGeometry)
  const shoulderProfile = [
    new THREE.Vector2(0.0, 0.08),
    new THREE.Vector2(0.34, 0.14),
    new THREE.Vector2(0.42, 0.28),
    new THREE.Vector2(0.24, 0.37),
    new THREE.Vector2(0.095, 0.42),
    new THREE.Vector2(0.085, 0.56),
    new THREE.Vector2(0.0, 0.58),
  ];
  const shoulderGeom = track(new THREE.LatheGeometry(shoulderProfile, 28));
  const shoulderMesh = new THREE.Mesh(shoulderGeom, skinMaterial);
  shoulderMesh.scale.set(1.12, 1.0, 0.66);
  silhouetteGroup.add(shoulderMesh);

  // 3. Delicate golden necklace accent
  const necklaceGeom = track(new THREE.TorusGeometry(0.145, 0.008, 10, 32));
  const necklaceMesh = new THREE.Mesh(necklaceGeom, jewelryMaterial);
  necklaceMesh.position.set(0, 0.39, 0.03);
  necklaceMesh.rotation.x = Math.PI / 2 + 0.32;
  silhouetteGroup.add(necklaceMesh);

  // 4. Head Pivot Group (head + face contour + earrings + flowing hair strands)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.01);
  silhouetteGroup.add(headPivot);

  // Sculpted head / jawline / cranium (LatheGeometry + soft chin taper)
  const headProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.065, 0.025),
    new THREE.Vector2(0.125, 0.09),
    new THREE.Vector2(0.155, 0.21),
    new THREE.Vector2(0.148, 0.33),
    new THREE.Vector2(0.105, 0.42),
    new THREE.Vector2(0.0, 0.45),
  ];
  const headGeom = track(new THREE.LatheGeometry(headProfile, 28));
  const headMesh = new THREE.Mesh(headGeom, skinMaterial);
  headMesh.scale.set(0.92, 1.02, 1.06);
  headPivot.add(headMesh);

  // Hair crown volume
  const crownGeom = track(new THREE.SphereGeometry(0.168, 24, 20));
  const crownMesh = new THREE.Mesh(crownGeom, hairMaterial);
  crownMesh.position.set(0, 0.27, -0.025);
  crownMesh.scale.set(0.98, 1.05, 1.1);
  headPivot.add(crownMesh);

  // Golden hairpin / crown comb accent
  const hairpinGeom = track(new THREE.TorusGeometry(0.135, 0.007, 8, 24, Math.PI * 0.72));
  const hairpinMesh = new THREE.Mesh(hairpinGeom, jewelryMaterial);
  hairpinMesh.position.set(0.03, 0.34, 0.01);
  hairpinMesh.rotation.set(0.25, 0.4, 0.65);
  headPivot.add(hairpinMesh);

  // Golden drop earrings
  const earringGeom = track(new THREE.OctahedronGeometry(0.016, 1));
  [-0.148, 0.148].forEach((ex) => {
    const earring = new THREE.Mesh(earringGeom, jewelryMaterial);
    earring.position.set(ex, 0.11, 0.02);
    earring.scale.set(0.7, 1.5, 0.7);
    headPivot.add(earring);
  });

  // Flowing multi-strand hair waves (TubeGeometry along CatmullRomCurve3)
  const hairStrands: HairStrandEntry[] = [];
  const strandConfigs = [
    {
      points: [
        [-0.08, 0.39, -0.02],
        [-0.22, 0.25, -0.08],
        [-0.31, -0.02, -0.14],
        [-0.36, -0.38, -0.12],
        [-0.29, -0.74, -0.06],
      ],
      radius: 0.052,
      phase: 0.0,
      speed: 1.05,
      ampZ: 0.038,
      ampX: 0.024,
    },
    {
      points: [
        [0.09, 0.39, -0.02],
        [0.23, 0.24, -0.07],
        [0.33, -0.04, -0.12],
        [0.39, -0.42, -0.09],
        [0.32, -0.78, -0.04],
      ],
      radius: 0.05,
      phase: 1.2,
      speed: 0.95,
      ampZ: 0.042,
      ampX: 0.022,
    },
    {
      points: [
        [0.0, 0.41, -0.06],
        [-0.04, 0.22, -0.17],
        [-0.1, -0.1, -0.23],
        [-0.14, -0.48, -0.2],
        [-0.08, -0.86, -0.14],
      ],
      radius: 0.068,
      phase: 0.6,
      speed: 0.85,
      ampZ: 0.03,
      ampX: 0.032,
    },
    {
      points: [
        [0.04, 0.4, -0.06],
        [0.12, 0.2, -0.16],
        [0.18, -0.12, -0.22],
        [0.22, -0.5, -0.18],
        [0.15, -0.84, -0.12],
      ],
      radius: 0.064,
      phase: 2.1,
      speed: 1.15,
      ampZ: 0.034,
      ampX: 0.028,
    },
    {
      points: [
        [-0.14, 0.32, 0.01],
        [-0.24, 0.14, 0.04],
        [-0.29, -0.14, 0.05],
        [-0.26, -0.46, 0.02],
      ],
      radius: 0.034,
      phase: 2.8,
      speed: 1.25,
      ampZ: 0.048,
      ampX: 0.026,
    },
    {
      points: [
        [0.14, 0.32, 0.01],
        [0.24, 0.12, 0.03],
        [0.28, -0.16, 0.05],
        [0.24, -0.48, 0.02],
      ],
      radius: 0.032,
      phase: 3.6,
      speed: 1.18,
      ampZ: 0.045,
      ampX: 0.025,
    },
  ];

  const tubularSegments = initialTier === 'eco' ? 18 : 28;
  strandConfigs.forEach((cfg) => {
    const curve = new THREE.CatmullRomCurve3(
      cfg.points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const tubeGeom = track(
      new THREE.TubeGeometry(curve, tubularSegments, cfg.radius, 10, false)
    );
    const strandMesh = new THREE.Mesh(tubeGeom, hairMaterial);
    headPivot.add(strandMesh);
    hairStrands.push({
      mesh: strandMesh,
      baseRotX: strandMesh.rotation.x,
      baseRotY: strandMesh.rotation.y,
      baseRotZ: strandMesh.rotation.z,
      phase: cfg.phase,
      speed: cfg.speed,
      ampZ: cfg.ampZ,
      ampX: cfg.ampX,
    });
  });

  // ============================================================================
  // FLOATING CHAMPAGNE GOLD PARTICLES
  // ============================================================================
  const maxParticleCount =
    initialTier === 'high' ? 190 : initialTier === 'balanced' ? 120 : 75;
  const particlePositions = new Float32Array(maxParticleCount * 3);
  const particleSeeds = new Float32Array(maxParticleCount * 3);

  for (let i = 0; i < maxParticleCount; i++) {
    const idx = i * 3;
    particlePositions[idx] = (Math.random() - 0.5) * 8.4;
    particlePositions[idx + 1] = (Math.random() - 0.5) * 6.0;
    particlePositions[idx + 2] = -1.2 + Math.random() * 4.0;

    particleSeeds[idx] = 0.14 + Math.random() * 0.32; // upward drift speed
    particleSeeds[idx + 1] = Math.random() * Math.PI * 2; // sway phase
    particleSeeds[idx + 2] = 0.28 + Math.random() * 0.48; // sway radius
  }

  const particleGeom = track(new THREE.BufferGeometry());
  particleGeom.setAttribute(
    'position',
    new THREE.BufferAttribute(particlePositions, 3)
  );

  const particleMat = track(
    new THREE.PointsMaterial({
      map: particleTexture,
      color: 0xffe4a8,
      size: initialTier === 'eco' ? 0.18 : 0.14,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const particles = new THREE.Points(particleGeom, particleMat);
  scene.add(particles);

  // Pre-warm shaders on GPU devices
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // ============================================================================
  // INTERACTION & ADAPTIVE PERFORMANCE STATE
  // ============================================================================
  let pointerX = 0;
  let pointerY = 0;
  let dampedPointerX = 0;
  let dampedPointerY = 0;
  let isTabHidden = document.hidden;
  let firstFrameNotified = false;
  let currentTier: SceneQualityTier = initialTier;

  // Adaptive FPS sampling during active GPU rendering
  let perfFrames = 0;
  let perfElapsed = 0;
  let perfChecked = false;

  const handlePointerMove = (e: PointerEvent) => {
    if (reducedMotion || window.innerWidth < 768) return;
    pointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
    pointerY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
  };

  const handleResize = () => {
    if (disposed) return;
    const width = Math.max(container.clientWidth, window.innerWidth, 1);
    const height = Math.max(container.clientHeight, window.innerHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getPixelRatioForTier(currentTier));
    renderer.setSize(width, height, false);
    if (reducedMotion) {
      renderFrame(0);
    }
  };

  const handleVisibilityChange = () => {
    isTabHidden = document.hidden;
    if (!isTabHidden && !reducedMotion && !disposed) {
      clock.getDelta(); // reset delta spike on resume
      scheduleNextFrame();
    }
  };

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    stopLoop();
    onWebGLError?.();
  };

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

  // ============================================================================
  // RENDER & ANIMATION LOOP
  // ============================================================================
  const clock = new THREE.Clock();
  let frameId = 0;
  let timeoutId = 0;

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

  function updateScene(elapsed: number, delta: number) {
    // Smooth pointer parallax damping
    dampedPointerX = THREE.MathUtils.damp(dampedPointerX, pointerX, 2.2, delta);
    dampedPointerY = THREE.MathUtils.damp(dampedPointerY, pointerY, 2.2, delta);

    // Slow cinematic camera breathing + parallax depth
    const camZBase = window.innerWidth < 640 ? 5.85 : 5.15;
    _targetCamPos.set(
      Math.sin(elapsed * 0.22) * 0.36 + dampedPointerX * 0.28,
      0.28 + Math.cos(elapsed * 0.18) * 0.14 - dampedPointerY * 0.16,
      camZBase + Math.sin(elapsed * 0.15) * 0.22
    );
    camera.position.lerp(_targetCamPos, Math.min(1, delta * 3.5 + 0.08));
    camera.lookAt(_lookAtTarget);

    // Gentle feminine presence breathing & head poise
    silhouetteGroup.position.y = -0.45 + Math.sin(elapsed * 0.85) * 0.018;
    headPivot.rotation.y = Math.sin(elapsed * 0.48) * 0.11;
    headPivot.rotation.z = Math.sin(elapsed * 0.35 + 0.8) * 0.042;
    headPivot.rotation.x = Math.sin(elapsed * 0.62) * 0.025;

    // Silky flowing hair wave motion
    for (let i = 0; i < hairStrands.length; i++) {
      const s = hairStrands[i];
      const wave = Math.sin(elapsed * s.speed + s.phase);
      const secondary = Math.cos(elapsed * (s.speed * 0.7) + s.phase);
      s.mesh.rotation.z = s.baseRotZ + wave * s.ampZ;
      s.mesh.rotation.x = s.baseRotX + secondary * s.ampX;
    }

    // Golden light sweep across dark mirror glass + rim lights + luminous halo circles
    sweepUniforms.uTime.value = elapsed;
    rimLightRight.position.x = 2.0 + Math.sin(elapsed * 0.38) * 0.7;
    rimLightRight.position.y = 1.15 + Math.cos(elapsed * 0.31) * 0.45;
    mirrorBackGlow.intensity = 4.0 + Math.sin(elapsed * 0.75) * 0.65;
    outerHaloRingMat.opacity = 0.36 + Math.sin(elapsed * 0.65) * 0.09;
    innerHaloRingMat.opacity = 0.28 + Math.cos(elapsed * 0.8) * 0.08;
    outerHaloRing.rotation.z = elapsed * 0.04;
    innerHaloRing.rotation.z = -elapsed * 0.05;

    // Champagne floating particles
    if (delta > 0) {
      const posAttr = particleGeom.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const activeCount = particleGeom.drawRange.count === Infinity
        ? maxParticleCount
        : Math.min(maxParticleCount, particleGeom.drawRange.count);

      for (let i = 0; i < activeCount; i++) {
        const idx = i * 3;
        const speed = particleSeeds[idx];
        const phase = particleSeeds[idx + 1];
        const radius = particleSeeds[idx + 2];

        arr[idx + 1] += speed * delta;
        arr[idx] += Math.sin(elapsed * 0.7 + phase) * radius * delta * 0.35;

        if (arr[idx + 1] > 3.1) {
          arr[idx + 1] = -2.9;
          arr[idx] = (Math.random() - 0.5) * 8.4;
        }
      }
      posAttr.needsUpdate = true;
    }
  }

  function renderFrame(elapsed: number, delta = 0) {
    if (disposed) return;
    updateScene(elapsed, delta);
    renderer.render(scene, camera);
    if (!firstFrameNotified) {
      firstFrameNotified = true;
      onFirstFrame?.();
    }
  }

  function scheduleNextFrame() {
    if (disposed || reducedMotion || isTabHidden) return;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  function tick() {
    if (disposed || reducedMotion || isTabHidden) return;
    const rawDelta = clock.getDelta();
    const delta = Math.min(rawDelta, 0.08);
    const elapsed = clock.getElapsedTime();

    // Adaptive FPS downscaling for low-end mobile/tablet GPUs
    if (!isSoftwareGl && !perfChecked && currentTier !== 'eco') {
      perfFrames += 1;
      perfElapsed += rawDelta;
      if (perfFrames >= 45) {
        const avgFps = perfFrames / Math.max(perfElapsed, 0.001);
        if (avgFps < 30) {
          currentTier = 'eco';
          renderer.setPixelRatio(getPixelRatioForTier('eco'));
          particleGeom.setDrawRange(0, Math.min(75, maxParticleCount));
          sweepUniforms.uIntensity.value = 0.95;
        }
        perfChecked = true;
      }
    }

    renderFrame(elapsed, delta);
    scheduleNextFrame();
  }

  // Initial pose & frame
  if (reducedMotion) {
    renderFrame(0.6, 0);
  } else {
    renderFrame(0.2, 0.016);
    scheduleNextFrame();
  }

  return {
    setReducedMotion: (nextReduced: boolean) => {
      if (disposed || reducedMotion === nextReduced) return;
      reducedMotion = nextReduced;
      stopLoop();
      if (reducedMotion) {
        renderFrame(clock.getElapsedTime(), 0);
      } else {
        clock.getDelta();
        scheduleNextFrame();
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      stopLoop();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
