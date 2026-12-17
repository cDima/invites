import * as THREE from 'three';
import { FontLoader } from '../vendor/text/FontLoader.js';
import { TextGeometry } from '../vendor/text/TextGeometry.js';
import { CONFIG } from './config.js';
import { createCrystalSnowflake, createSnowfield, createSparkBurst } from './snowflakes.js';
import { NewYearFireworks } from './fireworks.js';

function easeOutCubic(x) {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
}

function easeInOutQuad(x) {
  const t = Math.min(1, Math.max(0, x));
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

// High-DPI canvas texture helper for crisp serif 3D ribbons & location banners
function makeTextTexture(text, {
  width = 1024,
  height = 192,
  font = 'italic 400 72px WinterSerif, Georgia, serif',
  color = '#f8f4ea',
  letterSpacing = '0px',
  glow = 'rgba(154,208,255,0.45)',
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
  ctx.fillStyle = color;
  if ('letterSpacing' in ctx) ctx.letterSpacing = letterSpacing;
  ctx.shadowColor = glow;
  ctx.shadowBlur = 18;
  ctx.fillText(text, width / 2, height / 2);

  if (line) {
    ctx.shadowBlur = 0;
    const grad = ctx.createLinearGradient(width * 0.14, 0, width * 0.86, 0);
    grad.addColorStop(0, 'rgba(229,193,123,0)');
    grad.addColorStop(0.5, 'rgba(229,193,123,0.78)');
    grad.addColorStop(1, 'rgba(229,193,123,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.5;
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

// Soft feathered radial halo texture (zero hard rectangle edges)
let cachedHaloTexture = null;
function getSoftHaloTexture() {
  if (cachedHaloTexture) return cachedHaloTexture;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 126);
  g.addColorStop(0, 'rgba(180, 224, 255, 0.52)');
  g.addColorStop(0.5, 'rgba(232, 199, 131, 0.22)');
  g.addColorStop(1, 'rgba(180, 224, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cachedHaloTexture = new THREE.CanvasTexture(c);
  cachedHaloTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedHaloTexture;
}

// Builds a frosted winter Polaroid photo card texture with location stamp
function makePolaroidCard(image, item) {
  const isLandscape = image.width > image.height * 1.08;
  const cardW = isLandscape ? 0.52 : 0.42;
  const cardH = isLandscape ? 0.45 : 0.53;

  const cw = isLandscape ? 820 : 660;
  const ch = isLandscape ? 710 : 830;
  const padX = 32;
  const padTop = 32;
  const padBottom = 112;
  const photoW = cw - padX * 2;
  const photoH = ch - padTop - padBottom;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  // Warm cream Polaroid paper
  const bg = ctx.createLinearGradient(0, 0, cw, ch);
  bg.addColorStop(0, '#fcf9f2');
  bg.addColorStop(1, '#eee7d8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);

  // Subtle gold hairline border
  ctx.strokeStyle = 'rgba(205, 165, 92, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, cw - 16, ch - 16);

  // Cover-fit image cleanly with top-weighted framing so faces stay centered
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
  ctx.restore();

  ctx.strokeStyle = 'rgba(14, 28, 48, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, padTop, photoW, photoH);

  // Location headline & short title in the Polaroid chin
  ctx.fillStyle = '#152842';
  ctx.font = 'italic 400 35px WinterSerif, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.location, cw / 2, ch - padBottom * 0.58);

  ctx.fillStyle = '#8b6a30';
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, sans-serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
  ctx.fillText(item.title.toUpperCase(), cw / 2, ch - padBottom * 0.23);

  const frontTex = new THREE.CanvasTexture(canvas);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.anisotropy = 4;

  // Engraved navy & gold backing texture
  const backCanvas = document.createElement('canvas');
  backCanvas.width = 512;
  backCanvas.height = 512;
  const bctx = backCanvas.getContext('2d');
  bctx.fillStyle = '#0d2038';
  bctx.fillRect(0, 0, 512, 512);
  bctx.strokeStyle = 'rgba(229,193,123,0.6)';
  bctx.lineWidth = 6;
  bctx.strokeRect(24, 24, 464, 464);
  bctx.fillStyle = '#e5c17b';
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
  const thickness = 0.014;
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xe3be75,
    metalness: 0.65,
    roughness: 0.28,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    roughness: 0.36,
    metalness: 0.04,
  });
  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 0.45,
    metalness: 0.2,
  });

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(cardW, cardH, thickness),
    [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]
  );
  group.add(mesh);

  const glowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW * 1.46, cardH * 1.46),
    new THREE.MeshBasicMaterial({
      map: getSoftHaloTexture(),
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  glowMesh.position.z = -thickness * 0.9;
  group.add(glowMesh);

  return { group, hitMesh: mesh, glowMesh, frontTex, backTex };
}

function makeEngravedBaseHalo() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;

  const rad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 240);
  rad.addColorStop(0, 'rgba(182, 224, 255, 0.36)');
  rad.addColorStop(0.52, 'rgba(229, 193, 123, 0.16)');
  rad.addColorStop(1, 'rgba(10, 22, 40, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(232, 200, 134, 0.58)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 185, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([5, 11]);
  ctx.strokeStyle = 'rgba(194, 227, 255, 0.52)';
  ctx.beginPath();
  ctx.arc(cx, cy, 214, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.strokeStyle = 'rgba(225, 242, 255, 0.45)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 185, cy + Math.sin(a) * 185);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 2.75),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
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
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Lighting — Nordic moonlight + warm champagne gold + icy rim
    this.scene.add(new THREE.AmbientLight(0xd2e6ff, 0.96));
    const keyLight = new THREE.DirectionalLight(0xffe7bd, 1.85);
    keyLight.position.set(2.4, 3.8, 3.2);
    this.scene.add(keyLight);
    const iceLight = new THREE.DirectionalLight(0x88c9ff, 1.35);
    iceLight.position.set(-2.8, 1.6, 2.2);
    this.scene.add(iceLight);
    const rimLight = new THREE.PointLight(0xffd484, 1.6, 8);
    rimLight.position.set(0, 0.9, 0.7);
    this.scene.add(rimLight);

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
    this.tiltX = 0;
    this.gyroOffsetX = 0;
    this.gyroOffsetY = 0;
    this.paused = false;
    this.disposed = false;
    this.openingSalvoFired = false;

    // Matrix smoothing for MindAR card tracking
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
    this.sparkBurst = createSparkBurst(48);
    this.bloomRig.add(this.sparkBurst.points);

    this.fireworks = new NewYearFireworks({ maxParticles: 960, crownSparks: 150 });
    this.fireworks.onBurst = () => this.onFireworkBurst();
    this.bloomRig.add(this.fireworks.group);

    this.iceMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      emissive: 0x3b78b8,
      emissiveIntensity: 0.34,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.94,
    });
    this.goldMaterial = new THREE.MeshStandardMaterial({
      color: 0xf1cb7a,
      emissive: 0x6b4710,
      emissiveIntensity: 0.26,
      metalness: 0.86,
      roughness: 0.2,
    });

    this.texturesToDispose = [];
    this.updateVirtualCamera();
    this.bindEvents();
  }

  bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    const dom = this.renderer.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let moved = 0;

    this._onPointerDown = (e) => {
      if (e.button && e.button !== 0) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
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

      // Both horizontal swipe & vertical drag sweep the top-to-bottom flying photo cascade!
      const flow = (dx * 0.00085) + (dy * 0.00125);
      this.cascadeOffset += flow;
      this.cascadeVelocity = flow * 0.72;
      this.orbitAngle += dx * 0.0052;
      this.orbitVelocity = dx * 0.0042;
      if (this.mode !== 'tracked') {
        this.tiltX = THREE.MathUtils.clamp(this.tiltX + dy * 0.0016, -0.24, 0.34);
      }
    };

    this._onPointerUp = (e) => {
      if (!dragging) return;
      dragging = false;
      if (moved < 10) this.handleTap(e.clientX, e.clientY);
    };

    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  async load() {
    this.onProgress(0.08, 'Crystallizing snowflakes…');
    try {
      await document.fonts.ready;
    } catch {}

    // 1. Engraved frost halo resting on card plane
    this.baseHalo = makeEngravedBaseHalo();
    this.bloomRig.add(this.baseHalo.mesh);
    this.texturesToDispose.push(this.baseHalo.tex);

    // 2. Central grand crystal snowflake lifting from the card crest
    const centerCrystal = createCrystalSnowflake({
      seed: 17,
      radius: 0.34,
      iceMaterial: this.iceMaterial,
      goldMaterial: this.goldMaterial,
    });
    this.centerCrystal = centerCrystal.group;
    this.bloomRig.add(this.centerCrystal);

    // 3. GPU 1,100-particle shimmering snowfield
    this.snowfield = createSnowfield(1100);
    this.bloomRig.add(this.snowfield.points);

    this.onProgress(0.24, 'Sculpting 2027 crown…');

    // 4. Centerpiece greeting crown
    this.crownGroup = new THREE.Group();
    this.bloomRig.add(this.crownGroup);

    const happyTex = makeTextTexture(CONFIG.greeting, {
      width: 1024,
      height: 170,
      font: 'italic 400 78px WinterSerif, Georgia, serif',
      color: '#fbf7ee',
      glow: 'rgba(148, 206, 255, 0.55)',
    });
    this.texturesToDispose.push(happyTex);
    const happyMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.14, 0.195),
      new THREE.MeshBasicMaterial({ map: happyTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    happyMesh.position.set(0, 0.25, 0);
    this.crownGroup.add(happyMesh);

    const sigTex = makeTextTexture(CONFIG.family.toUpperCase(), {
      width: 1024,
      height: 120,
      font: '600 32px -apple-system, BlinkMacSystemFont, sans-serif',
      color: '#ebd095',
      letterSpacing: '9px',
      glow: 'rgba(229, 193, 123, 0.42)',
      line: true,
    });
    this.texturesToDispose.push(sigTex);
    const sigMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.128),
      new THREE.MeshBasicMaterial({ map: sigTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    sigMesh.position.set(0, -0.22, 0);
    this.crownGroup.add(sigMesh);

    // Extruded 3D gold "2027"
    try {
      const font = await new Promise((resolve, reject) => {
        new FontLoader().load(CONFIG.font3d, resolve, undefined, reject);
      });
      const yearGeo = new TextGeometry(CONFIG.year, {
        font,
        size: 0.24,
        depth: 0.045,
        curveSegments: 10,
        bevelEnabled: true,
        bevelThickness: 0.012,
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
        color: '#f1cb7a',
      });
      this.texturesToDispose.push(fallbackTex);
      this.yearMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.28),
        new THREE.MeshBasicMaterial({ map: fallbackTex, transparent: true, side: THREE.DoubleSide })
      );
      this.crownGroup.add(this.yearMesh);
    }

    // 5. Load all 13 family travel photos for the main roaming ring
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

    const photoTotal = CONFIG.photos.length;
    CONFIG.photos.forEach((item, index) => {
      if (!imageMap.has(item.id)) return;
      const card = makePolaroidCard(imageMap.get(item.id), item);
      card.hitMesh.userData.photoIndex = index;
      card.hitMesh.userData.item = item;
      this.hitTargets.push(card.hitMesh);

      this.orbitGroup.add(card.group);
      this.photoNodes.push({
        item,
        index,
        baseAngle: (index / photoTotal) * Math.PI * 2,
        group: card.group,
        glowMesh: card.glowMesh,
        phase: index * 1.13,
        // Gentle alternating vertical wave so roaming feels organic and layered
        yBase: 0.25 + (index % 2 === 0 ? 0.04 : -0.04),
      });
    });

    // 6. Upper twinkling constellation halo of 6 sculpted 3D hero snowflakes (tappable for wishes!)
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

    // 7. Floating destination banners ("WOODINVILLE · CHICAGO", "VENICE · ROME · ITALY", etc.)
    const divTotal = CONFIG.locationDividers.length;
    CONFIG.locationDividers.forEach((label, idx) => {
      const tex = makeTextTexture(label, {
        width: 860,
        height: 112,
        font: '600 30px -apple-system, BlinkMacSystemFont, sans-serif',
        color: '#eaf4ff',
        letterSpacing: '6px',
        glow: 'rgba(130, 198, 255, 0.65)',
        line: true,
      });
      this.texturesToDispose.push(tex);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.82, 0.106),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.9,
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

    // Subtle shimmering gold orbital ring track
    const ringGeo = new THREE.TorusGeometry(1.36, 0.0045, 8, 108);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe6c47f,
      transparent: true,
      opacity: 0.4,
    });
    this.orbitRing = new THREE.Mesh(ringGeo, ringMat);
    this.orbitRing.rotation.x = Math.PI / 2;
    this.orbitRing.position.y = 0.04;
    this.bloomRig.add(this.orbitRing);

    this.onProgress(1, 'Ready!');
  }

  updateVirtualCamera() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const camZ = aspect < 0.72 ? 4.85 : aspect < 1.0 ? 4.25 : 3.65;
    const camY = aspect < 0.72 ? 0.58 : 0.5;
    this.camera.fov = 46;
    this.camera.position.set(0, camY, camZ);
    this.camera.lookAt(0, 0.34, 0);
    this.camera.updateProjectionMatrix();
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'virtual') {
      this.renderer.setClearColor(0x000000, 0);
      this.anchorRoot.position.set(0, -0.18, 0);
      this.anchorRoot.rotation.set(0, 0, 0);
      this.anchorRoot.scale.setScalar(1);
      this.bloomRig.rotation.set(0, 0, 0);
      this.updateVirtualCamera();
    } else if (mode === 'camera') {
      this.renderer.setClearColor(0x000000, 0);
      this.anchorRoot.position.set(0, -0.22, -3.1);
      this.anchorRoot.rotation.set(0, 0, 0);
      this.anchorRoot.scale.setScalar(0.84);
      this.bloomRig.rotation.set(0, 0, 0);
      this.camera.fov = 54;
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this.camera.updateProjectionMatrix();
    } else if (mode === 'tracked') {
      this.renderer.setClearColor(0x000000, 0);
      // Printed card lies in XY plane; lift snowflakes & travel photos out along +Z normal
      this.bloomRig.rotation.set(Math.PI / 2, 0, 0);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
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

  triggerFireworks() {
    this.fireworks?.launchSalvo();
  }

  burstFireworksNow() {
    // Immediate festive 3-shell burst for instant delight & deterministic inspection
    this.fireworks?.burstAt(-1.12, 1.36, -0.65);
    this.fireworks?.burstAt(1.14, 1.44, -0.72);
    this.fireworks?.burstAt(0.06, 1.62, -0.9);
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
    this.targetScale.multiplyScalar(0.58);

    if (!this.hasPose) {
      this.smoothedPos.copy(this.targetPos);
      this.smoothedQuat.copy(this.targetQuat);
      this.smoothedScale.copy(this.targetScale);
      this.hasPose = true;
    }
  }

  setGyro(beta, gamma) {
    if (beta == null || gamma == null) return;
    this.gyroOffsetX = THREE.MathUtils.clamp((gamma / 45) * 0.28, -0.35, 0.35);
    this.gyroOffsetY = THREE.MathUtils.clamp(((beta - 55) / 45) * 0.2, -0.25, 0.25);
  }

  triggerFlurry() {
    this.flurryEnergy = 1.0;
    this.orbitVelocity += 0.042;
  }

  focusPhotoByIndex(index) {
    const total = this.photoNodes.length;
    if (!total || index < 0 || index >= total) return;
    // Bring this photo smoothly to center-front stage (u = 0.50 -> front-center eye level!)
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
      // Tapping open sky launches a celebratory New Year firework right toward that spot!
      const tx = THREE.MathUtils.clamp(this.pointer.x * 1.45, -1.5, 1.5);
      const ty = THREE.MathUtils.clamp(0.85 + this.pointer.y * 0.9, 0.65, 1.85);
      this.fireworks?.launchRocket({ targetX: tx, targetY: ty, targetZ: -0.75 });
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

    if (this.mode === 'tracked' && this.hasPose) {
      const smooth = 1 - Math.exp(-safeDt * 14);
      this.smoothedPos.lerp(this.targetPos, smooth);
      this.smoothedQuat.slerp(this.targetQuat, smooth);
      this.smoothedScale.lerp(this.targetScale, smooth);
      this.anchorRoot.position.copy(this.smoothedPos);
      this.anchorRoot.quaternion.copy(this.smoothedQuat);
      this.anchorRoot.scale.copy(this.smoothedScale);
    } else if (this.mode !== 'tracked') {
      const targetPitch = this.tiltX + this.gyroOffsetY;
      const targetYaw = this.gyroOffsetX;
      this.bloomRig.rotation.x += (targetPitch - this.bloomRig.rotation.x) * 0.08;
      this.bloomRig.rotation.y += (targetYaw - this.bloomRig.rotation.y) * 0.08;
    }

    const lift = easeOutCubic(this.bloomElapsed / 3.0);
    const orbitBloom = easeInOutQuad((this.bloomElapsed - 0.5) / 2.7);
    const crownBloom = easeOutCubic((this.bloomElapsed - 0.85) / 2.3);

    if (this.flurryEnergy > 0.001) this.flurryEnergy *= Math.exp(-safeDt * 0.72);
    else this.flurryEnergy = 0;

    // Fire celebratory opening New Year 2027 firework salvo once the crown rises!
    if (!this.openingSalvoFired && crownBloom > 0.72) {
      this.openingSalvoFired = true;
      this.fireworks?.launchSalvo();
    }

    if (this.targetCascadeOffset != null) {
      const delta = this.targetCascadeOffset - this.cascadeOffset;
      this.cascadeOffset += delta * Math.min(1, safeDt * 5.8);
      if (Math.abs(delta) < 0.0008) this.targetCascadeOffset = null;
    } else if (!this.paused) {
      // Smooth continuous top-to-bottom flying stream (complete 13-photo cycle every ~28s)
      this.cascadeOffset += (0.034 + this.flurryEnergy * 0.065) * safeDt + this.cascadeVelocity;
      this.cascadeVelocity *= Math.exp(-safeDt * 3.8);
    }

    if (!this.paused) {
      this.orbitAngle += (0.14 + this.flurryEnergy * 0.34) * safeDt + this.orbitVelocity;
      this.orbitVelocity *= Math.exp(-safeDt * 3.8);
    }

    if (this.baseHalo) {
      this.baseHalo.mesh.rotation.z = this.elapsed * 0.08;
      this.baseHalo.mesh.scale.setScalar(0.55 + lift * 0.45);
      this.baseHalo.mesh.material.opacity = 0.25 + lift * 0.48 + Math.sin(this.elapsed * 2.2) * 0.06;
    }

    if (this.centerCrystal) {
      const y = THREE.MathUtils.lerp(0.01, 0.14, lift) + Math.sin(this.elapsed * 1.4) * 0.02 * lift;
      this.centerCrystal.position.set(0, y, 0);
      this.centerCrystal.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, -1.08, lift);
      this.centerCrystal.rotation.z = this.elapsed * (0.28 + this.flurryEnergy * 1.6);
      this.centerCrystal.rotation.y = Math.sin(this.elapsed * 0.7) * 0.2 * lift;
      this.centerCrystal.scale.setScalar(0.62 + lift * 0.38);
    }

    if (this.crownGroup) {
      this.crownGroup.position.set(0, THREE.MathUtils.lerp(0.2, 1.02, crownBloom) + Math.sin(this.elapsed * 1.15) * 0.02, 0);
      this.crownGroup.scale.setScalar(Math.max(0.001, crownBloom));
      this.crownGroup.rotation.y = Math.sin(this.elapsed * 0.55) * 0.12;
      if (this.yearMesh) this.yearMesh.rotation.y = Math.sin(this.elapsed * 0.9) * 0.1;
    }

    if (this.orbitRing) {
      this.orbitRing.scale.setScalar(Math.max(0.01, orbitBloom));
      this.orbitRing.material.opacity = 0.36 * orbitBloom;
    }

    // Dynamic top-to-bottom spiraling flight cascade of all 13 family travel Polaroids!
    const photoTotal = Math.max(1, this.photoNodes.length);
    this.photoNodes.forEach((node) => {
      // u cycles smoothly 0 (high starry sky) -> 0.5 (front center showcase) -> 1.0 (bottom snow-lit glow)
      const rawU = node.index / photoTotal + this.cascadeOffset;
      const u = ((rawU % 1) + 1) % 1;

      // Smooth fade/scale envelope at the top entry and bottom exit of the waterfall spiral
      const enterEnv = THREE.MathUtils.smoothstep(u, 0.0, 0.13);
      const exitEnv = 1 - THREE.MathUtils.smoothstep(u, 0.87, 1.0);
      const env = enterEnv * exitEnv;

      // Sweeping helical path descending top -> bottom with 2.2 dramatic spiral turns
      // Anchored so u = 0.5 lands directly front-center (angle = 0 -> x = 0, z = +radius)!
      const helixAngle = (u - 0.5) * Math.PI * 4.4;
      const radius = (0.78 + 0.68 * Math.sin(u * Math.PI)) * orbitBloom;
      const verticalY = THREE.MathUtils.lerp(1.42, -0.58, u);
      const swoopBob = Math.sin(this.elapsed * 1.45 + node.phase) * 0.055 * orbitBloom;

      const x = Math.sin(helixAngle) * radius;
      const z = Math.cos(helixAngle) * radius;
      const y = THREE.MathUtils.lerp(0.05, verticalY + swoopBob, orbitBloom);

      node.group.position.set(x, y, z);

      const frontness = (Math.cos(helixAngle) + 1) * 0.5;
      const spotlight = Math.exp(-Math.pow((u - 0.5) * 4.2, 2)); // soft hero emphasis near mid-front
      const s = Math.max(0.001, orbitBloom * env * (0.68 + frontness * 0.28 + spotlight * 0.16));
      node.group.scale.setScalar(s);

      // Graceful gliding bank & sway along the spiral trajectory while keeping photos readable
      node.group.rotation.y = Math.sin(helixAngle) * 0.44;
      node.group.rotation.z = -Math.cos(helixAngle) * 0.075 + Math.sin(this.elapsed * 1.1 + node.phase) * 0.04;
      node.group.rotation.x = (u - 0.5) * -0.18 + Math.cos(this.elapsed * 0.9 + node.phase) * 0.03;
      if (node.glowMesh) {
        node.glowMesh.material.opacity = env * (0.1 + frontness * 0.24 + spotlight * 0.18);
      }
    });

    // Upper halo of 6 sculpted 3D hero snowflakes (counter-drifting gently for depth!)
    const flakeRadius = 1.05 * orbitBloom;
    this.flakeNodes.forEach((node) => {
      const a = node.baseAngle - this.orbitAngle * 0.55 + this.elapsed * 0.08;
      const y = THREE.MathUtils.lerp(0.04, 0.72, orbitBloom) + Math.sin(this.elapsed * 1.3 + node.phase) * 0.055 * orbitBloom;
      node.group.position.set(Math.sin(a) * flakeRadius, y, Math.cos(a) * flakeRadius);
      node.group.scale.setScalar(Math.max(0.001, orbitBloom));
      node.group.rotation.y = a + this.elapsed * (0.55 + this.flurryEnergy * 2.4);
      node.group.rotation.z = this.elapsed * (0.38 + this.flurryEnergy * 2.0) + node.phase;
      node.group.rotation.x = Math.sin(this.elapsed * 0.8 + node.phase) * 0.24;
    });

    // Floating destination banners beneath the Polaroid orbit (front-facing only)
    this.dividerNodes.forEach((div) => {
      const a = div.baseAngle + this.orbitAngle;
      const r = (1.46 + Math.sin(this.elapsed * 0.7 + div.phase) * 0.025) * orbitBloom;
      const y = THREE.MathUtils.lerp(0.02, -0.18, orbitBloom) + Math.cos(this.elapsed * 1.0 + div.phase) * 0.02;
      div.mesh.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      div.mesh.rotation.y = a;
      const frontness = (Math.cos(a) + 1) * 0.5;
      div.mesh.material.opacity = orbitBloom * Math.max(0, (frontness - 0.36) * 1.55);
      div.mesh.scale.setScalar(Math.max(0.001, orbitBloom));
    });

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
    if (this.snowfield) {
      this.snowfield.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    }
    this.fireworks?.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
    this.sparkBurst?.dispose();
    this.texturesToDispose.forEach((t) => t?.dispose());
    this.iceMaterial.dispose();
    this.goldMaterial.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
