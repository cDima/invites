import * as THREE from 'three';

// Cozy festive 3D Holiday Evergreen Tree full of wrapped presents, twinkling ornaments,
// warm flickering candlelight, rising golden fairy sparkles & peaceful neon aurora!
export class CozyHearthAndMagic {
  constructor() {
    this.group = new THREE.Group();

    const treeRoot = new THREE.Group();
    treeRoot.position.set(0, -0.64, 0);
    this.treeRoot = treeRoot;
    this.group.add(treeRoot);

    // 1. Snowy frosted pedestal & champagne-gold trim ring
    const snowBaseMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f9ff,
      emissive: 0x2a4566,
      emissiveIntensity: 0.25,
      roughness: 0.45,
      clearcoat: 0.4,
    });
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.08, 36), snowBaseMat);
    baseDisc.position.y = -0.02;
    treeRoot.add(baseDisc);

    const goldRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.015, 10, 54),
      new THREE.MeshStandardMaterial({
        color: 0xf4cc74,
        emissive: 0x7c4e12,
        emissiveIntensity: 0.35,
        metalness: 0.86,
        roughness: 0.2,
      })
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.018;
    treeRoot.add(goldRim);

    // 2. Sculpted multi-tier Evergreen Holiday Tree with snowy frosted tips
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.9 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.22, 12), trunkMat);
    trunk.position.y = 0.11;
    treeRoot.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({
      color: 0x165239,
      emissive: 0x0a261a,
      emissiveIntensity: 0.35,
      roughness: 0.72,
      metalness: 0.05,
    });
    const snowTipMat = new THREE.MeshStandardMaterial({
      color: 0xeef7ff,
      emissive: 0x3a648a,
      emissiveIntensity: 0.28,
      roughness: 0.55,
    });

    const tiers = [
      { y: 0.32, r: 0.44, h: 0.34 },
      { y: 0.52, r: 0.37, h: 0.31 },
      { y: 0.70, r: 0.29, h: 0.28 },
      { y: 0.86, r: 0.21, h: 0.24 },
      { y: 0.99, r: 0.13, h: 0.20 },
    ];
    tiers.forEach((t, idx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 12), pineMat);
      cone.position.y = t.y;
      cone.rotation.y = idx * 0.42;
      treeRoot.add(cone);

      // Soft snowy frosting collar tucked on each bough tier
      const frostRing = new THREE.Mesh(new THREE.TorusGeometry(t.r * 0.74, 0.022, 6, 12), snowTipMat);
      frostRing.rotation.x = Math.PI / 2;
      frostRing.position.y = t.y - t.h * 0.34;
      frostRing.rotation.z = idx * 0.42;
      treeRoot.add(frostRing);
    });

    // Radiant champagne-gold spinning star crown at the tree peak!
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe48c,
      emissive: 0xffb833,
      emissiveIntensity: 0.95,
      metalness: 0.88,
      roughness: 0.15,
    });
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, 1.14, 0);
    const starA = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), starMat);
    starA.scale.set(1, 1.35, 0.45);
    const starB = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), starMat);
    starB.scale.set(1.35, 1, 0.45);
    starB.rotation.z = Math.PI / 4;
    this.starGroup.add(starA, starB);
    treeRoot.add(this.starGroup);

    // 3. Twinkling ornaments & fairy-light bulbs spiraling gracefully up the tree!
    this.ornaments = [];
    const bulbGeo = new THREE.SphereGeometry(0.021, 8, 8);
    const bulbColors = [0xffd86b, 0xff5e8e, 0x6ce8ff, 0xfff7dd, 0xff9a44, 0xc98bff];
    for (let i = 0; i < 42; i++) {
      const frac = i / 41;
      const y = 0.21 + frac * 0.84;
      const maxR = THREE.MathUtils.lerp(0.41, 0.08, frac);
      const ang = frac * Math.PI * 10.5;
      const c = bulbColors[i % bulbColors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.4,
      });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(Math.cos(ang) * maxR, y, Math.sin(ang) * maxR);
      treeRoot.add(bulb);
      this.ornaments.push({ mat, phase: i * 0.85 });
    }

    // 4. Cluster of 10 beautifully wrapped Holiday Presents with metallic ribbons & bows!
    const boxPalette = [
      { box: 0xb9233c, ribbon: 0xf7d37c }, // Ruby crimson & gold
      { box: 0x1c4c85, ribbon: 0xe6f4ff }, // Royal sapphire & silver
      { box: 0xd9a74a, ribbon: 0xfff8e6 }, // Champagne gold & ivory
      { box: 0x1b6d4f, ribbon: 0xffd269 }, // Emerald velvet & gold
      { box: 0x7c3b85, ribbon: 0xffb6d9 }, // Festive plum & rose
      { box: 0xf2e9d8, ribbon: 0xc93048 }, // Cream pearl & berry red
    ];
    const presentsSpec = [
      { ang: 0.15, dist: 0.34, w: 0.15, h: 0.12, d: 0.14 },
      { ang: 0.78, dist: 0.40, w: 0.18, h: 0.11, d: 0.13 },
      { ang: 1.42, dist: 0.33, w: 0.13, h: 0.16, d: 0.13 },
      { ang: 2.05, dist: 0.42, w: 0.16, h: 0.10, d: 0.16 },
      { ang: 2.68, dist: 0.35, w: 0.14, h: 0.14, d: 0.12 },
      { ang: 3.30, dist: 0.41, w: 0.17, h: 0.12, d: 0.15 },
      { ang: 3.95, dist: 0.33, w: 0.13, h: 0.15, d: 0.14 },
      { ang: 4.58, dist: 0.42, w: 0.16, h: 0.11, d: 0.14 },
      { ang: 5.20, dist: 0.36, w: 0.14, h: 0.13, d: 0.14 },
      { ang: 5.78, dist: 0.43, w: 0.15, h: 0.09, d: 0.15 },
    ];

    const bowGeo = new THREE.TorusGeometry(0.022, 0.007, 6, 12);
    presentsSpec.forEach((p, idx) => {
      const pal = boxPalette[idx % boxPalette.length];
      const pGroup = new THREE.Group();
      const boxMat = new THREE.MeshPhysicalMaterial({
        color: pal.box,
        roughness: 0.36,
        metalness: 0.12,
        clearcoat: 0.5,
      });
      const ribMat = new THREE.MeshStandardMaterial({
        color: pal.ribbon,
        emissive: pal.ribbon,
        emissiveIntensity: 0.18,
        metalness: 0.75,
        roughness: 0.22,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), boxMat);
      body.position.y = p.h / 2;
      pGroup.add(body);

      // Crossed satin ribbons
      const ribA = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.006, p.h + 0.005, p.d * 0.18), ribMat);
      ribA.position.y = p.h / 2;
      const ribB = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.18, p.h + 0.005, p.d + 0.006), ribMat);
      ribB.position.y = p.h / 2;
      pGroup.add(ribA, ribB);

      // Little bow loops on top
      const bow1 = new THREE.Mesh(bowGeo, ribMat);
      bow1.position.set(-0.014, p.h + 0.015, 0);
      bow1.rotation.set(0.3, 0.4, 0.5);
      const bow2 = new THREE.Mesh(bowGeo, ribMat);
      bow2.position.set(0.014, p.h + 0.015, 0);
      bow2.rotation.set(0.3, -0.4, -0.5);
      pGroup.add(bow1, bow2);

      pGroup.position.set(Math.cos(p.ang) * p.dist, 0.02, Math.sin(p.ang) * p.dist);
      pGroup.rotation.y = -p.ang + 0.35;
      treeRoot.add(pGroup);
    });

    // 5. Ring of 8 cozy warm glowing pillar candles with delicate flickering teardrop flames!
    this.candleUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
    };
    const candleFlameMat = new THREE.ShaderMaterial({
      uniforms: this.candleUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.x += sin(uTime * 6.5 + uv.y * 4.0) * 0.008 * uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uIntensity;
        void main() {
          vec2 p = vUv - vec2(0.5, 0.36);
          p.x *= 1.9 + vUv.y * 1.1;
          float d = length(p);
          float core = exp(-d * d * 26.0);
          float halo = smoothstep(0.52, 0.0, d) * 0.65;
          if (core + halo < 0.02) discard;
          vec3 outerCol = vec3(1.0, 0.58, 0.14);
          vec3 innerCol = vec3(1.0, 0.97, 0.82);
          vec3 col = mix(outerCol, innerCol, clamp(core * 1.2, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp((core + halo) * uIntensity, 0.0, 1.0));
        }
      `,
    });

    const waxMat = new THREE.MeshStandardMaterial({
      color: 0xfbf3e2,
      emissive: 0x6e4214,
      emissiveIntensity: 0.32,
      roughness: 0.55,
    });
    const flamePlaneGeo = new THREE.PlaneGeometry(0.085, 0.135);
    this.candleFlames = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const dist = 0.54;
      const h = 0.1 + (i % 3) * 0.038;
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;

      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, h, 10), waxMat);
      candle.position.set(cx, 0.02 + h / 2, cz);
      treeRoot.add(candle);

      // Crossed delicate teardrop candle flame
      const fGroup = new THREE.Group();
      fGroup.position.set(cx, 0.02 + h + 0.05, cz);
      const f1 = new THREE.Mesh(flamePlaneGeo, candleFlameMat);
      const f2 = new THREE.Mesh(flamePlaneGeo, candleFlameMat);
      f2.rotation.y = Math.PI / 2;
      fGroup.add(f1, f2);
      treeRoot.add(fGroup);
      this.candleFlames.push({ group: fGroup, phase: i * 1.3 });
    }

    // Warm golden candlelight glow disc under the tree & presents
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gctx = glowCanvas.getContext('2d');
    const rg = gctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    rg.addColorStop(0, 'rgba(255, 206, 112, 0.62)');
    rg.addColorStop(0.48, 'rgba(255, 148, 56, 0.24)');
    rg.addColorStop(1, 'rgba(255, 120, 40, 0)');
    gctx.fillStyle = rg;
    gctx.fillRect(0, 0, 256, 256);
    this.hearthGlowTex = new THREE.CanvasTexture(glowCanvas);
    const floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.MeshBasicMaterial({
        map: this.hearthGlowTex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.y = 0.025;
    treeRoot.add(floorGlow);

    // Warm cozy candlelight PointLight illuminating the tree, presents & floating photos
    this.candleLight = new THREE.PointLight(0xffb55a, 2.2, 6.0, 1.4);
    this.candleLight.position.set(0, 0.55, 0.25);
    treeRoot.add(this.candleLight);

    // 6. 340 rising warm candlelight sparkles & peaceful neon fairy fireflies
    const sparkCount = 340;
    const ePos = new Float32Array(sparkCount * 3);
    const eSeed = new Float32Array(sparkCount * 4);
    for (let i = 0; i < sparkCount; i++) {
      const i4 = i * 4;
      eSeed[i4] = Math.random();
      eSeed[i4 + 1] = 0.18 + Math.random() * 0.36;
      eSeed[i4 + 2] = Math.random() * Math.PI * 2;
      eSeed[i4 + 3] = Math.random();
    }
    this.eGeo = new THREE.BufferGeometry();
    this.eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    this.eGeo.setAttribute('aSeed', new THREE.BufferAttribute(eSeed, 4));
    this.eUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };
    this.eMat = new THREE.ShaderMaterial({
      uniforms: this.eUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uIntensity;
        uniform float uPixelRatio;
        varying float vKind;
        varying float vAlpha;

        void main() {
          float cyc = fract(uTime * aSeed.y * 0.42 + aSeed.x);
          float isFirefly = step(0.55, aSeed.w);
          vec3 p;

          if (isFirefly < 0.5) {
            // Soft warm golden fairy-dust drifting gently up from the candles & tree star
            float r = mix(0.18, 0.85, pow(cyc, 0.72)) + sin(uTime * 1.6 + aSeed.z) * 0.08;
            float ang = aSeed.z + cyc * 3.4 + uTime * 0.3;
            p.x = cos(ang) * r;
            p.z = sin(ang) * r;
            p.y = mix(-0.56, 1.45, cyc);
          } else {
            // Peaceful magical fairy fireflies drifting lazily around the 360 room
            float r = 0.88 + fract(aSeed.w * 7.3) * 1.38;
            float ang = aSeed.z + uTime * (0.12 + aSeed.y * 0.18);
            p.x = cos(ang) * r + sin(uTime * 0.85 + aSeed.z * 2.0) * 0.16;
            p.z = sin(ang) * r + cos(uTime * 0.75 + aSeed.z * 1.7) * 0.16;
            p.y = -0.35 + fract(aSeed.x * 3.1) * 2.1 + sin(uTime * 1.15 + aSeed.z) * 0.18;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = max(0.7, -mv.z);
          float pulse = 0.55 + 0.45 * sin(uTime * 4.8 + aSeed.x * 28.0);
          float env = isFirefly < 0.5 ? sin(cyc * 3.14159) : 0.85;
          vAlpha = env * pulse * uIntensity;
          vKind = aSeed.w;
          float baseSz = isFirefly < 0.5 ? 16.0 : 22.0;
          gl_PointSize = clamp((baseSz * uPixelRatio) / dist, 2.5, 28.0);
        }
      `,
      fragmentShader: `
        varying float vKind;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float core = exp(-d * d * 24.0);
          float halo = smoothstep(0.5, 0.0, d) * 0.55;

          vec3 candleGold = vec3(1.0, 0.82, 0.36);
          vec3 warmPearl  = vec3(1.0, 0.95, 0.78);
          vec3 neonCyan   = vec3(0.42, 0.92, 1.0);
          vec3 neonPink   = vec3(1.0, 0.52, 0.84);

          vec3 col = vKind < 0.55
            ? mix(candleGold, warmPearl, core)
            : (vKind < 0.78 ? mix(neonCyan, vec3(1.0), core * 0.6) : mix(neonPink, vec3(1.0), core * 0.6));

          gl_FragColor = vec4(col, clamp((core + halo) * vAlpha, 0.0, 1.0));
        }
      `,
    });
    this.embers = new THREE.Points(this.eGeo, this.eMat);
    this.embers.frustumCulled = false;
    this.group.add(this.embers);

    // 7. Peaceful undulating neon aurora light curtain high behind the 2027 sky
    this.auroraUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
    };
    const auroraGeo = new THREE.PlaneGeometry(5.6, 1.9, 32, 8);
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: this.auroraUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 1.2 + uTime * 0.55) * 0.28;
          p.y += cos(p.x * 0.85 - uTime * 0.42) * 0.12;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uIntensity;

        void main() {
          float wave1 = sin(vUv.x * 7.5 + uTime * 0.65) * 0.5 + 0.5;
          float wave2 = sin(vUv.x * 13.0 - uTime * 0.45 + 1.4) * 0.5 + 0.5;
          float curtains = pow(wave1 * 0.6 + wave2 * 0.4, 1.7);

          float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float edgeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.28, vUv.y);

          vec3 cyan = vec3(0.22, 0.82, 1.0);
          vec3 magenta = vec3(0.95, 0.36, 0.78);
          vec3 gold = vec3(1.0, 0.78, 0.38);

          vec3 col = mix(cyan, magenta, sin(vUv.x * 4.0 + uTime * 0.25) * 0.5 + 0.5);
          col = mix(col, gold, smoothstep(0.55, 0.95, wave2) * 0.35);

          float alpha = curtains * edgeX * edgeY * 0.28 * uIntensity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.aurora = new THREE.Mesh(auroraGeo, auroraMat);
    this.aurora.position.set(0, 1.38, -1.65);
    this.group.add(this.aurora);
  }

  update(elapsed, intensity = 1) {
    this.candleUniforms.uTime.value = elapsed;
    this.candleUniforms.uIntensity.value = intensity;
    this.eUniforms.uTime.value = elapsed;
    this.eUniforms.uIntensity.value = intensity;
    this.auroraUniforms.uTime.value = elapsed;
    this.auroraUniforms.uIntensity.value = intensity;

    // Gentle tree-star spin & twinkling fairy lights
    this.starGroup.rotation.y = elapsed * 0.75;
    this.ornaments.forEach((o) => {
      o.mat.emissiveIntensity = 0.55 + 0.55 * Math.sin(elapsed * 3.1 + o.phase);
    });

    // Subtle warm organic candlelight flicker
    this.candleFlames.forEach((cf) => {
      const f = 0.9 + Math.sin(elapsed * 8.2 + cf.phase) * 0.1;
      cf.group.scale.set(1, f, 1);
    });
    const flicker = 0.92 + Math.sin(elapsed * 6.5) * 0.05 + Math.sin(elapsed * 11.4) * 0.03;
    this.candleLight.intensity = 2.25 * flicker * intensity;
    this.treeRoot.scale.setScalar(Math.max(0.001, intensity));
  }

  setPixelRatio(pr) {
    this.eUniforms.uPixelRatio.value = pr;
  }

  dispose() {
    this.hearthGlowTex.dispose();
    this.eGeo.dispose();
    this.eMat.dispose();
    this.aurora.geometry.dispose();
    this.aurora.material.dispose();
  }
}
