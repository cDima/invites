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

// Converts W3C DeviceOrientation (alpha, beta, gamma) into a true 3D Three.js camera quaternion
const _zee = new THREE.Vector3(0, 0, 1);
const _euler = new THREE.Euler();
const _q0 = new THREE.Quaternion();
const _q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -PI/2 around X
function deviceOrientationToQuat(alphaDeg, betaDeg, gammaDeg, screenAngleDeg, outQuat) {
  const alpha = THREE.MathUtils.degToRad(alphaDeg || 0);
  const beta = THREE.MathUtils.degToRad(betaDeg || 0);
  const gamma = THREE.MathUtils.degToRad(gammaDeg || 0);
  const orient = THREE.MathUtils.degToRad(screenAngleDeg || 0);
  _euler.set(beta, alpha, -gamma, 'YXZ');
  outQuat.setFromEuler(_euler);
  outQuat.multiply(_q1);
  outQuat.multiply(_q0.setFromAxisAngle(_zee, -orient));
  return outQuat;
}

// High-DPI neon-glow canvas texture helper
function makeTextTexture(text, {
  width = 1024,
  height = 140,
  font = '600 32px -apple-system, BlinkMacSystemFont, sans-serif',
  color = '#fff4dc',
  letterSpacing = '7px',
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

// Animated glossy glass sheen shader for floating Polaroids
function createGlossSheenMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: 0 },
      uHighlight: { value: 0.6 },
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
        float sweep = sin(uTime * 0.65 + uPhase) * 0.72 + 0.5;
        float diag = (vUv.x * 0.78 + vUv.y * 0.52);
        float band1 = exp(-pow((diag - sweep) * 7.5, 2.0)) * 0.36;
        float band2 = exp(-pow((diag - (sweep - 0.14)) * 16.0, 2.0)) * 0.18;

        float edgeX = smoothstep(0.42, 0.5, abs(vUv.x - 0.5));
        float edgeY = smoothstep(0.42, 0.5, abs(vUv.y - 0.5));
        float rim = max(edgeX, edgeY) * 0.16;
        float topFrost = smoothstep(0.76, 1.0, vUv.y) * 0.18;

        vec3 warmSpec = vec3(1.0, 0.94, 0.84);
        vec3 neonSpec = vec3(0.78, 0.94, 1.0);
        vec3 col = mix(warmSpec, neonSpec, vUv.y * 0.55);

        float alpha = (band1 + band2 + rim + topFrost) * (0.55 + uHighlight * 0.65);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.46));
      }
    `,
  });
}

// Sculpted 3D soft powdery snowcap piling up on the top ridge of every Polaroid
function createPhotoSnowCap(cardW, cardH, thickness, snowMat, sparkleMat) {
  const capGroup = new THREE.Group();
  capGroup.position.set(0, cardH / 2 + 0.002, 0);

  const puffs = [
    { x: -0.44, r: 0.046, sy: 0.58, y: -0.006 },
    { x: -0.32, r: 0.058, sy: 0.76, y: 0.002 },
    { x: -0.18, r: 0.064, sy: 0.84, y: 0.006 },
    { x: -0.04, r: 0.056, sy: 0.72, y: 0.002 },
    { x:  0.10, r: 0.068, sy: 0.88, y: 0.008 },
    { x:  0.24, r: 0.060, sy: 0.78, y: 0.003 },
    { x:  0.37, r: 0.052, sy: 0.66, y: -0.002 },
    { x:  0.46, r: 0.040, sy: 0.54, y: -0.008 },
  ];

  const puffGeo = new THREE.SphereGeometry(1, 12, 10);
  puffs.forEach((p) => {
    const m = new THREE.Mesh(puffGeo, snowMat);
    m.position.set(p.x * cardW, p.y, 0.004);
    m.scale.set(p.r * (cardW / 0.54), p.r * p.sy, thickness * 1.45);
    capGroup.add(m);
  });

  for (const side of [-1, 1]) {
    const drip = new THREE.Mesh(puffGeo, snowMat);
    drip.position.set(side * cardW * 0.44, -0.024, thickness * 0.65);
    drip.scale.set(0.028, 0.034, 0.017);
    capGroup.add(drip);
  }

  const crystalGeo = new THREE.OctahedronGeometry(0.012, 0);
  [-0.28, 0.04, 0.29].forEach((fx, i) => {
    const sp = new THREE.Mesh(crystalGeo, sparkleMat);
    sp.position.set(fx * cardW, 0.03 + (i % 2) * 0.008, thickness * 0.85);
    sp.rotation.set(i, i * 0.7, 0.4);
    capGroup.add(sp);
  });

  return capGroup;
}

function makePolaroidCard(image, item, snowMat, sparkleMat) {
  const isLandscape = image.width > image.height * 1.08;
  // Bold, joyful hero keepsake size!
  const cardW = isLandscape ? 0.78 : 0.64;
  const cardH = isLandscape ? 0.66 : 0.78;

  const cw = isLandscape ? 880 : 720;
  const ch = isLandscape ? 752 : 900;
  const padX = 34;
  const padTop = 34;
  const padBottom = 122;
  const photoW = cw - padX * 2;
  const photoH = ch - padTop - padBottom;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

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

  // Frosted upper corners where fresh snow touches the glass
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
  ctx.font = 'italic 400 34px WinterSerif, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.location, cw / 2, ch - padBottom * 0.6);

  ctx.fillStyle = '#8b6a30';
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, sans-serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
  ctx.fillText(item.title.toUpperCase(), cw / 2, ch - padBottom * 0.24);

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
  bctx.font = 'italic 400 38px WinterSerif, Georgia, serif';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText(item.location, 256, 224);
  bctx.font = '400 22px -apple-system, sans-serif';
  bctx.fillStyle = '#cfe4fb';
  bctx.fillText('SADAKOV FAMILY · 2027', 256, 288);
  const backTex = new THREE.CanvasTexture(backCanvas);
  backTex.colorSpace = THREE.SRGBColorSpace;

  const group = new THREE.Group();
  const thickness = 0.02;
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4cc74,
    emissive: 0x6b3e0d,
    emissiveIntensity: 0.35,
    metalness: 0.78,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const frontMat = new THREE.MeshPhysicalMaterial({
    map: frontTex,
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
    transparent: true,
    opacity: 1,
  });
  const backMat = new THREE.MeshPhysicalMaterial({
    map: backTex,
    roughness: 0.25,
    metalness: 0.24,
    clearcoat: 0.85,
    transparent: true,
    opacity: 1,
  });

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(cardW, cardH, thickness),
    [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]
  );
  group.add(mesh);

  const sheenMat = createGlossSheenMaterial();
  const sheenMesh = new THREE.Mesh(new THREE.PlaneGeometry(cardW * 0.98, cardH * 0.98), sheenMat);
  sheenMesh.position.z = thickness * 0.5 + 0.0018;
  group.add(sheenMesh);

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

  return { group, hitMesh: mesh, glowMesh, sheenMat, snowCap, frontMat, backMat, frontTex, backTex };
}

function makeEngravedBaseHalo() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;

  const rad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 240);
  rad.addColorStop(0, 'rgba(255, 198, 118, 0.38)');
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
    new THREE.PlaneGeometry(2.65, 2.65),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.88,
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
  constructor(container, { onSelectItem, onFireworkBurst, onLookingUp, onProgress, onPointerInteract } = {}) {
    this.container = container;
    this.onSelectItem = onSelectItem || (() => {});
    this.onFireworkBurst = onFireworkBurst || (() => {});
    this.onLookingUp = onLookingUp || (() => {});
    this.onProgress = onProgress || (() => {});
    this.onPointerInteract = onPointerInteract || (() => {});

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.05, 60);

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

    // Lighting
    this.scene.add(new THREE.AmbientLight(0xd9e9ff, 0.94));
    const keyLight = new THREE.DirectionalLight(0xffe0ad, 1.95);
    keyLight.position.set(2.4, 3.8, 3.2);
    this.scene.add(keyLight);
    const neonRimLight = new THREE.DirectionalLight(0x70d4ff, 1.45);
    neonRimLight.position.set(-2.8, 1.8, 2.2);
    this.scene.add(neonRimLight);
    const crownGlowLight = new THREE.PointLight(0xffb566, 1.7, 7);
    crownGlowLight.position.set(0, 1.25, 0.85);
    this.scene.add(crownGlowLight);

    // Scene hierarchy: anchorRoot is fixed in 360° world space OR locked directly to the QR code!
    this.anchorRoot = new THREE.Group();
    this.scene.add(this.anchorRoot);
    this.bloomRig = new THREE.Group();
    this.anchorRoot.add(this.bloomRig);

    // Modes: 'virtual' | 'room-ar' (360° Gyro World-Lock) | 'qr-ar' (QR-Anchored Fireplace)
    this.mode = 'virtual';
    this.elapsed = 0;
    this.bloomElapsed = 0;
    this.blooming = false;
    this.flurryEnergy = 0;
    this.orbitAngle = 0;

    // 3D Photo Pile navigation state (continuous index 0..N that you fly forward/backward through!)
    this.pilePos = 0;
    this.pileTarget = null;
    this.pileVelocity = 0;
    this.lastManualInteract = -10;

    // True 360° Gyro World-Lock state
    this.hasGyro = false;
    this.rawDeviceQuat = new THREE.Quaternion();
    this.gyroHeadingOffset = null; // calibrated yaw offset so fireplace spawns dead-ahead of you!
    this.targetCamQuat = new THREE.Quaternion();
    this.camForward = new THREE.Vector3();
    this.manualYaw = 0;
    this.manualPitch = 0;

    // QR-code POSIT planar anchor smoothing
    this.qrVisible = false;
    this.qrTargetPos = new THREE.Vector3();
    this.qrTargetQuat = new THREE.Quaternion();
    this.qrSmoothedPos = new THREE.Vector3();
    this.qrSmoothedQuat = new THREE.Quaternion();

    this.paused = false;
    this.disposed = false;
    this.openingSalvoFired = false;

    this.photoNodes = [];
    this.flakeNodes = [];
    this.dividerNodes = [];
    this.hitTargets = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Particle & magic subsystems
    this.sparkBurst = createSparkBurst(54);
    this.bloomRig.add(this.sparkBurst.points);

    this.hearth = new CozyHearthAndMagic();
    // Place the lush Christmas tree full of presents & glowing candles grandly at center stage behind the front photo!
    this.hearth.group.position.set(0, -0.14, -0.42);
    this.hearth.group.scale.setScalar(1.16);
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
    this.snowPileMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf6fbff,
      emissive: 0x4876a8,
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    this.snowAccumulation = 0.48;

    this.texturesToDispose = [];
    this.updateCameraLayout();
    this.bindEvents();
  }

  bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    const dom = this.renderer.domElement;
    let dragging = false;
    let rubbingFrost = false;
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
      // If screen frost is active, rubbing ONLY melts the ice and NEVER scrolls photos!
      rubbingFrost = !!this.onPointerInteract(e.clientX, e.clientY, true);
      if (!rubbingFrost) this.pileTarget = null;
    };

    this._onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      moved += Math.hypot(dx, dy);

      const consumedByFrost = !!this.onPointerInteract(e.clientX, e.clientY, false);
      if (rubbingFrost || consumedByFrost) return;

      this.lastManualInteract = this.elapsed;

      // Horizontal swipe OR vertical swipe glides forward/back through the 3D photo pile!
      const stepDelta = (-dx * 0.0055) + (-dy * 0.0042);
      this.pilePos += stepDelta;
      this.pileVelocity = stepDelta * 0.65;

      // When no gyro is active (e.g. desktop preview), gentle vertical drag lets you look up at the sky & fireworks!
      if (!this.hasGyro && this.mode !== 'qr-ar') {
        this.manualPitch = THREE.MathUtils.clamp(this.manualPitch + dy * 0.0022, -0.25, 0.85);
        this.manualYaw = THREE.MathUtils.clamp(this.manualYaw + dx * 0.0014, -0.55, 0.55);
      }
    };

    this._onPointerUp = (e) => {
      if (!dragging) return;
      dragging = false;
      if (rubbingFrost) {
        rubbingFrost = false;
        return;
      }
      const dtMs = performance.now() - startTime;
      const totalDx = e.clientX - startX;
      const totalDy = e.clientY - startY;

      if (moved < 11) {
        this.handleTap(e.clientX, e.clientY);
      } else if (dtMs < 380 && (Math.abs(totalDx) > 34 || Math.abs(totalDy) > 38)) {
        // Snappy swipe -> fly cleanly to the next or previous photo in the 3D pile!
        const dominant = Math.abs(totalDx) >= Math.abs(totalDy) ? -totalDx : -totalDy;
        this.stepPile(dominant > 0 ? 1 : -1);
      } else {
        // Gently settle onto nearest photo in the pile
        this.pileTarget = Math.round(this.pilePos);
      }
    };

    this._onWheel = (e) => {
      if (this.disposed) return;
      this.lastManualInteract = this.elapsed;
      this.pileTarget = null;
      this.pilePos += e.deltaY * 0.0022;
      this.pileVelocity = e.deltaY * 0.0008;
    };

    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('wheel', this._onWheel, { passive: true });
  }

  async load() {
    this.onProgress(0.08, 'Lighting the cozy hearth…');
    try {
      await document.fonts.ready;
    } catch {}

    this.baseHalo = makeEngravedBaseHalo();
    this.bloomRig.add(this.baseHalo.mesh);
    this.texturesToDispose.push(this.baseHalo.tex);

    // Rich 1,650-particle snowfall filling 360° space (including overhead when you look up!)
    this.snowfield = createSnowfield(1650);
    this.bloomRig.add(this.snowfield.points);

    this.onProgress(0.24, 'Writing neon Happy New Year 2027…');

    // SKY TIER: Unobstructed Neon "Happy New Year!" + Extruded Gold 2027 + Sadakov Family
    this.crownGroup = new THREE.Group();
    this.bloomRig.add(this.crownGroup);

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
      new THREE.PlaneGeometry(1.16, 0.135),
      new THREE.MeshBasicMaterial({ map: sigTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    sigMesh.position.set(0, -0.22, 0.02);
    this.crownGroup.add(sigMesh);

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

    // Load all 12 verified 2026 family photos into the 3D Depth Photo Pile!
    this.pileGroup = new THREE.Group();
    this.bloomRig.add(this.pileGroup);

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
                `Stacking 2026 memories (${loaded}/${CONFIG.photos.length})…`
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

      this.pileGroup.add(card.group);
      this.photoNodes.push({
        item,
        index,
        group: card.group,
        glowMesh: card.glowMesh,
        sheenMat: card.sheenMat,
        snowCap: card.snowCap,
        frontMat: card.frontMat,
        backMat: card.backMat,
        phase: index * 1.19,
      });
    });

    // 6 sculpted 3D crystal snowflakes flanking the sides (tappable for France/BC/CA/Italy/Caribbean wishes!)
    const flakeTotal = CONFIG.snowflakeWishes.length;
    CONFIG.snowflakeWishes.forEach((wish, idx) => {
      const flake = createCrystalSnowflake({
        seed: wish.seed || idx + 1,
        radius: 0.16,
        iceMaterial: this.iceMaterial,
        goldMaterial: this.goldMaterial,
      });
      flake.hitMesh.userData.flakeIndex = idx;
      flake.hitMesh.userData.item = wish;
      this.hitTargets.push(flake.hitMesh);

      this.pileGroup.add(flake.group);
      this.flakeNodes.push({
        item: wish,
        index: idx,
        baseAngle: ((idx + 0.5) / flakeTotal) * Math.PI * 2,
        group: flake.group,
        phase: idx * 1.5,
      });
    });

    // Glowing 2026 authentic destination ribbons orbiting around the hearth rim
    const divTotal = CONFIG.locationDividers.length;
    CONFIG.locationDividers.forEach((label, idx) => {
      const tex = makeTextTexture(label, {
        width: 1024,
        height: 112,
        font: '600 26px -apple-system, BlinkMacSystemFont, sans-serif',
        color: '#e8f9ff',
        letterSpacing: '5px',
        glow: 'rgba(84, 224, 255, 0.8)',
        lineColor: 'rgba(255, 194, 102, 0.85)',
        line: true,
      });
      this.texturesToDispose.push(tex);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 0.116),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          side: THREE.FrontSide,
        })
      );
      this.pileGroup.add(mesh);
      this.dividerNodes.push({
        mesh,
        baseAngle: ((idx + 0.5) / divTotal) * Math.PI * 2,
        phase: idx * 1.4,
      });
    });

    // Shimmering gold hearth floor ring
    const ringGeo = new THREE.TorusGeometry(1.38, 0.0055, 8, 108);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffce73,
      transparent: true,
      opacity: 0.46,
    });
    this.orbitRing = new THREE.Mesh(ringGeo, ringMat);
    this.orbitRing.rotation.x = Math.PI / 2;
    this.orbitRing.position.y = -0.56;
    this.bloomRig.add(this.orbitRing);

    this.onProgress(1, 'Ready!');
  }

  updateCameraLayout() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (this.mode === 'virtual') {
      const dist = aspect < 0.72 ? 4.45 : aspect < 1.0 ? 3.95 : 3.45;
      this.anchorRoot.position.set(0, -0.18, -dist);
      this.anchorRoot.rotation.set(0, 0, 0);
      this.anchorRoot.scale.setScalar(1);
      this.bloomRig.rotation.set(0, 0, 0);
      this.bloomRig.position.set(0, 0, 0);
      this.camera.fov = 48;
      this.camera.position.set(0, 0.18, 0);
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'room-ar') {
      // Fixed in 360° real space ahead of you — camera rotates freely with your phone's real gyroscope!
      const dist = aspect < 0.72 ? 3.95 : 3.25;
      this.anchorRoot.position.set(0, -0.22, -dist);
      this.anchorRoot.rotation.set(0, 0, 0);
      this.anchorRoot.scale.setScalar(0.95);
      this.bloomRig.rotation.set(0, 0, 0);
      this.bloomRig.position.set(0, 0, 0);
      this.camera.fov = 54;
      this.camera.position.set(0, 0, 0);
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'qr-ar') {
      // Fireplace sits directly ON the QR code plane (y = -0.60 shifted up by +0.60 so flames erupt straight out of the QR!)
      this.bloomRig.rotation.set(Math.PI / 2, 0, 0);
      this.bloomRig.position.set(0, 0, 0.6 * 0.95);
      this.camera.position.set(0, 0, 0);
      this.camera.quaternion.identity();
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.qrVisible = false;
    this.anchorRoot.visible = mode !== 'qr-ar';
    this.recenterWorld();
    this.updateCameraLayout();
  }

  recenterWorld() {
    this.gyroHeadingOffset = null;
    this.manualYaw = 0;
    this.manualPitch = 0;
    if (this.mode !== 'qr-ar') {
      this.camera.quaternion.identity();
      this.targetCamQuat.identity();
    }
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

  // Feed true 360° W3C DeviceOrientation into camera world-lock!
  setDeviceOrientation(alpha, beta, gamma, screenAngle) {
    if (alpha == null || beta == null || gamma == null) return;
    this.hasGyro = true;
    deviceOrientationToQuat(alpha, beta, gamma, screenAngle, this.rawDeviceQuat);

    // Calibrate starting compass heading so the fireplace ALWAYS spawns dead-ahead of where you're facing!
    if (this.gyroHeadingOffset === null) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.rawDeviceQuat);
      this.gyroHeadingOffset = Math.atan2(fwd.x, -fwd.z);
    }

    const yawFix = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.gyroHeadingOffset);
    this.targetCamQuat.copy(yawFix).multiply(this.rawDeviceQuat);
  }

  // Lock fireplace & 3D photo pile directly onto the 5x7 card's QR code via POSIT!
  applyQrPose({ position, quaternion }, videoDims) {
    if (this.mode !== 'qr-ar') return;
    const vw = videoDims.width;
    const vh = videoDims.height;
    const focal = Math.max(vw, vh) * 0.9;
    const scaleCover = Math.max(window.innerWidth / vw, window.innerHeight / vh);
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(window.innerHeight / (2 * focal * scaleCover)));
    if (Math.abs(this.camera.fov - fov) > 0.25) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.qrTargetPos.copy(position);
    this.qrTargetQuat.copy(quaternion);

    if (!this.qrVisible) {
      this.qrSmoothedPos.copy(position);
      this.qrSmoothedQuat.copy(quaternion);
      this.anchorRoot.position.copy(position);
      this.anchorRoot.quaternion.copy(quaternion);
      // Scale relative to 1 QR width: fireplace & photos rise generously (~1.35x QR width) right out of the code!
      this.anchorRoot.scale.setScalar(1.35);
      this.anchorRoot.visible = true;
      this.qrVisible = true;
      this.startBloom();
    }
  }

  clearQrLock() {
    if (this.mode !== 'qr-ar') return;
    this.qrVisible = false;
    this.anchorRoot.visible = false;
  }

  stepPile(dir = 1) {
    this.lastManualInteract = this.elapsed;
    const base = this.pileTarget ?? Math.round(this.pilePos);
    this.pileTarget = base + dir;
    this.pileVelocity = 0;
  }

  focusPhotoByIndex(index) {
    const total = this.photoNodes.length;
    if (!total) return;
    this.lastManualInteract = this.elapsed;
    const curMod = ((this.pilePos % total) + total) % total;
    let diff = index - curMod;
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
    this.pileTarget = this.pilePos + diff;
    this.pileVelocity = 0;
  }

  triggerFireworks() {
    this.fireworks?.launchSalvo();
  }

  burstFireworksNow() {
    this.fireworks?.burstAt(-1.18, 1.56, -0.75);
    this.fireworks?.burstAt(1.2, 1.62, -0.82);
    this.fireworks?.burstAt(0.05, 1.84, -0.95);
  }

  triggerFlurry() {
    this.flurryEnergy = 1.0;
    this.snowAccumulation = Math.min(1.28, this.snowAccumulation + 0.28);
  }

  handleTap(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (!hits.length) {
      const tx = THREE.MathUtils.clamp(this.pointer.x * 1.45, -1.5, 1.5);
      const ty = THREE.MathUtils.clamp(1.25 + this.pointer.y * 0.75, 0.95, 1.95);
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

    // 1. Update camera orientation (360° Gyro World-Lock OR desktop orbit OR QR-code planar lock)
    if (this.mode === 'qr-ar') {
      if (this.qrVisible) {
        const smooth = 1 - Math.exp(-safeDt * 18);
        this.qrSmoothedPos.lerp(this.qrTargetPos, smooth);
        this.qrSmoothedQuat.slerp(this.qrTargetQuat, smooth);
        this.anchorRoot.position.copy(this.qrSmoothedPos);
        this.anchorRoot.quaternion.copy(this.qrSmoothedQuat);
      }
      this.onLookingUp(0);
    } else {
      if (this.hasGyro) {
        this.camera.quaternion.slerp(this.targetCamQuat, 1 - Math.exp(-safeDt * 12));
      } else {
        // Desktop / non-gyro smooth manual look-around (drag down to look up at the fireworks & snow!)
        const e = new THREE.Euler(this.manualPitch, -this.manualYaw, 0, 'YXZ');
        this.targetCamQuat.setFromEuler(e);
        this.camera.quaternion.slerp(this.targetCamQuat, 1 - Math.exp(-safeDt * 9));
      }
      // Detect how much the user is physically tilting the camera UP toward the snowy sky!
      this.camForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const lookUpAmt = THREE.MathUtils.clamp((this.camForward.y - 0.18) / 0.55, 0, 1);
      this.onLookingUp(lookUpAmt);
    }

    const lift = easeOutCubic(this.bloomElapsed / 2.4);
    const pileBloom = easeInOutQuad((this.bloomElapsed - 0.25) / 2.2);
    const crownBloom = easeOutCubic((this.bloomElapsed - 0.45) / 2.0);

    if (this.flurryEnergy > 0.001) this.flurryEnergy *= Math.exp(-safeDt * 0.72);
    else this.flurryEnergy = 0;

    if (!this.openingSalvoFired && crownBloom > 0.75) {
      this.openingSalvoFired = true;
      this.fireworks?.launchSalvo();
    }

    // Smooth 3D Photo Pile travel (snaps cleanly on swipe, gently auto-glides if user is idle)
    if (this.pileTarget != null) {
      const diff = this.pileTarget - this.pilePos;
      this.pilePos += diff * Math.min(1, safeDt * 6.4);
      if (Math.abs(diff) < 0.003) {
        this.pilePos = this.pileTarget;
        this.pileTarget = null;
      }
    } else if (!this.paused) {
      this.pilePos += this.pileVelocity;
      this.pileVelocity *= Math.exp(-safeDt * 4.5);
      // Gentle automatic drift through memories after 4.5s of idle viewing
      if (this.elapsed - this.lastManualInteract > 4.5 && Math.abs(this.pileVelocity) < 0.001) {
        this.pilePos += 0.16 * safeDt;
      }
    }

    if (!this.paused) {
      this.orbitAngle += (0.12 + this.flurryEnergy * 0.3) * safeDt;
      this.snowAccumulation = Math.min(1.25, this.snowAccumulation + safeDt * (0.02 + this.flurryEnergy * 0.14));
    }

    // 2. Cozy hearth flames, embers & neon aurora
    this.hearth?.update(this.elapsed, lift);

    if (this.baseHalo) {
      this.baseHalo.mesh.rotation.z = this.elapsed * 0.07;
      this.baseHalo.mesh.scale.setScalar(0.55 + lift * 0.45);
      this.baseHalo.mesh.material.opacity = 0.25 + lift * 0.52 + Math.sin(this.elapsed * 2.4) * 0.06;
    }

    // 3. SKY TIER: Unobstructed animated neon "Happy New Year!" + gold 2027 + Sadakov Family
    if (this.crownGroup) {
      this.crownGroup.position.set(0, THREE.MathUtils.lerp(0.2, 1.16, crownBloom) + Math.sin(this.elapsed * 1.1) * 0.02, -0.2);
      this.crownGroup.scale.setScalar(Math.max(0.001, crownBloom));
      this.crownGroup.rotation.y = Math.sin(this.elapsed * 0.45) * 0.08;
      if (this.yearMesh) this.yearMesh.rotation.y = Math.sin(this.elapsed * 0.85) * 0.08;
    }
    this.neonGreeting?.update(this.elapsed, safeDt);

    if (this.orbitRing) {
      this.orbitRing.scale.setScalar(Math.max(0.01, pileBloom));
      this.orbitRing.material.opacity = 0.42 * pileBloom;
    }

    // 4. INTERACTIVE 3D DEPTH PHOTO PILE YOU MOVE THROUGH!
    // Front card sits boldly at z = +1.05 in warm firelight; deeper cards fan softly back into 3D space;
    // swiping forward glides the front photo cleanly past your shoulder as the whole 3D stack steps forward!
    const total = Math.max(1, this.photoNodes.length);
    const curPos = ((this.pilePos % total) + total) % total;

    this.photoNodes.forEach((node) => {
      // Signed depth d in [-1.8, total - 1.8): d = 0 is the front hero card right in front of you!
      let d = node.index - curPos;
      if (d < -1.8) d += total;
      if (d >= total - 1.8) d -= total;

      // Only show the lush stack of ~6 depth layers ahead + the outgoing card gliding past you
      const visible = d > -1.35 && d < 6.4;
      node.group.visible = visible;
      if (!visible) return;

      let x, y, z, rotY, rotZ, scale, opacity;
      const floatY = Math.sin(this.elapsed * 1.35 + node.phase) * 0.055;
      const floatTilt = Math.sin(this.elapsed * 0.95 + node.phase) * 0.032;

      if (d >= 0) {
        // Receding 3D depth pile fanning organically around the glowing holiday tree & presents!
        const fanSide = Math.sin(d * 1.48);
        const sideSpread = d < 0.35 ? 0.52 * d : 0.72 + Math.min(d, 4) * 0.16;
        x = d < 0.05 ? 0 : fanSide * sideSpread;
        y = 0.28 + Math.sin(d * 1.15) * 0.1 - d * 0.015 + floatY;
        z = 1.08 - d * 0.58;
        rotY = -x * 0.22 + Math.sin(this.elapsed * 0.7 + node.phase) * 0.04;
        rotZ = -fanSide * 0.05 * Math.min(1, d) + floatTilt;
        scale = Math.max(0.36, 0.96 - d * 0.09);
        opacity = d > 4.6 ? Math.max(0, 1 - (d - 4.6) / 1.8) : 1.0;
      } else {
        // Outgoing front photo gracefully swooping past the camera as you dive forward through the pile!
        const p = -d; // 0 -> 1.35
        const peelSide = node.index % 2 === 0 ? 1 : -1;
        x = peelSide * Math.pow(p, 1.3) * 1.45;
        y = 0.28 + p * 0.22 + floatY;
        z = 1.08 + p * 1.85;
        rotY = -peelSide * p * 0.55;
        rotZ = -peelSide * p * 0.22;
        scale = 0.96 + p * 0.18;
        opacity = Math.max(0, 1 - p / 1.05);
      }

      const finalScale = Math.max(0.001, pileBloom * scale);
      node.group.position.set(
        x * pileBloom,
        THREE.MathUtils.lerp(-0.45, y, pileBloom),
        z * pileBloom
      );
      node.group.scale.setScalar(finalScale);
      node.group.rotation.set(Math.cos(this.elapsed * 0.8 + node.phase) * 0.04, rotY, rotZ);

      node.frontMat.opacity = opacity;
      node.backMat.opacity = opacity;
      if (node.sheenMat) {
        node.sheenMat.uniforms.uTime.value = this.elapsed;
        node.sheenMat.uniforms.uHighlight.value = Math.max(0, 1 - Math.abs(d) * 0.45) * opacity;
      }
      if (node.snowCap) {
        const pile = Math.min(1.25, this.snowAccumulation * (0.85 + 0.25 * Math.sin(node.phase)));
        node.snowCap.scale.set(1, Math.max(0.25, pile), 1);
      }
      if (node.glowMesh) {
        const heroGlow = Math.exp(-d * d * 2.2);
        node.glowMesh.material.opacity = opacity * (0.14 + heroGlow * 0.34);
      }
    });

    // 5. Six sculpted 3D crystal snowflakes flanking 2027 & surrounding you in 360° space
    const flakeRadius = 1.78 * pileBloom;
    this.flakeNodes.forEach((node) => {
      const a = node.baseAngle - this.orbitAngle * 0.45 + this.elapsed * 0.06;
      const y = THREE.MathUtils.lerp(-0.2, 0.72, pileBloom) + Math.sin(this.elapsed * 1.15 + node.phase) * 0.12 * pileBloom;
      node.group.position.set(Math.sin(a) * flakeRadius, y, Math.cos(a) * flakeRadius - 0.25);
      node.group.scale.setScalar(Math.max(0.001, pileBloom));
      node.group.rotation.y = a + this.elapsed * (0.5 + this.flurryEnergy * 2.2);
      node.group.rotation.z = this.elapsed * (0.35 + this.flurryEnergy * 1.8) + node.phase;
      node.group.rotation.x = Math.sin(this.elapsed * 0.75 + node.phase) * 0.22;
    });

    // 6. Authentic 2026 neon passport ribbons orbiting softly at the hearth base
    this.dividerNodes.forEach((div) => {
      const a = div.baseAngle + this.orbitAngle;
      const r = (1.56 + Math.sin(this.elapsed * 0.65 + div.phase) * 0.02) * pileBloom;
      const y = THREE.MathUtils.lerp(-0.55, -0.62, pileBloom) + Math.cos(this.elapsed * 0.9 + div.phase) * 0.02;
      div.mesh.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      div.mesh.rotation.y = a;
      const frontness = (Math.cos(a) + 1) * 0.5;
      div.mesh.material.opacity = pileBloom * Math.max(0, (frontness - 0.35) * 1.55);
      div.mesh.scale.setScalar(Math.max(0.001, pileBloom));
    });

    // 7. Snowfield + neon fireworks + tap sparks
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
    this.updateCameraLayout();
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
    this.renderer.domElement.removeEventListener('wheel', this._onWheel);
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
