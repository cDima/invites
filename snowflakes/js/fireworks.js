import * as THREE from 'three';

const PALETTES = [
  [new THREE.Color(0xfff6d1), new THREE.Color(0xffc14d), new THREE.Color(0xff6b2b)], // Warm Champagne & Hearth Gold
  [new THREE.Color(0xffffff), new THREE.Color(0x5ae8ff), new THREE.Color(0x2d8cff)], // Electric Neon Ice Cyan
  [new THREE.Color(0xfff0fa), new THREE.Color(0xff5ec4), new THREE.Color(0xff9e6d)], // Neon Rose & Coral Spark
  [new THREE.Color(0xf6eeff), new THREE.Color(0xc27bff), new THREE.Color(0x63e8ff)], // Peaceful Aurora Lavender
  [new THREE.Color(0xeffff8), new THREE.Color(0x66ffcc), new THREE.Color(0xffd466)], // Northern Lights Mint-Gold
];

// Pooled GPU-rendered New Year 2027 Fireworks + Golden Crown Sparklers (zero per-frame allocations)
export class NewYearFireworks {
  constructor({ maxParticles = 960, crownSparks = 140 } = {}) {
    this.group = new THREE.Group();
    this.maxParticles = maxParticles;
    this.cursor = 0;

    // 1. Firework burst + rocket trail particle pool
    this.pos = new Float32Array(maxParticles * 3);
    this.vel = new Float32Array(maxParticles * 3);
    this.col = new Float32Array(maxParticles * 3);
    this.age = new Float32Array(maxParticles);
    this.life = new Float32Array(maxParticles);
    this.size = new Float32Array(maxParticles);
    this.drag = new Float32Array(maxParticles);
    this.twinkle = new Float32Array(maxParticles);

    for (let i = 0; i < maxParticles; i++) {
      this.age[i] = 99;
      this.life[i] = 1;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(maxParticles), 1));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.alphaAttr = this.geo.attributes.aAlpha;

    this.uniforms = {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aAlpha;
        attribute float aSize;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = max(0.7, -mv.z);
          gl_PointSize = clamp((aSize * uPixelRatio) / dist, 0.0, 42.0) * step(0.01, aAlpha);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          // Hot bright spark core + soft cross-flare glint
          float core = exp(-d * d * 24.0);
          float halo = smoothstep(0.5, 0.0, d) * 0.55;
          float crossFlare = exp(-abs(uv.x) * 18.0) * exp(-abs(uv.y) * 5.0) + exp(-abs(uv.y) * 18.0) * exp(-abs(uv.x) * 5.0);
          float intensity = clamp(core + halo + crossFlare * 0.25, 0.0, 1.35);
          vec3 col = mix(vColor, vec3(1.0, 0.99, 0.94), core * 0.65);
          gl_FragColor = vec4(col, clamp(intensity * vAlpha, 0.0, 1.0));
        }
      `,
    });

    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    // 2. Active rising rockets that burst into shells at their apex
    this.rockets = [];

    // 3. Continuous golden 2027 crown sparkler embers
    this.crownCount = crownSparks;
    this.cPos = new Float32Array(crownSparks * 3);
    this.cSeed = new Float32Array(crownSparks * 4);
    for (let i = 0; i < crownSparks; i++) {
      const i4 = i * 4;
      this.cSeed[i4] = Math.random(); // phase offset
      this.cSeed[i4 + 1] = 0.6 + Math.random() * 0.9; // speed
      this.cSeed[i4 + 2] = (Math.random() - 0.5) * 1.08; // x spread across "2027"
      this.cSeed[i4 + 3] = Math.random() * Math.PI * 2; // radial angle
    }
    this.cGeo = new THREE.BufferGeometry();
    this.cGeo.setAttribute('position', new THREE.BufferAttribute(this.cPos, 3));
    this.cGeo.setAttribute('aSeed', new THREE.BufferAttribute(this.cSeed, 4));
    this.cUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };
    this.cMat = new THREE.ShaderMaterial({
      uniforms: this.cUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uIntensity;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          float cycle = fract(uTime * aSeed.y * 0.55 + aSeed.x);
          float ang = aSeed.w + uTime * 0.9;
          float spread = 0.08 + cycle * 0.42;

          vec3 p;
          p.x = aSeed.z + cos(ang) * spread;
          p.y = 1.02 + sin(cycle * 3.14159) * 0.34 - cycle * cycle * 0.24;
          p.z = sin(ang) * spread * 0.65;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = max(0.7, -mv.z);
          float fade = sin(cycle * 3.14159) * (0.55 + 0.45 * sin(uTime * 14.0 + aSeed.x * 40.0));
          vAlpha = fade * uIntensity;
          gl_PointSize = clamp((19.0 * uPixelRatio) / dist, 2.0, 22.0) * (1.0 - cycle * 0.45);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float spark = exp(-d * d * 28.0) + smoothstep(0.48, 0.0, d) * 0.4;
          vec3 col = mix(vec3(1.0, 0.78, 0.34), vec3(1.0, 0.98, 0.88), exp(-d * d * 32.0));
          gl_FragColor = vec4(col, clamp(spark * vAlpha, 0.0, 1.0));
        }
      `,
    });
    this.crownPoints = new THREE.Points(this.cGeo, this.cMat);
    this.crownPoints.frustumCulled = false;
    this.group.add(this.crownPoints);

    this.autoTimer = 1.6;
    this.onBurst = null;
  }

  spawnParticle(x, y, z, vx, vy, vz, color, life, size, drag = 1.7, twinkle = 0.5) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.col[i3] = color.r;
    this.col[i3 + 1] = color.g;
    this.col[i3 + 2] = color.b;
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i] = size;
    this.drag[i] = drag;
    this.twinkle[i] = twinkle;
    this.alphaAttr.array[i] = 1;
  }

  // Launch a glowing rocket that arcs up and explodes into a New Year shell
  launchRocket({ targetX = null, targetY = null, targetZ = null, paletteIdx = null } = {}) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const tx = targetX ?? side * (0.65 + Math.random() * 1.15);
    const ty = targetY ?? 1.05 + Math.random() * 0.72;
    const tz = targetZ ?? -0.55 - Math.random() * 0.95;

    const startX = tx * 0.55;
    const startY = -0.35;
    const startZ = tz + 0.12;
    const duration = 0.58 + Math.random() * 0.24;

    this.rockets.push({
      x: startX,
      y: startY,
      z: startZ,
      startX,
      startY,
      startZ,
      tx,
      ty,
      tz,
      age: 0,
      duration,
      trailAccum: 0,
      palette: PALETTES[paletteIdx != null ? paletteIdx % PALETTES.length : Math.floor(Math.random() * PALETTES.length)],
    });
  }

  // Immediate firework shell burst (chrysanthemum + neon inner ring + trailing willow sparks)
  burstAt(x, y, z, palette = null) {
    const pal = palette || PALETTES[Math.floor(Math.random() * PALETTES.length)];
    const shellCount = 92;
    const isRing = Math.random() < 0.45;

    // Bright flash core
    this.spawnParticle(x, y, z, 0, 0, 0, pal[0], 0.32, 86, 2.5, 0);

    for (let i = 0; i < shellCount; i++) {
      let dx, dy, dz;
      if (isRing && i < 42) {
        const a = (i / 42) * Math.PI * 2;
        dx = Math.cos(a);
        dy = Math.sin(a);
        dz = (Math.random() - 0.5) * 0.24;
      } else {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        dx = Math.sin(phi) * Math.cos(theta);
        dy = Math.cos(phi);
        dz = Math.sin(phi) * Math.sin(theta);
      }

      const speed = (i < 30 ? 0.62 : 1.15) + Math.random() * 0.62;
      const c = pal[i % pal.length];
      const life = 1.35 + Math.random() * 0.85;
      const size = 25 + Math.random() * 20;
      this.spawnParticle(
        x,
        y,
        z,
        dx * speed,
        dy * speed + 0.16,
        dz * speed,
        c,
        life,
        size,
        1.48 + Math.random() * 0.4,
        0.55 + Math.random() * 0.45
      );
    }

    // Secondary golden willow glitter tails
    for (let j = 0; j < 26; j++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 0.28 + Math.random() * 0.5;
      this.spawnParticle(
        x,
        y,
        z,
        Math.cos(a) * speed,
        0.16 + Math.random() * 0.4,
        Math.sin(a) * speed,
        pal[0],
        1.85 + Math.random() * 0.55,
        19,
        1.15,
        1.0
      );
    }

    if (this.onBurst) this.onBurst();
  }

  // Trigger a celebratory 3-rocket New Year 2027 salvo!
  launchSalvo() {
    this.launchRocket({ targetX: -1.15, targetY: 1.38, targetZ: -0.75, paletteIdx: 0 });
    setTimeout(() => this.launchRocket({ targetX: 1.18, targetY: 1.48, targetZ: -0.82, paletteIdx: 1 }), 180);
    setTimeout(() => this.launchRocket({ targetX: 0.08, targetY: 1.66, targetZ: -1.0, paletteIdx: 2 }), 360);
  }

  update(dt, elapsed, intensity = 1) {
    const safeDt = Math.min(dt, 0.05);

    // Update continuous golden sparklers around "2027"
    this.cUniforms.uTime.value = elapsed;
    this.cUniforms.uIntensity.value = intensity;

    // Gentle celebratory auto-fireworks cadence once scene has bloomed
    if (intensity > 0.75) {
      this.autoTimer -= safeDt;
      if (this.autoTimer <= 0) {
        this.launchRocket();
        this.autoTimer = 2.4 + Math.random() * 1.9;
      }
    }

    // Advance rising rockets and emit warm spark tails
    for (let r = this.rockets.length - 1; r >= 0; r--) {
      const rk = this.rockets[r];
      rk.age += safeDt;
      const p = Math.min(1, rk.age / rk.duration);
      const ease = 1 - Math.pow(1 - p, 2);
      rk.x = THREE.MathUtils.lerp(rk.startX, rk.tx, p);
      rk.y = THREE.MathUtils.lerp(rk.startY, rk.ty, ease);
      rk.z = THREE.MathUtils.lerp(rk.startZ, rk.tz, p);

      rk.trailAccum += safeDt;
      if (rk.trailAccum >= 0.025) {
        rk.trailAccum = 0;
        this.spawnParticle(
          rk.x + (Math.random() - 0.5) * 0.02,
          rk.y,
          rk.z,
          (Math.random() - 0.5) * 0.08,
          -0.18 - Math.random() * 0.14,
          (Math.random() - 0.5) * 0.08,
          rk.palette[0],
          0.42,
          17,
          2.2,
          0.3
        );
      }

      if (p >= 1) {
        this.burstAt(rk.tx, rk.ty, rk.tz, rk.palette);
        this.rockets.splice(r, 1);
      }
    }

    // Integrate burst particle physics (drag + willow gravity + strobe twinkle)
    const alphaArr = this.alphaAttr.array;
    const gravity = 0.52;
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.age[i] >= this.life[i]) {
        alphaArr[i] = 0;
        continue;
      }
      this.age[i] += safeDt;
      const lifeRatio = this.age[i] / this.life[i];
      if (lifeRatio >= 1) {
        alphaArr[i] = 0;
        continue;
      }

      const i3 = i * 3;
      const damp = Math.exp(-this.drag[i] * safeDt);
      this.vel[i3] *= damp;
      this.vel[i3 + 1] = this.vel[i3 + 1] * damp - gravity * safeDt;
      this.vel[i3 + 2] *= damp;

      this.pos[i3] += this.vel[i3] * safeDt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * safeDt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * safeDt;

      const fade = Math.pow(1 - lifeRatio, 1.35);
      const strobe = this.twinkle[i] > 0.35
        ? 0.55 + 0.45 * Math.sin(elapsed * 22.0 + i * 3.7)
        : 1.0;
      alphaArr[i] = fade * strobe;
    }

    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
  }

  setPixelRatio(pr) {
    this.uniforms.uPixelRatio.value = pr;
    this.cUniforms.uPixelRatio.value = pr;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.cGeo.dispose();
    this.cMat.dispose();
  }
}
