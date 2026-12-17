import * as THREE from 'three';
import { FontLoader } from '../vendor/text/FontLoader.js';
import { TextGeometry } from '../vendor/text/TextGeometry.js';
import { CONFIG } from './config.js';
import { createCrystalSnowflake, createSnowfield, createSparkBurst } from './snowflakes.js';
import { NewYearFireworks } from './fireworks.js';
import { CozyHearthAndMagic } from './hearth.js';
import { AnimatedNeonGreeting } from './neon-text.js';

function easeOutCubic(x) {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
}

function easeInOutQuad(x) {
  const t = Math.min(1, Math.max(0, x));
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function angleDeltaDeg(cur, base) {
  let d = cur - base;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

// High-DPI neon-glow canvas texture helper for crisp destination banners & signature
function makeTextTexture(text, {
  width = 1024,
  height = 140,
  font = '600 32px -apple-system, BlinkMacSystemFont, sans-serif',
  color = '#fff4dc',
  letterSpacing = '8px',
  glow = 'rgba(255, 168, 86, 0.72)',
  lineColor = 'rgba(90, 232, 255, 0.85)',
  line = false,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = letterSpacing;

  // Dual-pass neon glow
  ctx.shadowColor = glow;
  ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.fillText(text, width / 2, height * 0.48);

  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 6;
  ctx.fillText(text, width / 2, height * 0.48);

  if (line) {
    ctx.shadowColor = lineColor;
    ctx.shadowBlur = 14;
    const grad = ctx.createLinearGradient(width * 0.14, 0, width * 0.86, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, lineColor);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width * 0.14, height * 0.84);
    ctx.lineTo(width * 0.86, height * 0.84);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Soft feathered warm-golden + icy halo behind each floating Polaroid
let cachedHaloTexture = null;
function getSoftHaloTexture() {
  if (cachedHaloTexture) return cachedHaloTexture;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 126);
  g.addColorStop(0, 'rgba(255, 206, 126, 0.56)');
  g.addColorStop(0.48, 'rgba(130, 214, 255, 0.25)');
  g.addColorStop(1, 'rgba(130, 214, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cachedHaloTexture = new THREE.CanvasTexture(c);
  cachedHaloTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedHaloTexture;
}

// Shared glossy glass specular reflection sweep shader (makes floating photos gleam like polished glass!)
function createGlossSheenMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: 0 },
      uHighlight: { value: 0.5 },
    },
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
      uniform float uPhase;
      uniform float uHighlight;

      void main() {
        // Soft sweeping diagonal glass reflection catching warm firelight & cool neon aurora
        float sweep = sin(uTime * 0.65 + uPhase) * 0.72 + 0.5;
        float diag = (vUv.x * 0.78 + vUv.y * 0.52);
        float band1 = exp(-pow((diag - sweep) * 7.5, 2.0)) * 0.36;
        float band2 = exp(-pow((diag - (sweep - 0.14)) * 16.0, 2.0)) * 0.18;

        // Subtle crisp glossy glass edge rim
        float edgeX = smoothstep(0.42, 0.5, abs(vUv.x - 0.5));
        float edgeY = smoothstep(0.42, 0.5, abs(vUv.y - 0.5));
        float rim = max(edgeX, edgeY) * 0.16;

        // Frosty sparkling corners near top where snow piles up
        float topFrost = smoothstep(0.76, 1.0, vUv.y) * 0.18;

        vec3 warmSpec = vec3(1.0, 0.94, 0.84);
        vec3 neonSpec = vec3(0.78, 0.94, 1.0);
        vec3 col = mix(warmSpec, neonSpec, vUv.y * 0.55);

        float alpha = (band1 + band2 + rim + topFrost) * (0.55 + uHighlight * 0.65);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.45));
      }
    `,
  });
}

// Sculpted 3D soft powdery snowcap that piles gently along the top ridge of every Polaroid!
function createPhotoSnowCap(cardW, cardH, thickness, snowMat, sparkleMat) {
  const capGroup = new THREE.Group();
  capGroup.position.set(0, cardH / 2 + 0.002, 0);

  // Soft pillowy snow mounds spanning the full top edge (organic uneven drift silhouette!)
  const puffs = [
    { x: -0.44, r: 0.044, sy: 0.58, y: -0.006 },
    { x: -0.32, r: 0.056, sy: 0.74, y: 0.002 },
    { x: -0.18, r: 0.062, sy: 0.82, y: 0.006 },
    { x: -0.04, r: 0.054, sy: 0.7,  y: 0.002 },
    { x:  0.10, r: 0.065, sy: 0.86, y: 0.007 },
    { x:  0.24, r: 0.058, sy: 0.76, y: 0.003 },
    { x:  0.37, r: 0.05,  sy: 0.66, y: -0.002 },
    { x:  0.46, r: 0.038, sy: 0.54, y: -0.008 },
  ];

  const puffGeo = new THREE.SphereGeometry(1, 12, 10);
  puffs.forEach((p) => {
    const m = new THREE.Mesh(puffGeo, snowMat);
    m.position.set(p.x * cardW, p.y, 0.004);
    m.scale.set(p.r * (cardW / 0.52), p.r * p.sy, thickness * 1.45);
    capGroup.add(m);
  });

  // Two cute tiny overhanging snow drips draping down the front top corners
  for (const side of [-1, 1]) {
    const drip = new THREE.Mesh(puffGeo, snowMat);
    drip.position.set(side * cardW * 0.44, -0.022, thickness * 0.65);
    drip.scale.set(0.026, 0.032, 0.016);
    capGroup.add(drip);
  }

  // Tiny glittering ice-crystal sparkles perched in the fresh snow drift
  const crystalGeo = new THREE.OctahedronGeometry(0.011, 0);
  [-0.28, 0.04, 0.29].forEach((fx, i) => {
    const sp = new THREE.Mesh(crystalGeo, sparkleMat);
    sp.position.set(fx * cardW, 0.028 + (i % 2) * 0.008, thickness * 0.85);
    sp.rotation.set(i, i * 0.7, 0.4);
    capGroup.add(sp);
  });

  return capGroup;
}

function makePolaroidCard(image, item, snowMat, sparkleMat) {
  const isLandscape = image.width > image.height * 1.08;
  // Generous, big, bold floating keepsake dimensions!
  const cardW = isLandscape ? 0.69 : 0.56;
  const cardH = isLandscape ? 0.59 : 0.70;

  const cw = isLandscape ? 880 : 720;
  const ch = isLandscape ? 752 : 900;
  const padX = 34;
  const padTop = 34;
  const padBottom = 118;
  const photoW = cw - padX * 2;
  const photoH = ch - padTop - padBottom;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  // Glossy warm pearl-cream Polaroid paper
  const bg = ctx.createLinearGradient(0, 0, cw, ch);
  bg.addColorStop(0, '#fffdf8');
  bg.addColorStop(0.55, '#f8f2e6');
  bg.addColorStop(1, '#ece2cf');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);

  ctx.strokeStyle = 'rgba(228, 182, 92, 0.84)';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, cw - 16, ch - 16);

  const imgRatio = image.width / image.height;
  const boxRatio = photoW / photoH;
  let sx = 0, sy = 0, sw = image.width, sh = image.height;
  if (imgRatio > boxRatio) {
    sw = image.height * boxRatio;
    sx = (image.width - sw) * 0.5;
  } else {
    sh = image.width / boxRatio;
    sy = (image.height - sh) * 0.28;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padTop, photoW, photoH);
  ctx.clip();
  ctx.drawImage(image, sx, sy, sw, sh, padX, padTop, photoW, photoH);

  // Subtle snowy frost dusting along the very top corners of the glossy print!
  const frostL = ctx.createRadialGradient(padX + 20, padTop + 10, 4, padX + 20, padTop + 10, 120);
  frostL.addColorStop(0, 'rgba(244, 250, 255, 0.55)');
  frostL.addColorStop(1, 'rgba(244, 250, 255, 0)');
  ctx.fillStyle = frostL;
  ctx.fillRect(padX, padTop, 160, 130);

  const frostR = ctx.createRadialGradient(padX + photoW - 20, padTop + 10, 4, padX + photoW - 20, padTop + 10, 130);
  frostR.addColorStop(0, 'rgba(244, 250, 255, 0.5)');
  frostR.addColorStop(1, 'rgba(244, 250, 255, 0)');
  ctx.fillStyle = frostR;
  ctx.fillRect(padX + photoW - 170, padTop, 170, 130);
  ctx.restore();

  ctx.strokeStyle = 'rgba(14, 28, 48, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, padTop, photoW, photoH);

  ctx.fillStyle = '#152842';
  ctx.font = 'italic 400 38px WinterSerif, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.location, cw / 2, ch - padBottom * 0.58);

  ctx.fillStyle = '#8b6a30';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
  ctx.fillText(item.title.toUpperCase(), cw / 2, ch - padBottom * 0.23);

  const frontTex = new THREE.CanvasTexture(canvas);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.anisotropy = 4;

  const backCanvas = document.createElement('canvas');
  backCanvas.width = 512;
  backCanvas.height = 512;
  const bctx = backCanvas.getContext('2d');
  bctx.fillStyle = '#102036';
  bctx.fillRect(0, 0, 512, 512);
  bctx.strokeStyle = 'rgba(232,199,131,0.68)';
  bctx.lineWidth = 6;
  bctx.strokeRect(24, 24, 464, 464);
  bctx.fillStyle = '#f3cb7b';
  bctx.font = 'italic 400 44px WinterSerif, Georgia, serif';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText(item.location, 256, 224);
  bctx.font = '400 22px -apple-system, sans-serif';
  bctx.fillStyle = '#cfe4fb';
  bctx.fillText('SADAKOV FAMILY · 2027', 256, 288);
  const backTex = new THREE.CanvasTexture(backCanvas);
  backTex.colorSpace = THREE.SRGBColorSpace;

  const group = new THREE.Group();
  const thickness = 0.018;
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4cc74,
    emissive: 0x6b3e0d,
    emissiveIntensity: 0.35,
    metalness: 0.78,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  // High-gloss clearcoat photo print surface!
  const frontMat = new THREE.MeshPhysicalMaterial({
    map: frontTex,
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
  });
  const backMat = new THREE.MeshPhysicalMaterial({
    map: backTex,
    roughness: 0.25,
    metalness: 0.24,
    clearcoat: 0.85,
  });

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(cardW, cardH, thickness),
    [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]
  );
  group.add(mesh);

  // Live animated glossy glass sheen layer sitting just in front of the print
  const sheenMat = createGlossSheenMaterial();
  const sheenMesh = new THREE.Mesh(new THREE.PlaneGeometry(cardW * 0.98, cardH * 0.98), sheenMat);
  sheenMesh.position.z = thickness * 0.5 + 0.0018;
  group.add(sheenMesh);

  // Sculpted 3D snowcap piling up on the top edge of the Polaroid!
  const snowCap = createPhotoSnowCap(cardW, cardH, thickness, snowMat, sparkleMat);
  group.add(snowCap);

  const glowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW * 1.44, cardH * 1.44),
    new THREE.MeshBasicMaterial({
      map: getSoftHaloTexture(),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  glowMesh.position.z = -thickness * 0.9;
  group.add(glowMesh);

  return { group, hitMesh: mesh, glowMesh, sheenMat, snowCap, frontTex, backTex };
}

function makeEngravedBaseHalo() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;

  const rad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 240);
  rad.addColorStop(0, 'rgba(255, 198, 118, 0.34)');
  rad.addColorStop(0.5, 'rgba(130, 214, 255, 0.16)');
  rad.addColorStop(1, 'rgba(10, 22, 40, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(244, 200, 120, 0.62)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 185, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([5, 11]);
  ctx.strokeStyle = 'rgba(116, 224, 255, 0.56)';
  ctx.beginPath();
  ctx.arc(cx, cy, 214, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.strokeStyle = 'rgba(255, 225, 175, 0.36)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 185, cy + Math.sin(a) * 185);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.85, 2.85),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.6;
  return { mesh, tex };
}

export class SnowflakeEngine {
  constructor(container, { onSelectItem, onFireworkBurst, onProgress } = {}) {
    this.container = container;
    this.onSelectItem = onSelectItem || (() => {});
    this.onFireworkBurst = onFireworkBurst || (() => {});
    this.onProgress = onProgress || (() => {});

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.05, 60);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Cozy warm firelight + crisp moonlight + icy neon rim
    this.scene.add(new THREE.AmbientLight(0xd9e9ff, 0.92));
    const keyLight = new THREE.DirectionalLight(0xffe0ad, 1.95);
    keyLight.position.set(2.4, 3.8, 3.2);
    this.scene.add(keyLight);
    const neonRimLight = new THREE.DirectionalLight(0x70d4ff, 1.45);
    neonRimLight.position.set(-2.8, 1.8, 2.2);
    this.scene.add(neonRimLight);
    const crownGlowLight = new THREE.PointLight(0xffb566, 1.7, 7);
    crownGlowLight.position.set(0, 1.25, 0.85);
    this.scene.add(crownGlowLight);

    this.anchorRoot = new THREE.Group();
    this.scene.add(this.anchorRoot);
    this.bloomRig = new THREE.Group();
    this.anchorRoot.add(this.bloomRig);

    // State
    this.mode = 'virtual';
    this.elapsed = 0;
    this.bloomElapsed = 0;
    this.blooming = false;
    this.flurryEnergy = 0;
    this.orbitAngle = 0;
    this.orbitVelocity = 0;
    this.cascadeOffset = 0;
    this.cascadeVelocity = 0;
    this.targetCascadeOffset = null;
    this.userYaw = 0;
    this.userPitch = 0;
    this.paused = false;
    this.disposed = false;
    this.openingSalvoFired = false;

    // Calibrated smooth gyro parallax (intuitive 3D look-around relative to comfortable holding angle)
    this.gyroBase = null;
    this.gyroTargetYaw = 0;
    this.gyroTargetPitch = 0;
    this.gyroYaw = 0;
    this.gyroPitch = 0;

    // Matrix smoothing for MindAR printed card tracking
    this.hasPose = false;
    this.targetPos = new THREE.Vector3();
    this.targetQuat = new THREE.Quaternion();
    this.targetScale = new THREE.Vector3(1, 1, 1);
    this.smoothedPos = new THREE.Vector3();
    this.smoothedQuat = new THREE.Quaternion();
    this.smoothedScale = new THREE.Vector3(1, 1, 1);

    this.photoNodes = [];
    this.flakeNodes = [];
    this.dividerNodes = [];
    this.hitTargets = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Rich layered particle magic
    this.sparkBurst = createSparkBurst(54);
    this.bloomRig.add(this.sparkBurst.points);

    this.hearth = new CozyHearthAndMagic();
    this.bloomRig.add(this.hearth.group);

    this.fireworks = new NewYearFireworks({ maxParticles: 1200, crownSparks: 190 });
    this.fireworks.onBurst = () => this.onFireworkBurst();
    this.bloomRig.add(this.fireworks.group);

    this.iceMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xe6f6ff,
      emissive: 0x3b96d6,
      emissiveIntensity: 0.42,
      metalness: 0.25,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.94,
    });
    this.goldMaterial = new THREE.MeshStandardMaterial({
      color: 0xffd57e,
      emissive: 0x8f5414,
      emissiveIntensity: 0.36,
      metalness: 0.86,
      roughness: 0.18,
    });
    // Fresh fluffy crystalline snow material for piling snowcaps on every Polaroid
    this.snowPileMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf6fbff,
      emissive: 0x4876a8,
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    this.snowAccumulation = 0.42; // starts with a fresh dusting and piles up softly over time & during flurries!

    this.texturesToDispose = [];
    this.updateVirtualCamera();
    this.bindEvents();
  }

  bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    const dom = this.renderer.domElement;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastX = 0;
    let lastY = 0;
    let moved = 0;

    this._onPointerDown = (e) => {
      if (e.button && e.button !== 0) return;
      dragging = true;
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
      startTime = performance.now();
      moved = 0;
      this.targetCascadeOffset = null;
    };

    this._onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      moved += Math.hypot(dx, dy);

      // Smooth responsive swiping across the glossy floating photos!
      const flow = dx * 0.00115 + dy * 0.0005;
      this.cascadeOffset += flow;
      this.cascadeVelocity = flow * 0.78;
      this.orbitAngle += dx * 0.0045;
      this.orbitVelocity = dx * 0.0036;
      if (this.mode !== 'tracked') {
        this.userPitch = THREE.MathUtils.clamp(this.userPitch + dy * 0.002, -0.22, 0.28);
      }
    };

    this._onPointerUp = (e) => {
      if (!dragging) return;
      dragging = false;
      const elapsedMs = performance.now() - startTime;
      const totalDx = e.clientX - startX;
      const totalDy = e.clientY - startY;

      if (moved < 10) {
        this.handleTap(e.clientX, e.clientY);
      } else if (elapsedMs < 360 && Math.abs(totalDx) > 36 && Math.abs(totalDx) > Math.abs(totalDy) * 1.2) {
        // Crisp horizontal thumb swipe -> snap smoothly to the next/previous photo right in front!
        const dir = totalDx > 0 ? 1 : -1;
        this.swipeStepPhoto(dir);
      }
    };

    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  async load() {
    this.onProgress(0.08, 'Lighting the cozy hearth…');
    try {
      await document.fonts.ready;
    } catch {}

    // 1. Engraved frost & gold hearth halo at y = -0.60
    this.baseHalo = makeEngravedBaseHalo();
    this.bloomRig.add(this.baseHalo.mesh);
    this.texturesToDispose.push(this.baseHalo.tex);

    // 2. GPU 1,550-particle glittering snowfall (lush, peaceful, magical)
    this.snowfield = createSnowfield(1550);
    this.bloomRig.add(this.snowfield.points);

    this.onProgress(0.24, 'Writing neon Happy New Year 2027…');

    // 3. SKY TIER (y = +1.08): Unobstructed Neon "Happy New Year!" + Extruded Gold 2027 + Sadakov Family
    this.crownGroup = new THREE.Group();
    this.bloomRig.add(this.crownGroup);

    // Dynamic self-writing glowing neon script ("Happy New Year!")
    this.neonGreeting = new AnimatedNeonGreeting('Happy New Year!');
    this.neonGreeting.mesh.position.set(0, 0.34, 0.02);
    this.crownGroup.add(this.neonGreeting.mesh);

    const sigTex = makeTextTexture(CONFIG.family.toUpperCase(), {
      width: 1024,
      height: 120,
      font: '600 32px -apple-system, BlinkMacSystemFont, sans-serif',
      color: '#ffe4a8',
      letterSpacing: '9px',
      glow: 'rgba(255, 165, 76, 0.78)',
      lineColor: 'rgba(92, 234, 255, 0.9)',
      line: true,
    });
    this.texturesToDispose.push(sigTex);
    const sigMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.14, 0.135),
      new THREE.MeshBasicMaterial({ map: sigTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    sigMesh.position.set(0, -0.22, 0.02);
    this.crownGroup.add(sigMesh);

    // Extruded 3D radiant gold "2027"
    try {
      const font = await new Promise((resolve, reject) => {
        new FontLoader().load(CONFIG.font3d, resolve, undefined, reject);
      });
      const yearGeo = new TextGeometry(CONFIG.year, {
        font,
        size: 0.25,
        depth: 0.048,
        curveSegments: 10,
        bevelEnabled: true,
        bevelThickness: 0.013,
        bevelSize: 0.008,
        bevelSegments: 3,
      });
      yearGeo.center();
      this.yearMesh = new THREE.Mesh(yearGeo, this.goldMaterial);
      this.yearMesh.position.set(0, 0.02, 0);
      this.crownGroup.add(this.yearMesh);
    } catch {
      const fallbackTex = makeTextTexture(CONFIG.year, {
        width: 768,
        height: 256,
        font: '400 180px WinterSerif, Georgia, serif',
        color: '#ffd57e',
      });
      this.texturesToDispose.push(fallbackTex);
      this.yearMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.28),
        new THREE.MeshBasicMaterial({ map: fallbackTex, transparent: true, side: THREE.DoubleSide })
      );
      this.crownGroup.add(this.yearMesh);
    }

    // 4. Load all 13 family travel photos for the coherent mid-tier floating memory river
    this.orbitGroup = new THREE.Group();
    this.bloomRig.add(this.orbitGroup);

    let loaded = 0;
    const imageMap = new Map();
    await Promise.all(
      CONFIG.photos.map(
        (item) =>
          new Promise((resolve) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
              loaded++;
              this.onProgress(
                0.28 + (loaded / Math.max(1, CONFIG.photos.length)) * 0.65,
                `Framing family travels (${loaded}/${CONFIG.photos.length})…`
              );
              imageMap.set(item.id, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = item.src;
          })
      )
    );

    CONFIG.photos.forEach((item, index) => {
      if (!imageMap.has(item.id)) return;
      const card = makePolaroidCard(imageMap.get(item.id), item, this.snowPileMaterial, this.iceMaterial);
      card.sheenMat.uniforms.uPhase.value = index * 1.37;
      card.hitMesh.userData.photoIndex = index;
      card.hitMesh.userData.item = item;
      this.hitTargets.push(card.hitMesh);

      this.orbitGroup.add(card.group);
      this.photoNodes.push({
        item,
        index,
        group: card.group,
        glowMesh: card.glowMesh,
        sheenMat: card.sheenMat,
        snowCap: card.snowCap,
        phase: index * 1.13,
      });
    });

    // 5. Six sculpted 3D crystal snowflakes orbiting cleanly outside & flanking 2027 (never blocking text!)
    const flakeTotal = CONFIG.snowflakeWishes.length;
    CONFIG.snowflakeWishes.forEach((wish, idx) => {
      const flake = createCrystalSnowflake({
        seed: wish.seed || idx + 1,
        radius: 0.145,
        iceMaterial: this.iceMaterial,
        goldMaterial: this.goldMaterial,
      });
      flake.hitMesh.userData.flakeIndex = idx;
      flake.hitMesh.userData.item = wish;
      this.hitTargets.push(flake.hitMesh);

      this.orbitGroup.add(flake.group);
      this.flakeNodes.push({
        item: wish,
        index: idx,
        baseAngle: ((idx + 0.5) / flakeTotal) * Math.PI * 2,
        group: flake.group,
        phase: idx * 1.5,
      });
    });

    // 6. Glowing neon destination banners orbiting gracefully at the hearth rim
    const divTotal = CONFIG.locationDividers.length;
    CONFIG.locationDividers.forEach((label, idx) => {
      const tex = makeTextTexture(label, {
        width: 860,
        height: 112,
        font: '600 30px -apple-system, BlinkMacSystemFont, sans-serif',
        color: '#e8f9ff',
        letterSpacing: '6px',
        glow: 'rgba(84, 224, 255, 0.8)',
        lineColor: 'rgba(255, 194, 102, 0.85)',
        line: true,
      });
      this.texturesToDispose.push(tex);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.108),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          side: THREE.FrontSide,
        })
      );
      this.orbitGroup.add(mesh);
      this.dividerNodes.push({
        mesh,
        baseAngle: ((idx + 0.5) / divTotal) * Math.PI * 2,
        phase: idx * 1.4,
      });
    });

    // Luminous neon-gold orbital halo ring framing the cozy hearth
    const ringGeo = new THREE.TorusGeometry(1.42, 0.0055, 8, 108);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffce73,
      transparent: true,
      opacity: 0.45,
    });
    this.orbitRing = new THREE.Mesh(ringGeo, ringMat);
    this.orbitRing.rotation.x = Math.PI / 2;
    this.orbitRing.position.y = -0.56;
    this.bloomRig.add(this.orbitRing);

    this.onProgress(1, 'Ready!');
  }

  updateVirtualCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const camZ = aspect < 0.72 ? 4.95 : aspect < 1.0 ? 4.35 : 3.72;
    const camY = aspect < 0.72 ? 0.34 : 0.32;
    this.cameraBasePos = new THREE.Vector3(0, camY, camZ);
    this.cameraLookTarget = new THREE.Vector3(0, 0.32, 0);
    this.camera.fov = 46;
    this.camera.position.copy(this.cameraBasePos);
    this.camera.lookAt(this.cameraLookTarget);
    this.camera.updateProjectionMatrix();
  }

  setMode(mode) {
    this.mode = mode;
    this.recenterGyro();
    if (mode === 'virtual') {
      this.renderer.setClearColor(0x000000, 0);
      this.anchorRoot.position.set(0, -0.05, 0);
      this.anchorRoot.rotation.set(0, 0, 0);
      this.anchorRoot.scale.setScalar(1);
      this.bloomRig.rotation.set(0, 0, 0);
      this.updateVirtualCamera();
    } else if (mode === 'camera') {
      this.renderer.setClearColor(0x000000, 0);
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const dist = aspect < 0.72 ? 3.85 : 3.15;
      this.anchorRoot.position.set(0, -0.18, -dist);
      this.anchorRoot.rotation.set(0, 0, 0);
      this.anchorRoot.scale.setScalar(0.86);
      this.bloomRig.rotation.set(0, 0, 0);
      this.camera.fov = 52;
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this.camera.updateProjectionMatrix();
    } else if (mode === 'tracked') {
      this.renderer.setClearColor(0x000000, 0);
      // Printed 5x7 card lies in XY plane; lift cozy hearth, photos & neon 2027 along +Z normal
      this.bloomRig.rotation.set(Math.PI / 2, 0, 0);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
    }
  }

  recenterGyro() {
    this.gyroBase = null;
    this.gyroTargetYaw = 0;
    this.gyroTargetPitch = 0;
    this.userPitch = 0;
    this.userYaw = 0;
  }

  startBloom() {
    this.blooming = true;
    this.bloomElapsed = 0;
    this.openingSalvoFired = false;
  }

  setBloomProgress(seconds) {
    this.blooming = true;
    this.bloomElapsed = Math.max(0, seconds);
  }

  triggerFireworks() {
    this.fireworks?.launchSalvo();
  }

  burstFireworksNow() {
    this.fireworks?.burstAt(-1.18, 1.48, -0.75);
    this.fireworks?.burstAt(1.2, 1.54, -0.82);
    this.fireworks?.burstAt(0.05, 1.76, -0.95);
  }

  applyCardPose(matrixArray, videoDims) {
    if (this.mode !== 'tracked') this.setMode('tracked');
    const scale = Math.max(window.innerWidth / videoDims.width, window.innerHeight / videoDims.height);
    const f = (videoDims.height / 2) / Math.tan(Math.PI / 8);
    const fov = 2 * Math.atan(window.innerHeight / (2 * f * scale)) * (180 / Math.PI);
    if (Math.abs(this.camera.fov - fov) > 0.25) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    const m = new THREE.Matrix4().fromArray(matrixArray);
    m.decompose(this.targetPos, this.targetQuat, this.targetScale);
    this.targetScale.multiplyScalar(0.56);

    if (!this.hasPose) {
      this.smoothedPos.copy(this.targetPos);
      this.smoothedQuat.copy(this.targetQuat);
      this.smoothedScale.copy(this.targetScale);
      this.hasPose = true;
    }
  }

  // Calibrated intuitive phone-tilt look-around (always centered to however the user holds their phone!)
  setGyro(alpha, beta, gamma) {
    if (beta == null || gamma == null) return;
    if (!this.gyroBase) {
      this.gyroBase = { alpha: alpha ?? 0, beta, gamma };
      return;
    }
    const dGamma = angleDeltaDeg(gamma, this.gyroBase.gamma);
    const dBeta = angleDeltaDeg(beta, this.gyroBase.beta);

    // Intuitive 3D window parallax: tilting phone gently orbits camera perspective around the magic
    this.gyroTargetYaw = THREE.MathUtils.clamp((dGamma / 38) * 0.42, -0.48, 0.48);
    this.gyroTargetPitch = THREE.MathUtils.clamp((dBeta / 35) * 0.24, -0.26, 0.26);
  }

  triggerFlurry() {
    this.flurryEnergy = 1.0;
    this.orbitVelocity += 0.04;
    this.cascadeVelocity += 0.008;
    // Snow flurries pile fresh sparkly snow onto every floating photo!
    this.snowAccumulation = Math.min(1.25, this.snowAccumulation + 0.24);
  }

  swipeStepPhoto(stepDir = 1) {
    const total = this.photoNodes.length;
    if (!total) return;
    // Advance smoothly by one full photo slot into the center-stage spotlight
    const step = (1 / total) * stepDir;
    const base = this.targetCascadeOffset ?? this.cascadeOffset;
    // Snap cleanly to the nearest slot + step so the next photo centers squarely in front
    const slotCenter = Math.round((base - 0.5) * total) / total + 0.5;
    this.targetCascadeOffset = slotCenter + step;
    this.cascadeVelocity = 0;
  }

  focusPhotoByIndex(index) {
    const total = this.photoNodes.length;
    if (!total || index < 0 || index >= total) return;
    const baseU = index / total;
    const currentU = ((baseU + this.cascadeOffset) % 1 + 1) % 1;
    let diff = 0.5 - currentU;
    if (diff > 0.5) diff -= 1;
    if (diff < -0.5) diff += 1;
    this.targetCascadeOffset = this.cascadeOffset + diff;
    this.cascadeVelocity = 0;
  }

  handleTap(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (!hits.length) {
      const tx = THREE.MathUtils.clamp(this.pointer.x * 1.45, -1.5, 1.5);
      const ty = THREE.MathUtils.clamp(1.15 + this.pointer.y * 0.75, 0.9, 1.9);
      this.fireworks?.launchRocket({ targetX: tx, targetY: ty, targetZ: -0.8 });
      return;
    }
    const { item, photoIndex, flakeIndex } = hits[0].object.userData;
    if (!item) return;

    if (item.type === 'snowflake' && flakeIndex != null) {
      const fNode = this.flakeNodes[flakeIndex];
      if (fNode) this.sparkBurst.trigger(fNode.group.position);
      this.onSelectItem(item, flakeIndex);
    } else if (item.type === 'photo' && photoIndex != null) {
      this.focusPhotoByIndex(photoIndex);
      this.onSelectItem(item, photoIndex);
    }
  }

  update(dt) {
    if (this.disposed) return;
    const safeDt = Math.min(dt, 0.05);
    this.elapsed += safeDt;
    if (this.blooming && !this.paused) this.bloomElapsed += safeDt;

    // Smooth calibrated gyro damping
    const gyroSmooth = 1 - Math.exp(-safeDt * 7.5);
    this.gyroYaw += (this.gyroTargetYaw - this.gyroYaw) * gyroSmooth;
    this.gyroPitch += (this.gyroTargetPitch - this.gyroPitch) * gyroSmooth;

    if (this.mode === 'tracked' && this.hasPose) {
      const smooth = 1 - Math.exp(-safeDt * 14);
      this.smoothedPos.lerp(this.targetPos, smooth);
      this.smoothedQuat.slerp(this.targetQuat, smooth);
      this.smoothedScale.lerp(this.targetScale, smooth);
      this.anchorRoot.position.copy(this.smoothedPos);
      this.anchorRoot.quaternion.copy(this.smoothedQuat);
      this.anchorRoot.scale.copy(this.smoothedScale);
    } else if (this.mode === 'virtual' && this.cameraBasePos) {
      // Smooth 3D orbital camera parallax around the cozy scene (never distorts or flips!)
      const yaw = this.gyroYaw + this.userYaw;
      const pitch = THREE.MathUtils.clamp(this.gyroPitch + this.userPitch, -0.32, 0.36);
      const r = this.cameraBasePos.z;
      this.camera.position.set(
        Math.sin(yaw) * r * 0.65,
        this.cameraBasePos.y + Math.sin(pitch) * 1.15,
        Math.cos(yaw) * r
      );
      this.camera.lookAt(this.cameraLookTarget);
    } else if (this.mode === 'camera') {
      // Gentle natural holographic parallax while floating over live room camera
      this.bloomRig.rotation.y += (this.gyroYaw * 0.65 - this.bloomRig.rotation.y) * 0.1;
      this.bloomRig.rotation.x += ((this.userPitch + this.gyroPitch * 0.45) - this.bloomRig.rotation.x) * 0.1;
    }

    const lift = easeOutCubic(this.bloomElapsed / 2.6);
    const orbitBloom = easeInOutQuad((this.bloomElapsed - 0.35) / 2.4);
    const crownBloom = easeOutCubic((this.bloomElapsed - 0.55) / 2.1);

    if (this.flurryEnergy > 0.001) this.flurryEnergy *= Math.exp(-safeDt * 0.72);
    else this.flurryEnergy = 0;

    if (!this.openingSalvoFired && crownBloom > 0.75) {
      this.openingSalvoFired = true;
      this.fireworks?.launchSalvo();
    }

    if (this.targetCascadeOffset != null) {
      const delta = this.targetCascadeOffset - this.cascadeOffset;
      this.cascadeOffset += delta * Math.min(1, safeDt * 5.8);
      if (Math.abs(delta) < 0.0008) this.targetCascadeOffset = null;
    } else if (!this.paused) {
      // Peaceful continuous flowing travel river (full 13-photo tour every ~32s)
      this.cascadeOffset += (0.031 + this.flurryEnergy * 0.06) * safeDt + this.cascadeVelocity;
      this.cascadeVelocity *= Math.exp(-safeDt * 3.8);
    }

    if (!this.paused) {
      this.orbitAngle += (0.12 + this.flurryEnergy * 0.32) * safeDt + this.orbitVelocity;
      this.orbitVelocity *= Math.exp(-safeDt * 3.8);
    }

    // 1. Cozy hearth flames, flickering firelight, rising embers & neon aurora
    this.hearth?.update(this.elapsed, lift);

    if (this.baseHalo) {
      this.baseHalo.mesh.rotation.z = this.elapsed * 0.07;
      this.baseHalo.mesh.scale.setScalar(0.55 + lift * 0.45);
      this.baseHalo.mesh.material.opacity = 0.25 + lift * 0.52 + Math.sin(this.elapsed * 2.4) * 0.06;
    }

    // Softly pile snow onto the tops of the floating photos as snow falls!
    if (!this.paused) {
      this.snowAccumulation = Math.min(1.18, this.snowAccumulation + safeDt * (0.018 + this.flurryEnergy * 0.14));
    }

    // 2. SKY TIER: Unobstructed animated neon "Happy New Year!" + extruded gold 2027 + Sadakov Family
    if (this.crownGroup) {
      this.crownGroup.position.set(0, THREE.MathUtils.lerp(0.25, 1.18, crownBloom) + Math.sin(this.elapsed * 1.1) * 0.02, 0);
      this.crownGroup.scale.setScalar(Math.max(0.001, crownBloom));
      this.crownGroup.rotation.y = Math.sin(this.elapsed * 0.45) * 0.09;
      if (this.yearMesh) this.yearMesh.rotation.y = Math.sin(this.elapsed * 0.85) * 0.08;
    }
    this.neonGreeting?.update(this.elapsed, safeDt);

    if (this.orbitRing) {
      this.orbitRing.scale.setScalar(Math.max(0.01, orbitBloom));
      this.orbitRing.material.opacity = 0.42 * orbitBloom;
    }

    // 3. COHERENT MIDDLE MEMORY RIVER: Big glossy snow-capped Polaroids floating weightlessly
    // cleanly BELOW the neon Happy New Year 2027 crown!
    const photoTotal = Math.max(1, this.photoNodes.length);
    this.photoNodes.forEach((node) => {
      const rawU = node.index / photoTotal + this.cascadeOffset;
      const u = ((rawU % 1) + 1) % 1;

      const enterEnv = THREE.MathUtils.smoothstep(u, 0.0, 0.11);
      const exitEnv = 1 - THREE.MathUtils.smoothstep(u, 0.89, 1.0);
      const env = enterEnv * exitEnv;

      // Wide airy floating path so bigger Polaroids breathe cleanly without crowding
      const helixAngle = (u - 0.5) * Math.PI * 2.85;
      const radius = (1.32 + 0.44 * Math.sin(u * Math.PI)) * orbitBloom;
      const verticalY = THREE.MathUtils.lerp(0.32, -0.34, u);
      // Dreamy buoyant floating bobbing in warm air
      const floatY = Math.sin(this.elapsed * 1.35 + node.phase) * 0.075 * orbitBloom;
      const floatZ = Math.cos(this.elapsed * 0.95 + node.phase * 1.3) * 0.055 * orbitBloom;

      const x = Math.sin(helixAngle) * radius;
      const z = Math.cos(helixAngle) * radius + floatZ;
      const y = THREE.MathUtils.lerp(-0.4, verticalY + floatY, orbitBloom);

      node.group.position.set(x, y, z);

      const frontness = (Math.cos(helixAngle) + 1) * 0.5;
      const spotlight = Math.exp(-Math.pow((u - 0.5) * 3.8, 2));
      const s = Math.max(0.001, orbitBloom * env * (0.76 + frontness * 0.28 + spotlight * 0.18));
      node.group.scale.setScalar(s);

      // Weightless buoyant float tilt + soft readable front presentation
      node.group.rotation.y = Math.sin(helixAngle) * 0.34 + Math.sin(this.elapsed * 0.7 + node.phase) * 0.07;
      node.group.rotation.z = -Math.cos(helixAngle) * 0.042 + Math.sin(this.elapsed * 1.05 + node.phase) * 0.055;
      node.group.rotation.x = Math.cos(this.elapsed * 0.88 + node.phase) * 0.055;

      // Live glossy specular sweep reflection
      if (node.sheenMat) {
        node.sheenMat.uniforms.uTime.value = this.elapsed;
        node.sheenMat.uniforms.uHighlight.value = frontness * 0.7 + spotlight * 0.5;
      }

      // Softly growing 3D snowcap piled along the top ridge of every photo!
      if (node.snowCap) {
        const pile = Math.min(1.25, this.snowAccumulation * (0.85 + 0.25 * Math.sin(node.phase)));
        node.snowCap.scale.set(1, Math.max(0.25, pile), 1);
      }

      if (node.glowMesh) {
        node.glowMesh.material.opacity = env * (0.16 + frontness * 0.26 + spotlight * 0.22);
      }
    });

    // 4. Sculpted 3D crystal snowflakes orbiting cleanly outside & flanking 2027 (never blocking text!)
    const flakeRadius = 1.62 * orbitBloom;
    this.flakeNodes.forEach((node) => {
      const a = node.baseAngle - this.orbitAngle * 0.48 + this.elapsed * 0.07;
      const y = THREE.MathUtils.lerp(-0.2, 0.62, orbitBloom) + Math.sin(this.elapsed * 1.15 + node.phase) * 0.08 * orbitBloom;
      node.group.position.set(Math.sin(a) * flakeRadius, y, Math.cos(a) * flakeRadius);
      node.group.scale.setScalar(Math.max(0.001, orbitBloom));
      node.group.rotation.y = a + this.elapsed * (0.5 + this.flurryEnergy * 2.2);
      node.group.rotation.z = this.elapsed * (0.35 + this.flurryEnergy * 1.8) + node.phase;
      node.group.rotation.x = Math.sin(this.elapsed * 0.75 + node.phase) * 0.22;
    });

    // 5. Glowing neon destination banners hovering peacefully around the hearth base
    this.dividerNodes.forEach((div) => {
      const a = div.baseAngle + this.orbitAngle;
      const r = (1.52 + Math.sin(this.elapsed * 0.65 + div.phase) * 0.02) * orbitBloom;
      const y = THREE.MathUtils.lerp(-0.55, -0.62, orbitBloom) + Math.cos(this.elapsed * 0.9 + div.phase) * 0.02;
      div.mesh.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      div.mesh.rotation.y = a;
      const frontness = (Math.cos(a) + 1) * 0.5;
      div.mesh.material.opacity = orbitBloom * Math.max(0, (frontness - 0.36) * 1.55);
      div.mesh.scale.setScalar(Math.max(0.001, orbitBloom));
    });

    // 6. Snowfield + neon fireworks + tap sparks
    if (this.snowfield) {
      this.snowfield.uniforms.uTime.value = this.elapsed;
      this.snowfield.uniforms.uLift.value = lift;
      this.snowfield.uniforms.uFlurry.value = this.flurryEnergy;
    }
    this.fireworks?.update(safeDt, this.elapsed, crownBloom);
    this.sparkBurst.update(safeDt);

    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    if (this.disposed) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    if (this.mode === 'virtual') this.updateVirtualCamera();
    else this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.snowfield) this.snowfield.uniforms.uPixelRatio.value = pr;
    this.fireworks?.setPixelRatio(pr);
    this.hearth?.setPixelRatio(pr);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('resize', this._onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.snowfield?.dispose();
    this.fireworks?.dispose();
    this.hearth?.dispose();
    this.neonGreeting?.dispose();
    this.sparkBurst?.dispose();
    this.texturesToDispose.forEach((t) => t?.dispose());
    this.photoNodes.forEach((n) => n.sheenMat?.dispose());
    this.iceMaterial.dispose();
    this.goldMaterial.dispose();
    this.snowPileMaterial.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
