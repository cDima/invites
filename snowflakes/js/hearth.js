import * as THREE from 'three';

// Cozy magical fireplace hearth (animated GLSL flames + warm flickering light + rising embers/fireflies + peaceful neon aurora)
export class CozyHearthAndMagic {
  constructor() {
    this.group = new THREE.Group();

    // 1. Cozy glowing hearth stone ring & glowing ember log bed
    const hearthGroup = new THREE.Group();
    hearthGroup.position.set(0, -0.58, 0);
    this.hearthGroup = hearthGroup;
    this.group.add(hearthGroup);

    // Warm dark-bronze frost-rimmed fire bowl
    const bowlMat = new THREE.MeshStandardMaterial({
      color: 0x241914,
      emissive: 0x5c1d06,
      emissiveIntensity: 0.55,
      metalness: 0.6,
      roughness: 0.45,
    });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.1, 24), bowlMat);
    bowl.position.y = -0.04;
    hearthGroup.add(bowl);

    // Golden rim ring around the firepit
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.016, 10, 48),
      new THREE.MeshStandardMaterial({
        color: 0xf4c772,
        emissive: 0x994a10,
        emissiveIntensity: 0.45,
        metalness: 0.85,
        roughness: 0.22,
      })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.01;
    hearthGroup.add(rim);

    // Glowing crossed firewood logs with warm ember glow
    const logMat = new THREE.MeshStandardMaterial({
      color: 0x3b2216,
      emissive: 0xc9480b,
      emissiveIntensity: 0.85,
      roughness: 0.85,
    });
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.42, 8), logMat);
      const a = (i * Math.PI) / 4 + 0.2;
      log.position.set(Math.cos(a) * 0.05, 0.03 + (i % 2) * 0.025, Math.sin(a) * 0.05);
      log.rotation.z = Math.PI / 2 - 0.28;
      log.rotation.y = a;
      hearthGroup.add(log);
    }

    // 2. Layered procedural animated GLSL fireplace flames (3 crossed planes -> rich 3D volume from any angle!)
    this.flameUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
    };
    const flameMat = new THREE.ShaderMaterial({
      uniforms: this.flameUniforms,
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
          float sway = sin(uTime * 3.8 + p.y * 6.0) * 0.045 * uv.y;
          p.x += sway;
          p.z += cos(uTime * 3.1 + p.y * 5.0) * 0.03 * uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uIntensity;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.04;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 uv = vUv;
          float dx = abs(uv.x - 0.5) * 2.0;
          float n = fbm(vec2(uv.x * 3.2, uv.y * 3.8 - uTime * 2.1));
          float n2 = fbm(vec2(uv.x * 6.0 + 1.3, uv.y * 5.2 - uTime * 3.4));
          float shape = (1.0 - uv.y) * 1.12 - dx * (0.78 + uv.y * 0.72) + (n - 0.35) * 0.62 + (n2 - 0.5) * 0.24;
          float mask = smoothstep(0.08, 0.42, shape) * smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.72, uv.y);
          if (mask < 0.01) discard;

          vec3 deepOrange = vec3(0.95, 0.25, 0.04);
          vec3 warmGold   = vec3(1.0, 0.64, 0.16);
          vec3 brightCore = vec3(1.0, 0.96, 0.78);

          vec3 col = mix(deepOrange, warmGold, smoothstep(0.15, 0.55, shape));
          col = mix(col, brightCore, smoothstep(0.55, 0.92, shape) * (1.0 - uv.y * 0.65));

          gl_FragColor = vec4(col, mask * 0.88 * uIntensity);
        }
      `,
    });

    const flameGeo = new THREE.PlaneGeometry(0.56, 0.68, 8, 12);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(flameGeo, flameMat);
      f.position.y = 0.31;
      f.rotation.y = (i * Math.PI) / 3;
      hearthGroup.add(f);
    }

    // Warm soft floor glow disc under the hearth
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gctx = glowCanvas.getContext('2d');
    const rg = gctx.createRadialGradient(128, 128, 8, 128, 128, 126);
    rg.addColorStop(0, 'rgba(255, 178, 72, 0.72)');
    rg.addColorStop(0.42, 'rgba(255, 108, 28, 0.32)');
    rg.addColorStop(1, 'rgba(255, 90, 20, 0)');
    gctx.fillStyle = rg;
    gctx.fillRect(0, 0, 256, 256);
    this.hearthGlowTex = new THREE.CanvasTexture(glowCanvas);
    const floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshBasicMaterial({
        map: this.hearthGlowTex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.y = 0.015;
    hearthGroup.add(floorGlow);

    // Dynamic flickering warm firelight illuminating the orbiting photos & snowflakes!
    this.fireLight = new THREE.PointLight(0xff8e36, 2.4, 5.5, 1.5);
    this.fireLight.position.set(0, 0.38, 0.15);
    hearthGroup.add(this.fireLight);

    // 3. 360 rising cozy golden fireplace embers & peaceful fairy-light fireflies
    const emberCount = 360;
    const ePos = new Float32Array(emberCount * 3);
    const eSeed = new Float32Array(emberCount * 4);
    for (let i = 0; i < emberCount; i++) {
      const i4 = i * 4;
      eSeed[i4] = Math.random(); // cycle phase
      eSeed[i4 + 1] = 0.22 + Math.random() * 0.42; // rise speed
      eSeed[i4 + 2] = Math.random() * Math.PI * 2; // spiral angle
      eSeed[i4 + 3] = Math.random(); // 0..0.55 = warm fireplace ember, 0.55..1.0 = neon-gold/cyan fairy firefly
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
          float cyc = fract(uTime * aSeed.y * 0.45 + aSeed.x);
          float isFirefly = step(0.58, aSeed.w);
          vec3 p;

          if (isFirefly < 0.5) {
            // Warm cozy fireplace embers drifting gently upward in a soft corkscrew
            float r = mix(0.08, 0.72, pow(cyc, 0.7)) + sin(uTime * 1.8 + aSeed.z) * 0.08;
            float ang = aSeed.z + cyc * 3.8 + uTime * 0.35;
            p.x = cos(ang) * r;
            p.z = sin(ang) * r;
            p.y = mix(-0.54, 1.48, cyc);
          } else {
            // Peaceful magical fairy fireflies drifting lazily around the whole room
            float r = 0.85 + fract(aSeed.w * 7.3) * 1.35;
            float ang = aSeed.z + uTime * (0.14 + aSeed.y * 0.2);
            p.x = cos(ang) * r + sin(uTime * 0.9 + aSeed.z * 2.0) * 0.16;
            p.z = sin(ang) * r + cos(uTime * 0.8 + aSeed.z * 1.7) * 0.16;
            p.y = -0.35 + fract(aSeed.x * 3.1) * 2.1 + sin(uTime * 1.2 + aSeed.z) * 0.18;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = max(0.7, -mv.z);
          float pulse = 0.55 + 0.45 * sin(uTime * 5.2 + aSeed.x * 28.0);
          float env = isFirefly < 0.5 ? sin(cyc * 3.14159) : 0.85;
          vAlpha = env * pulse * uIntensity;
          vKind = aSeed.w;
          float baseSz = isFirefly < 0.5 ? 16.0 : 23.0;
          gl_PointSize = clamp((baseSz * uPixelRatio) / dist, 2.5, 30.0);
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

          vec3 emberCol = vec3(1.0, 0.54, 0.16);
          vec3 goldCol  = vec3(1.0, 0.84, 0.44);
          vec3 neonCyan = vec3(0.42, 0.92, 1.0);
          vec3 neonPink = vec3(1.0, 0.52, 0.84);

          vec3 col = vKind < 0.58
            ? mix(emberCol, goldCol, core)
            : (vKind < 0.8 ? mix(neonCyan, vec3(1.0), core * 0.6) : mix(neonPink, vec3(1.0), core * 0.6));

          gl_FragColor = vec4(col, clamp((core + halo) * vAlpha, 0.0, 1.0));
        }
      `,
    });
    this.embers = new THREE.Points(this.eGeo, this.eMat);
    this.embers.frustumCulled = false;
    this.group.add(this.embers);

    // 4. Peaceful undulating neon aurora light curtain high behind the 2027 sky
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
    this.aurora.position.set(0, 1.35, -1.65);
    this.group.add(this.aurora);
  }

  update(elapsed, intensity = 1) {
    this.flameUniforms.uTime.value = elapsed;
    this.flameUniforms.uIntensity.value = intensity;
    this.eUniforms.uTime.value = elapsed;
    this.eUniforms.uIntensity.value = intensity;
    this.auroraUniforms.uTime.value = elapsed;
    this.auroraUniforms.uIntensity.value = intensity;

    // Gentle organic fireplace flicker on warm firelight
    const flicker = 0.86 + Math.sin(elapsed * 7.5) * 0.08 + Math.sin(elapsed * 13.2) * 0.06;
    this.fireLight.intensity = 2.45 * flicker * intensity;
    this.hearthGroup.scale.setScalar(Math.max(0.001, intensity));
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
