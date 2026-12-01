import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  OpeningIntroController,
  OpeningIntroOptions,
  OpeningStage,
} from './openingIntro3D';

export interface GalleryOpeningOptions extends OpeningIntroOptions {
  modelId: number;
}

const _camTarget = new THREE.Vector3(0, 0.12, 0);
const _camPos = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _dummyEuler = new THREE.Euler();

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

function createSoftGlowSprite(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const g = ctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, 'rgba(255, 252, 240, 1)');
    g.addColorStop(0.24, 'rgba(245, 212, 142, 0.92)');
    g.addColorStop(0.58, 'rgba(212, 175, 55, 0.28)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPetalGeometry(width = 0.24, length = 0.72): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width, length * 0.28, width * 0.85, length * 0.82, 0, length);
  s.bezierCurveTo(-width * 0.85, length * 0.82, -width, length * 0.28, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 16,
  });
  return g;
}

function createShieldGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.92);
  s.quadraticCurveTo(0.55, 0.88, 0.78, 0.68);
  s.bezierCurveTo(0.8, 0.05, 0.56, -0.58, 0, -0.96);
  s.bezierCurveTo(-0.56, -0.58, -0.8, 0.05, -0.78, 0.68);
  s.quadraticCurveTo(-0.55, 0.88, 0, 0.92);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 4,
    curveSegments: 24,
  });
  g.center();
  return g;
}

function createDiamondShapeGeometry(scale = 0.65): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, scale * 1.15);
  s.lineTo(scale * 0.72, 0);
  s.lineTo(0, -scale * 1.15);
  s.lineTo(-scale * 0.72, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  g.center();
  return g;
}

function createPerfumeBottleGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.8),
    new THREE.Vector2(0.52, -0.8),
    new THREE.Vector2(0.62, -0.62),
    new THREE.Vector2(0.56, 0.25),
    new THREE.Vector2(0.32, 0.44),
    new THREE.Vector2(0.18, 0.5),
    new THREE.Vector2(0.18, 0.68),
    new THREE.Vector2(0.24, 0.72),
    new THREE.Vector2(0.0, 0.72),
  ];
  return new THREE.LatheGeometry(pts, 10);
}

function createSerumDropGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = -0.65 + t * 1.35;
    const r = Math.sin(t * Math.PI) * (1 - t * 0.52) * 0.56;
    pts.push(new THREE.Vector2(Math.max(0, r), y));
  }
  return new THREE.LatheGeometry(pts, 32);
}

function createRibbonTube(
  turns: number,
  radiusX: number,
  radiusY: number,
  height: number,
  phase: number,
  tubeRadius: number,
  segCount: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const count = 36;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const a = t * Math.PI * 2 * turns + phase;
    pts.push(
      new THREE.Vector3(
        Math.cos(a) * radiusX,
        (t - 0.5) * height,
        Math.sin(a) * radiusY
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segCount, tubeRadius, 8, false);
}

type PoseUpdater = (
  seqTime: number,
  elapsed: number,
  delta: number,
  reveal: number,
  exitFade: number,
  camPos: THREE.Vector3,
  camTarget: THREE.Vector3
) => void;

export function createGalleryOpeningScene(
  options: GalleryOpeningOptions
): OpeningIntroController {
  const {
    container,
    mode,
    modelId,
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
  renderer.toneMappingExposure = 1.2;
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
  scene.fog = new THREE.FogExp2(0x030204, 0.06);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTex = track(pmrem.fromScene(roomEnv, 0.04));
  scene.environment = envTex.texture;
  roomEnv.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 45);
  const baseZ = initW < initH ? 6.5 : 5.0;
  camera.position.set(0, 0.2, baseZ);

  // Studio lights
  const hemi = new THREE.HemisphereLight(0x473621, 0x050406, 0.75);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffe6b3, 2.5);
  keyLight.position.set(2.4, 3.2, 4.0);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0xe5c484, 4.8, 13, 1.4);
  rimLight.position.set(-2.2, 1.1, 2.2);
  scene.add(rimLight);

  // Shared luxury material library
  const goldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe5c484,
      metalness: 0.96,
      roughness: 0.15,
      clearcoat: 0.8,
      emissive: 0x3b2708,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 1,
    })
  );

  const champagneMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8e5be,
      metalness: 0.92,
      roughness: 0.11,
      clearcoat: 0.9,
      emissive: 0x5c4012,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 1,
    })
  );

  const roseGoldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xebb99b,
      metalness: 0.88,
      roughness: 0.19,
      clearcoat: 0.75,
      emissive: 0x452212,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 1,
    })
  );

  const pearlMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfcf4e8,
      metalness: 0.15,
      roughness: 0.12,
      clearcoat: 1.0,
      iridescence: 0.85,
      emissive: 0x3d3020,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 1,
    })
  );

  const obsidianMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b0a0e,
      metalness: 0.35,
      roughness: 0.14,
      clearcoat: 1.0,
      transparent: true,
      opacity: 1,
    })
  );

  const crystalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff3d8,
      metalness: 0.25,
      roughness: 0.06,
      clearcoat: 1.0,
      emissive: 0x6b4f1b,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.82,
    })
  );

  const spriteTex = track(createSoftGlowSprite());
  const stageGroup = new THREE.Group();
  stageGroup.position.set(0, mode === 'preview' ? 0.22 : 0.4, 0);
  scene.add(stageGroup);

  const id = Math.max(2, Math.min(30, Math.trunc(modelId)));
  let updateModel: PoseUpdater;

  // Helper: subtle ambient dust present lightly in most scenes
  const addAmbientDust = (count: number, spread = 3.2) => {
    const c = isLowPower ? Math.round(count * 0.55) : count;
    const arr = new Float32Array(c * 3);
    for (let i = 0; i < c; i++) {
      arr[i * 3] = (Math.random() - 0.5) * spread * 2;
      arr[i * 3 + 1] = (Math.random() - 0.5) * spread * 1.4;
      arr[i * 3 + 2] = (Math.random() - 0.5) * spread - 0.5;
    }
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const m = track(
      new THREE.PointsMaterial({
        map: spriteTex,
        color: 0xf7e1b5,
        size: 0.085,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const pts = new THREE.Points(g, m);
    scene.add(pts);
    return { pts, mat: m };
  };

  // ============================================================================
  // BESPOKE 3D MODELS (02 .. 30) — EACH WITH UNIQUE GEOMETRY & CHOREOGRAPHY
  // ============================================================================
  switch (id) {
    // 02 — Cascata de Pó de Ouro
    case 2: {
      const count = isLowPower ? 120 : 240;
      const pos = new Float32Array(count * 3);
      const seeds = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.25 + Math.random() * 1.9;
        seeds[i * 3] = a;
        seeds[i * 3 + 1] = r;
        seeds[i * 3 + 2] = Math.random() * 4;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = 2.0 - seeds[i * 3 + 2];
        pos[i * 3 + 2] = Math.sin(a) * r * 0.65;
      }
      const pGeom = track(new THREE.BufferGeometry());
      pGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pMat = track(
        new THREE.PointsMaterial({
          map: spriteTex,
          color: 0xffe49e,
          size: 0.14,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      scene.add(new THREE.Points(pGeom, pMat));

      const rings = [0.45, 0.82, 1.18].map((r) => {
        const rg = track(new THREE.TorusGeometry(r, 0.018, 12, 64));
        const rm = new THREE.Mesh(rg, goldMat);
        rm.rotation.x = Math.PI / 2.2;
        stageGroup.add(rm);
        return rm;
      });

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const attr = pGeom.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < count; i++) {
          const a = seeds[i * 3] + elapsed * 0.45;
          const r = seeds[i * 3 + 1] * (1.15 - reveal * 0.35);
          const fall = ((seeds[i * 3 + 2] + elapsed * 1.5) % 4.0) - 2.0;
          arr[i * 3] = Math.cos(a) * r;
          arr[i * 3 + 1] = -fall;
          arr[i * 3 + 2] = Math.sin(a) * r * 0.65;
        }
        attr.needsUpdate = true;
        pMat.opacity = 0.92 * fade;
        rings.forEach((rg, idx) => {
          const rProg = THREE.MathUtils.smoothstep(seq, 0.4 + idx * 0.3, 1.9 + idx * 0.25);
          rg.scale.setScalar(0.3 + rProg * 0.7);
          rg.rotation.z = elapsed * (idx % 2 === 0 ? 0.55 : -0.45);
          rg.position.y = -0.35 + idx * 0.18 * rProg;
        });
        goldMat.opacity = reveal * fade;
        camP.set(0, 1.4 - reveal * 1.15, baseZ + 0.4 - reveal * 0.6);
      };
      break;
    }

    // 03 — Hélice Dupla Couture
    case 3: {
      const dust = addAmbientDust(90);
      const segs = isLowPower ? 56 : 84;
      const g1 = track(createRibbonTube(2.2, 0.62, 0.62, 2.7, 0, 0.032, segs));
      const g2 = track(createRibbonTube(2.2, 0.62, 0.62, 2.7, Math.PI, 0.028, segs));
      const m1 = new THREE.Mesh(g1, goldMat);
      const m2 = new THREE.Mesh(g2, champagneMat);
      stageGroup.add(m1, m2);

      const orbGeom = track(new THREE.OctahedronGeometry(0.065, 0));
      const orbs = Array.from({ length: 7 }, (_, idx) => {
        const o = new THREE.Mesh(orbGeom, crystalMat);
        o.position.y = (idx - 3) * 0.34;
        stageGroup.add(o);
        return o;
      });

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = elapsed * 0.95;
        stageGroup.rotation.z = Math.sin(elapsed * 0.5) * 0.22;
        stageGroup.scale.set(1, 0.2 + reveal * 0.8, 1);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        crystalMat.opacity = reveal * fade * 0.9;
        dust.mat.opacity = 0.65 * fade;
        orbs.forEach((o, i) => {
          o.rotation.y = elapsed * 1.5 + i;
          o.scale.setScalar(reveal * (0.85 + 0.2 * Math.sin(elapsed * 2 + i)));
        });
        camP.set(Math.sin(elapsed * 0.4) * 0.4, 0.15, baseZ - reveal * 0.45);
      };
      break;
    }

    // 04 — Vórtice Solar Champagne
    case 4: {
      const count = isLowPower ? 100 : 190;
      const pPos = new Float32Array(count * 3);
      const pInfo = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pInfo[i * 3] = Math.random() * Math.PI * 2;
        pInfo[i * 3 + 1] = 0.3 + Math.random() * 2.4;
        pInfo[i * 3 + 2] = 0.8 + Math.random() * 1.4;
      }
      const pGeom = track(new THREE.BufferGeometry());
      pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = track(
        new THREE.PointsMaterial({
          map: spriteTex,
          color: 0xffe2a6,
          size: 0.12,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      scene.add(new THREE.Points(pGeom, pMat));

      const rayGeom = track(new THREE.ConeGeometry(0.11, 2.2, 8, 1, true));
      const rayMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xf7dba0,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      const rays = Array.from({ length: 8 }, (_, idx) => {
        const r = new THREE.Mesh(rayGeom, rayMat);
        const ang = (idx / 8) * Math.PI * 2;
        r.rotation.z = ang;
        r.position.set(-Math.sin(ang) * 0.9, Math.cos(ang) * 0.9, -0.2);
        stageGroup.add(r);
        return r;
      });
      const core = new THREE.Mesh(
        track(new THREE.IcosahedronGeometry(0.28, 1)),
        champagneMat
      );
      stageGroup.add(core);

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const collapse = THREE.MathUtils.smoothstep(seq, 0.2, 2.0);
        const attr = pGeom.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < count; i++) {
          const a = pInfo[i * 3] + elapsed * pInfo[i * 3 + 2] * 1.6;
          const rad = pInfo[i * 3 + 1] * (1.2 - collapse * 0.72);
          arr[i * 3] = Math.cos(a) * rad;
          arr[i * 3 + 1] = Math.sin(a) * rad * 0.75 + 0.3;
          arr[i * 3 + 2] = -collapse * 0.8 + Math.sin(a * 2) * 0.4;
        }
        attr.needsUpdate = true;
        pMat.opacity = 0.9 * fade;
        rayMat.opacity = 0.28 * collapse * fade;
        stageGroup.rotation.z = elapsed * 0.28;
        core.scale.setScalar(0.2 + collapse * 0.85);
        core.rotation.y = elapsed * 1.2;
        champagneMat.opacity = reveal * fade;
        rays.forEach((r, idx) => {
          r.scale.set(1, 0.2 + collapse * (0.75 + 0.2 * Math.sin(elapsed * 2 + idx)), 1);
        });
        camP.set(0, 0.2, baseZ - collapse * 0.65);
      };
      break;
    }

    // 05 — Brasão Imperial da Coroa
    case 5: {
      const dust = addAmbientDust(70);
      const shield = new THREE.Mesh(track(createShieldGeometry()), obsidianMat);
      const rim = new THREE.Mesh(track(createShieldGeometry()), goldMat);
      rim.scale.set(1.09, 1.07, 0.65);
      rim.position.z = -0.02;

      const crownG = track(new THREE.TorusGeometry(0.42, 0.032, 12, 32, Math.PI * 0.78));
      const crown = new THREE.Mesh(crownG, champagneMat);
      crown.position.set(0, 0.85, 0.05);
      crown.rotation.z = Math.PI * 0.11;

      const jewelG = track(new THREE.OctahedronGeometry(0.08, 0));
      const jewel = new THREE.Mesh(jewelG, champagneMat);
      jewel.position.set(0, 0.05, 0.12);

      const spotBeamG = track(new THREE.ConeGeometry(0.85, 4.6, 18, 1, true));
      const spotBeamMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xf5d694,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      const beamL = new THREE.Mesh(spotBeamG, spotBeamMat);
      beamL.position.set(-1.35, 1.25, -0.35);
      beamL.rotation.z = -0.62;
      const beamR = new THREE.Mesh(spotBeamG, spotBeamMat);
      beamR.position.set(1.35, 1.25, -0.35);
      beamR.rotation.z = 0.62;

      stageGroup.add(rim, shield, crown, jewel, beamL, beamR);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.28;
        stageGroup.scale.setScalar(0.65 + reveal * 0.35);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        obsidianMat.opacity = reveal * fade;
        spotBeamMat.opacity = 0.14 * reveal * fade;
        beamL.rotation.z = -0.6 + Math.sin(elapsed * 1.1) * 0.18;
        beamR.rotation.z = 0.6 - Math.sin(elapsed * 1.1) * 0.18;
        dust.mat.opacity = 0.55 * fade;
        camP.set(Math.sin(elapsed * 0.3) * 0.25, 0.22, baseZ - reveal * 0.45);
      };
      break;
    }

    // 06 — Selo Real em Ouro Escovado
    case 6: {
      const dust = addAmbientDust(65);
      const disc = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.92, 0.92, 0.12, 48)),
        goldMat
      );
      disc.rotation.x = Math.PI / 2;
      const outerGear = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.98, 0.045, 10, 32)),
        champagneMat
      );
      const innerRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.72, 0.022, 12, 48)),
        champagneMat
      );
      innerRing.position.z = 0.07;

      // Sculpted 3D Monogram "L"
      const lBarV = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.68, 0.08)), champagneMat);
      lBarV.position.set(-0.14, 0.02, 0.09);
      const lBarH = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.1, 0.08)), champagneMat);
      lBarH.position.set(0.02, -0.27, 0.09);

      stageGroup.add(disc, outerGear, innerRing, lBarV, lBarH);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = (1 - reveal) * 1.9 + Math.sin(elapsed * 0.7) * 0.24;
        stageGroup.rotation.x = Math.cos(elapsed * 0.5) * 0.08;
        stageGroup.scale.setScalar(0.55 + reveal * 0.45);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.5 * fade;
        camP.set(0, 0.18, baseZ - reveal * 0.55);
      };
      break;
    }

    // 07 — Escudo Art Déco Diamantado
    case 7: {
      const dust = addAmbientDust(70);
      const diamond = new THREE.Mesh(track(createDiamondShapeGeometry(0.55)), champagneMat);
      const leftDoor = new THREE.Group();
      const rightDoor = new THREE.Group();
      [0, 1, 2].forEach((i) => {
        const barG = track(new THREE.BoxGeometry(0.07, 1.5 - i * 0.28, 0.06));
        const bL = new THREE.Mesh(barG, goldMat);
        bL.position.set(-0.26 - i * 0.18, 0, 0);
        leftDoor.add(bL);
        const bR = new THREE.Mesh(barG, goldMat);
        bR.position.set(0.26 + i * 0.18, 0, 0);
        rightDoor.add(bR);
      });
      const arch = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.95, 0.022, 10, 48, Math.PI)),
        goldMat
      );
      stageGroup.add(diamond, leftDoor, rightDoor, arch);

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const open = THREE.MathUtils.smoothstep(seq, 0.5, 2.1);
        leftDoor.position.x = -open * 0.52;
        rightDoor.position.x = open * 0.52;
        diamond.rotation.y = elapsed * 1.05;
        diamond.scale.setScalar(0.35 + open * 0.65);
        arch.scale.setScalar(0.6 + open * 0.4);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.55 * fade;
        camP.set(0, 0.15, baseZ - open * 0.5);
      };
      break;
    }

    // 08 — Medalhão Lunisolar
    case 8: {
      const dust = addAmbientDust(75);
      const crescentG = track(new THREE.TorusGeometry(0.86, 0.045, 16, 56, Math.PI * 1.25));
      const crescent1 = new THREE.Mesh(crescentG, goldMat);
      const crescent2 = new THREE.Mesh(crescentG, champagneMat);
      crescent2.rotation.z = Math.PI;
      const sunCore = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 24, 24)), champagneMat);
      const halo = new THREE.Mesh(track(new THREE.RingGeometry(0.55, 0.61, 48)), goldMat);
      stageGroup.add(crescent1, crescent2, sunCore, halo);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        crescent1.rotation.z = elapsed * 0.75;
        crescent2.rotation.z = Math.PI - elapsed * 0.75;
        sunCore.scale.setScalar(0.4 + reveal * 0.65 + Math.sin(elapsed * 2.5) * 0.04);
        halo.scale.setScalar(0.5 + reveal * 0.75);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.6 * fade;
        camP.set(Math.sin(elapsed * 0.35) * 0.25, 0.2, baseZ - reveal * 0.45);
      };
      break;
    }

    // 09 — Lótus Champagne Desabrochando
    case 9: {
      const dust = addAmbientDust(80);
      const petalG = track(createPetalGeometry(0.26, 0.85));
      const outerPetals: THREE.Mesh[] = [];
      const innerPetals: THREE.Mesh[] = [];

      for (let i = 0; i < 8; i++) {
        const p = new THREE.Mesh(petalG, roseGoldMat);
        p.rotation.y = (i / 8) * Math.PI * 2;
        stageGroup.add(p);
        outerPetals.push(p);
      }
      for (let i = 0; i < 8; i++) {
        const p = new THREE.Mesh(petalG, champagneMat);
        p.rotation.y = (i / 8) * Math.PI * 2 + Math.PI / 8;
        p.scale.setScalar(0.75);
        stageGroup.add(p);
        innerPetals.push(p);
      }
      const center = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 20, 20)), goldMat);
      stageGroup.add(center);

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const bloom = THREE.MathUtils.smoothstep(seq, 0.4, 2.4);
        stageGroup.rotation.y = elapsed * 0.35;
        stageGroup.position.y = mode === 'preview' ? 0.05 : 0.18;
        outerPetals.forEach((p) => {
          p.rotation.x = 0.25 + bloom * 0.85;
        });
        innerPetals.forEach((p) => {
          p.rotation.x = 0.12 + bloom * 0.52;
        });
        roseGoldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        goldMat.opacity = reveal * fade;
        dust.mat.opacity = 0.65 * fade;
        camP.set(0, 1.35 - bloom * 0.55, baseZ - bloom * 0.45);
      };
      break;
    }

    // 10 — Chuva de Pétalas de Seda
    case 10: {
      const pCount = isLowPower ? 26 : 46;
      const petalG = track(createPetalGeometry(0.17, 0.36));
      const inst = new THREE.InstancedMesh(petalG, roseGoldMat, pCount);
      inst.frustumCulled = false;
      scene.add(inst);

      const seeds = Array.from({ length: pCount }, () => ({
        x: (Math.random() - 0.5) * 4.4,
        y: Math.random() * 4.4,
        z: (Math.random() - 0.5) * 2.2,
        speed: 0.45 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        scale: 0.75 + Math.random() * 0.5,
      }));

      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.88, 0.02, 12, 64)), goldMat);
      stageGroup.add(ring);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        seeds.forEach((s, i) => {
          const y = 2.2 - ((s.y + elapsed * s.speed) % 4.4);
          _dummyPos.set(
            s.x + Math.sin(elapsed * 1.2 + s.phase) * 0.35,
            y,
            s.z + Math.cos(elapsed * 0.9 + s.phase) * 0.25
          );
          _dummyEuler.set(
            elapsed * 0.8 + s.phase,
            elapsed * 1.1 + s.phase,
            Math.sin(elapsed + s.phase) * 0.6
          );
          _dummyQuat.setFromEuler(_dummyEuler);
          _dummyScale.setScalar(s.scale * (0.5 + 0.5 * reveal));
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          inst.setMatrixAt(i, _dummyMat);
        });
        inst.instanceMatrix.needsUpdate = true;
        roseGoldMat.opacity = reveal * fade;
        goldMat.opacity = reveal * fade;
        ring.scale.setScalar(0.55 + reveal * 0.45);
        ring.rotation.y = Math.sin(elapsed * 0.6) * 0.25;
        camP.set(0, 0.2, baseZ - reveal * 0.35);
      };
      break;
    }

    // 11 — Rosa Dourada em Espiral
    case 11: {
      const dust = addAmbientDust(65);
      const petalG = track(createPetalGeometry(0.22, 0.56));
      const petals: Array<{ mesh: THREE.Mesh; radius: number; angle: number; tilt: number }> = [];
      const n = isLowPower ? 18 : 26;
      const goldenAngle = 2.39996;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(petalG, i % 2 === 0 ? roseGoldMat : champagneMat);
        const angle = i * goldenAngle;
        const radius = 0.08 + Math.sqrt(i / n) * 0.58;
        m.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        m.rotation.y = -angle + Math.PI / 2;
        stageGroup.add(m);
        petals.push({ mesh: m, radius, angle, tilt: 0.22 + (i / n) * 0.95 });
      }

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const unfurl = THREE.MathUtils.smoothstep(seq, 0.3, 2.2);
        stageGroup.rotation.x = 0.85 - unfurl * 0.22;
        stageGroup.rotation.y = elapsed * 0.42;
        petals.forEach((p, idx) => {
          p.mesh.rotation.x = p.tilt * unfurl;
          p.mesh.scale.setScalar(THREE.MathUtils.clamp(unfurl * 1.3 - idx * 0.025, 0.1, 1));
        });
        roseGoldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.55 * fade;
        camP.set(0, 0.55, baseZ - unfurl * 0.55);
      };
      break;
    }

    // 12 — Jardim Etéreo de Orquídeas
    case 12: {
      const dust = addAmbientDust(95);
      const pGeom = track(createPetalGeometry(0.28, 0.78));
      const angles = [0, 1.15, -1.15, 2.35, -2.35];
      const petals = angles.map((a, idx) => {
        const m = new THREE.Mesh(pGeom, idx === 0 ? champagneMat : roseGoldMat);
        m.rotation.z = a;
        m.scale.set(idx > 2 ? 0.82 : 1, idx === 0 ? 1.05 : 0.95, 1);
        stageGroup.add(m);
        return m;
      });
      const lip = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 20, 20)), goldMat);
      lip.scale.set(1.15, 0.8, 0.7);
      lip.position.z = 0.1;
      stageGroup.add(lip);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.32;
        stageGroup.position.y = (mode === 'preview' ? 0.22 : 0.4) + Math.sin(elapsed * 1.1) * 0.08;
        petals.forEach((p, i) => {
          p.rotation.x = Math.sin(elapsed * 1.2 + i) * 0.09 + 0.14;
        });
        stageGroup.scale.setScalar(0.5 + reveal * 0.5);
        roseGoldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        goldMat.opacity = reveal * fade;
        dust.mat.opacity = 0.75 * fade;
        camP.set(0, 0.22, baseZ - reveal * 0.4);
      };
      break;
    }

    // 13 — Prisma de Cristal Facetado
    case 13: {
      const dust = addAmbientDust(70);
      const body = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.38, 0.38, 1.15, 6)),
        crystalMat
      );
      const capT = new THREE.Mesh(track(new THREE.ConeGeometry(0.38, 0.48, 6)), crystalMat);
      capT.position.y = 0.815;
      const capB = new THREE.Mesh(track(new THREE.ConeGeometry(0.38, 0.48, 6)), crystalMat);
      capB.position.y = -0.815;
      capB.rotation.x = Math.PI;
      const cage = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.75, 0.018, 12, 48)),
        goldMat
      );
      stageGroup.add(body, capT, capB, cage);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = elapsed * 0.85;
        stageGroup.rotation.z = Math.sin(elapsed * 0.5) * 0.18;
        cage.rotation.x = elapsed * 0.65;
        stageGroup.scale.setScalar(0.55 + reveal * 0.45);
        crystalMat.opacity = 0.85 * reveal * fade;
        goldMat.opacity = reveal * fade;
        dust.mat.opacity = 0.6 * fade;
        camP.set(Math.sin(elapsed * 0.4) * 0.3, 0.18, baseZ - reveal * 0.55);
      };
      break;
    }

    // 14 — Constelação de Diamantes
    case 14: {
      const nodeCount = 16;
      const gemG = track(new THREE.OctahedronGeometry(0.085, 0));
      const nodes: THREE.Vector3[] = [];
      const gems = Array.from({ length: nodeCount }, (_, idx) => {
        const a = (idx / nodeCount) * Math.PI * 2;
        const r = 0.45 + (idx % 3) * 0.38;
        const p = new THREE.Vector3(
          Math.cos(a) * r,
          Math.sin(a) * r * 0.72,
          ((idx % 5) - 2) * 0.25
        );
        nodes.push(p);
        const m = new THREE.Mesh(gemG, champagneMat);
        m.position.copy(p);
        stageGroup.add(m);
        return m;
      });

      const linePts: number[] = [];
      for (let i = 0; i < nodeCount; i++) {
        const next = nodes[(i + 1) % nodeCount];
        const opp = nodes[(i + 5) % nodeCount];
        linePts.push(nodes[i].x, nodes[i].y, nodes[i].z, next.x, next.y, next.z);
        linePts.push(nodes[i].x, nodes[i].y, nodes[i].z, opp.x, opp.y, opp.z);
      }
      const lGeom = track(new THREE.BufferGeometry());
      lGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
      const lMat = track(
        new THREE.LineBasicMaterial({
          color: 0xe5c484,
          transparent: true,
          opacity: 0.65,
        })
      );
      stageGroup.add(new THREE.LineSegments(lGeom, lMat));

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = elapsed * 0.4;
        stageGroup.rotation.x = Math.sin(elapsed * 0.35) * 0.15;
        gems.forEach((g, idx) => {
          g.rotation.y = elapsed * 1.4 + idx;
          g.scale.setScalar(reveal * (0.75 + 0.3 * Math.sin(elapsed * 2 + idx)));
        });
        lMat.opacity = 0.65 * reveal * fade;
        champagneMat.opacity = reveal * fade;
        camP.set(0, 0.2, baseZ - reveal * 0.5);
      };
      break;
    }

    // 15 — Caleidoscópio Áureo
    case 15: {
      const dust = addAmbientDust(60);
      const bladeG = track(createDiamondShapeGeometry(0.32));
      const ringA = new THREE.Group();
      const ringB = new THREE.Group();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const m1 = new THREE.Mesh(bladeG, goldMat);
        m1.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0);
        m1.rotation.z = a;
        ringA.add(m1);

        const m2 = new THREE.Mesh(bladeG, crystalMat);
        m2.position.set(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.08);
        m2.rotation.z = a + Math.PI / 12;
        m2.scale.setScalar(0.65);
        ringB.add(m2);
      }
      stageGroup.add(ringA, ringB);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        ringA.rotation.z = elapsed * 0.45;
        ringB.rotation.z = -elapsed * 0.68;
        ringA.scale.setScalar(0.4 + reveal * 0.6);
        ringB.scale.setScalar(0.3 + reveal * 0.7);
        goldMat.opacity = reveal * fade;
        crystalMat.opacity = 0.85 * reveal * fade;
        dust.mat.opacity = 0.5 * fade;
        camP.set(0, 0.18, baseZ - reveal * 0.45);
      };
      break;
    }

    // 16 — Aurora de Quartzo & Ouro
    case 16: {
      const dust = addAmbientDust(85);
      const ribbonG = track(new THREE.PlaneGeometry(4.2, 1.4, 36, 8));
      const posArr = ribbonG.attributes.position as THREE.BufferAttribute;
      const baseZArr = new Float32Array(posArr.count);
      for (let i = 0; i < posArr.count; i++) {
        baseZArr[i] = posArr.getZ(i);
      }
      const auroraMat = track(
        new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uFade: { value: 1 },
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
            uniform float uFade;
            void main() {
              float wave = sin(vUv.x * 8.0 + uTime * 1.8) * 0.5 + 0.5;
              float edge = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
              float ends = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
              vec3 c1 = vec3(0.95, 0.82, 0.62);
              vec3 c2 = vec3(0.89, 0.69, 0.58);
              vec3 col = mix(c2, c1, wave);
              gl_FragColor = vec4(col, edge * ends * (0.35 + wave * 0.35) * uFade);
            }
          `,
        })
      );
      const curtain = new THREE.Mesh(ribbonG, auroraMat);
      curtain.position.z = -0.4;
      stageGroup.add(curtain);

      const shards = [-0.85, 0, 0.85].map((x, idx) => {
        const s = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.12, 0.95, 6)), crystalMat);
        s.position.set(x, idx === 1 ? 0.15 : -0.05, 0.1);
        stageGroup.add(s);
        return s;
      });

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        for (let i = 0; i < posArr.count; i++) {
          const x = posArr.getX(i);
          posArr.setZ(i, baseZArr[i] + Math.sin(x * 1.4 + elapsed * 1.3) * 0.32);
        }
        posArr.needsUpdate = true;
        auroraMat.uniforms.uTime.value = elapsed;
        auroraMat.uniforms.uFade.value = reveal * fade;
        crystalMat.opacity = 0.85 * reveal * fade;
        shards.forEach((s, idx) => {
          s.rotation.y = elapsed * 0.6 + idx;
          s.position.y = (idx === 1 ? 0.15 : -0.05) + Math.sin(elapsed + idx) * 0.08;
        });
        dust.mat.opacity = 0.6 * fade;
        camP.set(0, 0.2, baseZ - reveal * 0.35);
      };
      break;
    }

    // 17 — Anel Solitário de Alta Joalheria
    case 17: {
      const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.72, 0.075, 24, 72)), goldMat);
      const gem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.24, 0)), crystalMat);
      gem.position.set(0, 0.84, 0);
      const bezel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.1, 0.18, 8)), champagneMat);
      bezel.position.set(0, 0.72, 0);
      stageGroup.add(band, bezel, gem);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = elapsed * 0.72;
        stageGroup.rotation.x = 0.28 + Math.sin(elapsed * 0.5) * 0.1;
        stageGroup.scale.setScalar(0.6 + reveal * 0.4);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        crystalMat.opacity = 0.9 * reveal * fade;
        camP.set(0, 0.28, baseZ - reveal * 0.55);
      };
      break;
    }

    // 18 — Monólito Ônix & Fio de Ouro
    case 18: {
      const slab = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 1.7, 0.1)), obsidianMat);
      const frame = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.21, 1.76, 0.06)),
        goldMat
      );
      frame.position.z = -0.01;
      const line = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 1.35, 0.12)), champagneMat);
      stageGroup.add(frame, slab, line);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = -0.32 + Math.sin(elapsed * 0.55) * 0.26;
        stageGroup.rotation.x = 0.08;
        stageGroup.scale.setScalar(0.6 + reveal * 0.4);
        obsidianMat.opacity = reveal * fade;
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        camP.set(0.25, 0.18, baseZ - reveal * 0.45);
      };
      break;
    }

    // 19 — Eclipse Dourado Minimalista
    case 19: {
      const sun = new THREE.Mesh(track(new THREE.SphereGeometry(0.74, 36, 36)), champagneMat);
      const moon = new THREE.Mesh(track(new THREE.SphereGeometry(0.71, 36, 36)), obsidianMat);
      moon.position.z = 0.12;
      const corona = new THREE.Mesh(track(new THREE.RingGeometry(0.74, 0.82, 64)), goldMat);
      stageGroup.add(sun, moon, corona);

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const align = THREE.MathUtils.smoothstep(seq, 0.2, 2.2);
        moon.position.x = (1 - align) * 1.45;
        corona.scale.setScalar(0.85 + align * 0.22 + Math.sin(elapsed * 2) * 0.02);
        champagneMat.opacity = reveal * fade;
        obsidianMat.opacity = fade;
        goldMat.opacity = align * fade;
        camP.set(0, 0.18, baseZ - align * 0.45);
      };
      break;
    }

    // 20 — Pêndulo Cinético de Precisão
    case 20: {
      const dust = addAmbientDust(55);
      const rings = Array.from({ length: 5 }, (_, idx) => {
        const g = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.32 + idx * 0.14, 0.018, 12, 48)),
          idx % 2 === 0 ? goldMat : champagneMat
        );
        stageGroup.add(g);
        return g;
      });

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        rings.forEach((r, idx) => {
          r.rotation.y = Math.sin(elapsed * 1.35 + idx * 0.42) * 0.85;
          r.rotation.x = Math.cos(elapsed * 0.9 + idx * 0.35) * 0.45;
          r.scale.setScalar(0.45 + reveal * 0.55);
        });
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.5 * fade;
        camP.set(0, 0.2, baseZ - reveal * 0.4);
      };
      break;
    }

    // 21 — Espelho Veneziano Luminoso
    case 21: {
      const dust = addAmbientDust(60);
      const mirrorGlass = new THREE.Mesh(track(new THREE.CircleGeometry(0.88, 48)), obsidianMat);
      mirrorGlass.scale.set(0.78, 1.08, 1);
      const bezel = new THREE.Mesh(track(new THREE.TorusGeometry(0.92, 0.036, 14, 64)), goldMat);
      bezel.scale.set(0.78, 1.08, 1);
      const bulbG = track(new THREE.SphereGeometry(0.038, 12, 12));
      const bulbs = Array.from({ length: 16 }, (_, idx) => {
        const a = (idx / 16) * Math.PI * 2;
        const b = new THREE.Mesh(bulbG, champagneMat);
        b.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.99, 0.04);
        stageGroup.add(b);
        return b;
      });
      stageGroup.add(mirrorGlass, bezel);

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.22;
        stageGroup.scale.setScalar(0.55 + reveal * 0.45);
        obsidianMat.opacity = 0.92 * reveal * fade;
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        bulbs.forEach((b, idx) => {
          const lit = THREE.MathUtils.smoothstep(seq, 0.3 + idx * 0.08, 0.8 + idx * 0.08);
          b.scale.setScalar(0.4 + lit * 0.8);
        });
        dust.mat.opacity = 0.55 * fade;
        camP.set(0, 0.2, baseZ - reveal * 0.45);
      };
      break;
    }

    // 22 — Frasco de Elixir & Névoa Dourada
    case 22: {
      const mistCount = isLowPower ? 70 : 140;
      const mPos = new Float32Array(mistCount * 3);
      const mSeed = new Float32Array(mistCount * 2);
      for (let i = 0; i < mistCount; i++) {
        mSeed[i * 2] = Math.random() * Math.PI * 2;
        mSeed[i * 2 + 1] = Math.random() * 2.5;
      }
      const mGeom = track(new THREE.BufferGeometry());
      mGeom.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
      const mMat = track(
        new THREE.PointsMaterial({
          map: spriteTex,
          color: 0xffe4aa,
          size: 0.13,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      stageGroup.add(new THREE.Points(mGeom, mMat));

      const bottle = new THREE.Mesh(track(createPerfumeBottleGeometry()), crystalMat);
      const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 16)), goldMat);
      collar.position.y = 0.56;
      const cap = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.38, 0.42)), champagneMat);
      cap.position.y = 0.86;
      stageGroup.add(bottle, collar, cap);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        stageGroup.rotation.y = elapsed * 0.5;
        stageGroup.scale.setScalar(0.55 + reveal * 0.45);
        const attr = mGeom.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < mistCount; i++) {
          const a = mSeed[i * 2] + elapsed * 0.9;
          const h = (mSeed[i * 2 + 1] + elapsed * 0.95) % 2.5;
          const r = 0.15 + h * 0.55;
          arr[i * 3] = Math.cos(a) * r;
          arr[i * 3 + 1] = 0.55 + h * 0.75;
          arr[i * 3 + 2] = Math.sin(a) * r;
        }
        attr.needsUpdate = true;
        mMat.opacity = 0.85 * reveal * fade;
        crystalMat.opacity = 0.82 * reveal * fade;
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        camP.set(0, 0.28, baseZ - reveal * 0.4);
      };
      break;
    }

    // 23 — Fios de Seda Capilar
    case 23: {
      const dust = addAmbientDust(60);
      const segs = isLowPower ? 40 : 68;
      const strands = Array.from({ length: 9 }, (_, idx) => {
        const yOff = (idx - 4) * 0.14;
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 16; s++) {
          const t = s / 16;
          pts.push(
            new THREE.Vector3(
              (t - 0.5) * 3.6,
              yOff + Math.sin(t * Math.PI * 2 + idx * 0.4) * 0.35,
              Math.cos(t * Math.PI * 1.5 + idx * 0.3) * 0.35
            )
          );
        }
        const g = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, 0.022, 8, false));
        const m = new THREE.Mesh(g, idx % 2 === 0 ? goldMat : champagneMat);
        stageGroup.add(m);
        return m;
      });

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        strands.forEach((m, idx) => {
          m.rotation.x = Math.sin(elapsed * 1.1 + idx * 0.25) * 0.22;
          m.position.y = Math.cos(elapsed * 0.9 + idx * 0.3) * 0.08;
        });
        stageGroup.scale.set(0.3 + reveal * 0.7, 1, 1);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.55 * fade;
        camP.set(Math.sin(elapsed * 0.3) * 0.25, 0.18, baseZ - reveal * 0.45);
      };
      break;
    }

    // 24 — Pérolas & Gota de Sérum
    case 24: {
      const dust = addAmbientDust(60);
      const drop = new THREE.Mesh(track(createSerumDropGeometry()), goldMat);
      const pearlG = track(new THREE.SphereGeometry(0.085, 18, 18));
      const orbitRing = new THREE.Group();
      const pearls = Array.from({ length: 12 }, (_, idx) => {
        const a = (idx / 12) * Math.PI * 2;
        const p = new THREE.Mesh(pearlG, pearlMat);
        p.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05);
        orbitRing.add(p);
        return p;
      });
      orbitRing.rotation.x = 0.45;
      orbitRing.rotation.z = -0.25;
      stageGroup.add(drop, orbitRing);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        drop.position.y = Math.sin(elapsed * 1.3) * 0.08;
        drop.rotation.y = elapsed * 0.65;
        orbitRing.rotation.y = elapsed * 0.85;
        stageGroup.scale.setScalar(0.55 + reveal * 0.45);
        goldMat.opacity = reveal * fade;
        pearlMat.opacity = reveal * fade;
        pearls.forEach((p, idx) => {
          p.scale.setScalar(0.85 + 0.2 * Math.sin(elapsed * 2 + idx));
        });
        dust.mat.opacity = 0.5 * fade;
        camP.set(0, 0.22, baseZ - reveal * 0.45);
      };
      break;
    }

    // 25 — Cortina de Luz de Passarela
    case 25: {
      const dust = addAmbientDust(70);
      const beamG = track(new THREE.PlaneGeometry(0.28, 3.8));
      const beamMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xf9dfa7,
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      const leftCurtain = new THREE.Group();
      const rightCurtain = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const bL = new THREE.Mesh(beamG, beamMat);
        bL.position.set(-0.22 - i * 0.28, 0, -i * 0.12);
        leftCurtain.add(bL);
        const bR = new THREE.Mesh(beamG, beamMat);
        bR.position.set(0.22 + i * 0.28, 0, -i * 0.12);
        rightCurtain.add(bR);
      }
      const floorRing = new THREE.Mesh(
        track(new THREE.RingGeometry(0.65, 1.35, 48)),
        goldMat
      );
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = -1.05;
      stageGroup.add(leftCurtain, rightCurtain, floorRing);

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const open = THREE.MathUtils.smoothstep(seq, 0.4, 2.2);
        leftCurtain.position.x = -open * 1.15;
        rightCurtain.position.x = open * 1.15;
        beamMat.opacity = (0.28 - open * 0.08) * fade;
        floorRing.scale.setScalar(0.4 + open * 0.8);
        goldMat.opacity = reveal * fade;
        dust.mat.opacity = 0.65 * fade;
        camP.set(Math.sin(elapsed * 0.3) * 0.15, 0.2, baseZ - open * 0.85);
      };
      break;
    }

    // 26 — Portal Arquitetônico em Arcos
    case 26: {
      const dust = addAmbientDust(65);
      const arches = Array.from({ length: 7 }, (_, idx) => {
        const g = track(new THREE.TorusGeometry(0.92 + idx * 0.08, 0.025, 12, 48, Math.PI));
        const m = new THREE.Mesh(g, idx % 2 === 0 ? goldMat : champagneMat);
        m.position.set(0, -0.35, 1.2 - idx * 0.65);
        stageGroup.add(m);
        return m;
      });

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const travel = THREE.MathUtils.smoothstep(seq, 0.15, 2.5);
        arches.forEach((a, idx) => {
          a.scale.setScalar(0.55 + travel * 0.55);
          a.rotation.z = Math.sin(elapsed * 0.4 + idx * 0.2) * 0.05;
        });
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.6 * fade;
        camP.set(0, 0.15, baseZ + 0.8 - travel * 2.1);
      };
      break;
    }

    // 27 — Clarão de Cinema & Íris Áurea
    case 27: {
      const dust = addAmbientDust(60);
      const flareG = track(new THREE.PlaneGeometry(5.2, 0.12));
      const flareMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xfff0cc,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const flare = new THREE.Mesh(flareG, flareMat);

      const irisBlades = Array.from({ length: 8 }, (_, idx) => {
        const g = track(new THREE.RingGeometry(0.62, 0.96, 3, 1, 0, Math.PI / 4));
        const m = new THREE.Mesh(g, goldMat);
        m.rotation.z = (idx / 8) * Math.PI * 2;
        stageGroup.add(m);
        return m;
      });
      stageGroup.add(flare);

      updateModel = (seq, elapsed, _d, reveal, fade, camP) => {
        const open = THREE.MathUtils.smoothstep(seq, 0.35, 2.0);
        flare.scale.set(0.3 + open * 1.1, 1.8 - open * 0.9, 1);
        flareMat.opacity = (0.85 - open * 0.35) * fade;
        irisBlades.forEach((b, idx) => {
          const a = (idx / 8) * Math.PI * 2 + open * 0.45;
          b.rotation.z = a;
          b.position.set(Math.cos(a) * open * 0.28, Math.sin(a) * open * 0.28, 0);
        });
        goldMat.opacity = reveal * fade;
        dust.mat.opacity = 0.5 * fade;
        camP.set(0, 0.2, baseZ - open * 0.5 + Math.sin(elapsed * 0.5) * 0.05);
      };
      break;
    }

    // 28 — Escultura Líquida de Ouro
    case 28: {
      const dust = addAmbientDust(70);
      const knot = new THREE.Mesh(
        track(new THREE.TorusKnotGeometry(0.62, 0.16, isLowPower ? 72 : 120, 20)),
        goldMat
      );
      stageGroup.add(knot);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        knot.rotation.x = elapsed * 0.55;
        knot.rotation.y = elapsed * 0.78;
        knot.scale.setScalar(0.45 + reveal * 0.55);
        goldMat.opacity = reveal * fade;
        dust.mat.opacity = 0.6 * fade;
        camP.set(Math.sin(elapsed * 0.35) * 0.25, 0.22, baseZ - reveal * 0.45);
      };
      break;
    }

    // 29 — Ondas Paramétricas Champagne
    case 29: {
      const dust = addAmbientDust(60);
      const ellipses = Array.from({ length: 14 }, (_, idx) => {
        const g = track(new THREE.TorusGeometry(0.88, 0.014, 10, 56));
        const m = new THREE.Mesh(g, idx % 2 === 0 ? goldMat : champagneMat);
        m.rotation.y = (idx / 14) * Math.PI;
        stageGroup.add(m);
        return m;
      });

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        ellipses.forEach((e, idx) => {
          e.rotation.x = Math.sin(elapsed * 1.1 + idx * 0.32) * 0.65;
          e.rotation.y = (idx / 14) * Math.PI + elapsed * 0.25;
        });
        stageGroup.scale.setScalar(0.5 + reveal * 0.5);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        dust.mat.opacity = 0.55 * fade;
        camP.set(0, 0.25, baseZ - reveal * 0.45);
      };
      break;
    }

    // 30 — Órbita Galáctica Salão da Lili
    case 30:
    default: {
      const dust = addAmbientDust(120);
      const sun = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 28, 28)), champagneMat);
      const ringDefs = [
        { r: 0.72, tiltX: 0.55, tiltZ: 0.2, speed: 0.9 },
        { r: 1.02, tiltX: -0.42, tiltZ: 0.65, speed: -0.65 },
        { r: 1.32, tiltX: 0.85, tiltZ: -0.45, speed: 0.48 },
      ];
      const moonG = track(new THREE.SphereGeometry(0.068, 16, 16));
      const orbits = ringDefs.map((cfg) => {
        const grp = new THREE.Group();
        grp.rotation.set(cfg.tiltX, 0, cfg.tiltZ);
        const t = new THREE.Mesh(track(new THREE.TorusGeometry(cfg.r, 0.014, 10, 64)), goldMat);
        t.rotation.x = Math.PI / 2;
        const moon = new THREE.Mesh(moonG, pearlMat);
        moon.position.x = cfg.r;
        grp.add(t, moon);
        stageGroup.add(grp);
        return { grp, speed: cfg.speed };
      });
      stageGroup.add(sun);

      updateModel = (_seq, elapsed, _d, reveal, fade, camP) => {
        sun.scale.setScalar(0.45 + reveal * 0.6 + Math.sin(elapsed * 2.2) * 0.04);
        orbits.forEach((o) => {
          o.grp.rotation.y = elapsed * o.speed;
        });
        stageGroup.scale.setScalar(0.5 + reveal * 0.5);
        goldMat.opacity = reveal * fade;
        champagneMat.opacity = reveal * fade;
        pearlMat.opacity = reveal * fade;
        dust.mat.opacity = 0.75 * fade;
        camP.set(Math.sin(elapsed * 0.35) * 0.25, 0.25, baseZ - reveal * 0.5);
      };
      break;
    }
  }

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // ============================================================================
  // ANIMATION & LIFECYCLE LOOP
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

    const seqTime = mode === 'preview' ? elapsed % 6.2 : elapsed;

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

    let exitFade = 1;
    if (mode === 'intro' && (exitTriggered || seqTime >= 4.4)) {
      const exitT = exitTriggered
        ? (elapsed - exitStartElapsed) / 0.65
        : (seqTime - 4.4) / 0.75;
      const clamped = THREE.MathUtils.clamp(exitT, 0, 1);
      exitFade = 1 - clamped;
      if (clamped >= 1) {
        stopLoop();
        onComplete?.();
        return;
      }
    }

    const reveal = THREE.MathUtils.smoothstep(seqTime, 0.25, 2.0);
    rimLight.position.x = Math.cos(elapsed * 0.9) * 2.2;
    rimLight.position.y = Math.sin(elapsed * 0.75) * 1.1 + 0.3;
    rimLight.intensity = 4.6 * exitFade;

    _camPos.set(0, 0.2, baseZ);
    _camTarget.set(0, 0.12, 0);
    updateModel(seqTime, elapsed, delta, reveal, exitFade, _camPos, _camTarget);

    if (delta > 0) {
      camera.position.lerp(_camPos, Math.min(1, delta * 4.5 + 0.15));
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
    renderPose(2.4, 0);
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
        renderPose(2.4, 0);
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
