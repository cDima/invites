import * as THREE from 'three';

// Builds a sculpted 3D 6-fold crystalline snowflake mesh group with deterministic seed variation
export function createCrystalSnowflake({ seed = 1, radius = 0.24, iceMaterial, goldMaterial } = {}) {
  const group = new THREE.Group();
  const rnd = (n) => {
    const x = Math.sin(seed * 91.7 + n * 47.3) * 43758.5453;
    return x - Math.floor(x);
  };

  const depth = radius * 0.085;
  const stemWidth = radius * (0.06 + rnd(1) * 0.025);

  // Central hexagonal crystal plate
  const hexShape = new THREE.Shape();
  const hexR = radius * (0.21 + rnd(2) * 0.06);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * hexR;
    const py = Math.sin(a) * hexR;
    if (i === 0) hexShape.moveTo(px, py);
    else hexShape.lineTo(px, py);
  }
  hexShape.closePath();

  const hexGeo = new THREE.ExtrudeGeometry(hexShape, {
    depth: depth * 0.8,
    bevelEnabled: true,
    bevelThickness: depth * 0.3,
    bevelSize: depth * 0.25,
    bevelSegments: 1,
  });
  hexGeo.center();
  const hexMesh = new THREE.Mesh(hexGeo, iceMaterial);
  group.add(hexMesh);

  // Inner gold jewel core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.11, 0), goldMaterial);
  core.scale.set(1, 1, 0.55);
  group.add(core);

  // Build 6 symmetric dendritic arms
  const branchPos1 = radius * (0.36 + rnd(3) * 0.08);
  const branchLen1 = radius * (0.34 + rnd(4) * 0.12);
  const branchPos2 = radius * (0.64 + rnd(5) * 0.08);
  const branchLen2 = radius * (0.24 + rnd(6) * 0.09);
  const branchAngle = (52 + rnd(7) * 14) * (Math.PI / 180);

  const armStemGeo = new THREE.BoxGeometry(stemWidth, radius * 0.92, depth);
  const b1Geo = new THREE.BoxGeometry(stemWidth * 0.78, branchLen1, depth * 0.85);
  const b2Geo = new THREE.BoxGeometry(stemWidth * 0.68, branchLen2, depth * 0.75);
  const tipGeo = new THREE.OctahedronGeometry(radius * 0.095, 0);
  const nodeGeo = new THREE.OctahedronGeometry(radius * 0.055, 0);

  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 3;

    const stem = new THREE.Mesh(armStemGeo, iceMaterial);
    stem.position.y = radius * 0.46;
    arm.add(stem);

    // Pair 1 chevrons
    for (const side of [-1, 1]) {
      const b1 = new THREE.Mesh(b1Geo, iceMaterial);
      b1.position.set(
        side * Math.sin(branchAngle) * (branchLen1 * 0.46),
        branchPos1 + Math.cos(branchAngle) * (branchLen1 * 0.46),
        0
      );
      b1.rotation.z = -side * branchAngle;
      arm.add(b1);

      const b2 = new THREE.Mesh(b2Geo, iceMaterial);
      b2.position.set(
        side * Math.sin(branchAngle) * (branchLen2 * 0.46),
        branchPos2 + Math.cos(branchAngle) * (branchLen2 * 0.46),
        0
      );
      b2.rotation.z = -side * branchAngle;
      arm.add(b2);
    }

    // Gold crystal accent at main fork
    const forkNode = new THREE.Mesh(nodeGeo, goldMaterial);
    forkNode.position.set(0, branchPos1, depth * 0.25);
    arm.add(forkNode);

    // Diamond crystal crown at arm tip
    const tip = new THREE.Mesh(tipGeo, i % 2 === 0 ? iceMaterial : goldMaterial);
    tip.position.set(0, radius * 0.94, 0);
    tip.scale.set(0.65, 1.3, 0.48);
    arm.add(tip);

    group.add(arm);
  }

  // Invisible generous hit-sphere for easy finger tapping in AR
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.12, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  group.add(hitMesh);

  return { group, hitMesh };
}

// GPU-accelerated glittering 3D snowfall + swirl flurry particle system
export function createSnowfield(count = 1100) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4); // [phase, speed, radius, goldMix]

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const i4 = i * 4;
    const r = 0.28 + Math.pow(Math.random(), 0.72) * 2.15;
    const angle = Math.random() * Math.PI * 2;
    positions[i3] = Math.cos(angle) * r;
    positions[i3 + 1] = (Math.random() - 0.3) * 2.6;
    positions[i3 + 2] = Math.sin(angle) * r;

    seeds[i4] = Math.random() * Math.PI * 2;
    seeds[i4 + 1] = 0.35 + Math.random() * 0.95;
    seeds[i4 + 2] = 0.45 + Math.random() * 1.15;
    seeds[i4 + 3] = Math.random() < 0.24 ? 1.0 : 0.0; // 24% warm gold sparkles, 76% crystal ice
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const uniforms = {
    uTime: { value: 0 },
    uLift: { value: 0 },
    uFlurry: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uLift;
      uniform float uFlurry;
      uniform float uPixelRatio;
      varying float vGold;
      varying float vTwinkle;
      varying float vRot;

      void main() {
        vec3 p = position;
        float t = uTime * aSeed.y;
        float swirl = uTime * (0.14 + uFlurry * 1.8) + aSeed.x;
        float r = length(p.xz);

        // Gentle falling & helical lift when blooming from card
        float y = mod(p.y - t * (0.18 + uFlurry * 0.45) + 1.3, 2.6) - 0.85;
        float radialExpand = mix(0.26, 1.0 + uFlurry * 0.28, uLift);

        vec3 displaced;
        displaced.x = cos(swirl) * r * radialExpand + sin(t * 1.3 + aSeed.x) * 0.08;
        displaced.z = sin(swirl) * r * radialExpand + cos(t * 1.1 + aSeed.x) * 0.08;
        displaced.y = mix(0.02, y + uFlurry * 0.18 * sin(aSeed.x + uTime * 3.0), uLift);

        vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
        gl_Position = projectionMatrix * mv;

        float dist = max(0.7, -mv.z);
        gl_PointSize = clamp((20.0 * aSeed.z * uPixelRatio) / dist, 2.5, 28.0) * (0.35 + 0.65 * uLift);

        vGold = aSeed.w;
        vTwinkle = 0.55 + 0.45 * sin(uTime * 3.2 + aSeed.x * 7.0);
        vRot = aSeed.x + uTime * (0.4 + uFlurry * 2.0);
      }
    `,
    fragmentShader: `
      varying float vGold;
      varying float vTwinkle;
      varying float vRot;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRot), s = sin(vRot);
        uv = mat2(c, -s, s, c) * uv;

        float d = length(uv);
        if (d > 0.5) discard;

        // 6-pointed crystalline star silhouette inside every snowflake particle
        float angle = atan(uv.y, uv.x);
        float star = pow(abs(cos(angle * 3.0)), 6.0);
        float core = smoothstep(0.46, 0.05, d);
        float rays = smoothstep(0.49, 0.12, d) * star * 0.85;
        float alpha = clamp((core * 0.72 + rays) * vTwinkle, 0.0, 1.0);

        vec3 iceCol = vec3(0.82, 0.93, 1.0);
        vec3 goldCol = vec3(1.0, 0.86, 0.54);
        vec3 col = mix(iceCol, goldCol, vGold);

        gl_FragColor = vec4(col, alpha * 0.88);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, uniforms, dispose: () => { geo.dispose(); mat.dispose(); } };
}

// One-shot burst of frost sparkles when tapping a hero snowflake
export function createSparkBurst(count = 44) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xfbe09c,
    size: 0.038,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.visible = false;
  let age = 99;

  const trigger = (origin) => {
    age = 0;
    points.visible = true;
    points.position.copy(origin);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = pos[i3 + 1] = pos[i3 + 2] = 0;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.25 + Math.random() * 0.55;
      vel[i3] = Math.sin(phi) * Math.cos(theta) * speed;
      vel[i3 + 1] = Math.cos(phi) * speed;
      vel[i3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
    }
    geo.attributes.position.needsUpdate = true;
  };

  const update = (dt) => {
    if (age > 1.3) return;
    age += dt;
    if (age > 1.3) {
      points.visible = false;
      return;
    }
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt - 0.14 * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      vel[i3] *= 0.96;
      vel[i3 + 1] *= 0.96;
      vel[i3 + 2] *= 0.96;
    }
    geo.attributes.position.needsUpdate = true;
    mat.opacity = Math.max(0, 1 - age / 1.3);
  };

  return { points, trigger, update, dispose: () => { geo.dispose(); mat.dispose(); } };
}
