import * as THREE from 'three';

// Dynamically written glowing neon "Happy New Year!" headline with live spark pen & breathing neon tube bloom
export class AnimatedNeonGreeting {
  constructor(text = 'Happy New Year!') {
    this.text = text;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1280;
    this.canvas.height = 280;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.39), this.material);
    this.lastDraw = -1;
    this.sparkParticles = [];
  }

  update(elapsed, dt = 0.016) {
    // Throttle dynamic canvas redraw cleanly to ~30fps for ultra-smooth mobile performance
    if (elapsed - this.lastDraw < 0.032) return;
    const stepDt = this.lastDraw < 0 ? 0.032 : elapsed - this.lastDraw;
    this.lastDraw = elapsed;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Cycle: 0..2.8s writes across with glowing spark pen -> 2.8..12.5s peaceful breathing neon glow -> 12.5..13.5s soft shimmer sweep
    const cycle = elapsed % 13.5;
    const writeProgress = Math.min(1, cycle / 2.6);
    const easedWrite = 1 - Math.pow(1 - writeProgress, 2.2);

    // Smoothly shift peaceful neon palette: Warm Rose-Gold -> Electric Ice Cyan -> Champagne Gold -> Soft Neon Magenta
    const hueShift = (elapsed * 18) % 360;
    const neonColors = [
      { outer: '#ff5eb8', mid: '#ff9de0', core: '#fff7fc' }, // Neon Rose
      { outer: '#38d9ff', mid: '#98eeff', core: '#f5fdff' }, // Arctic Cyan
      { outer: '#ffaa33', mid: '#ffe08a', core: '#fffdf2' }, // Warm Champagne Gold
      { outer: '#b37cff', mid: '#e2c4ff', core: '#fcf8ff' }, // Peaceful Neon Lavender
    ];
    const seg = (elapsed * 0.16) % neonColors.length;
    const idxA = Math.floor(seg);
    const idxB = (idxA + 1) % neonColors.length;
    const activePal = neonColors[idxA];
    const nextPal = neonColors[idxB];

    const breathe = 0.84 + 0.16 * Math.sin(elapsed * 2.6);
    const fontStr = 'italic 400 132px WinterSerif, Georgia, serif';
    ctx.font = fontStr;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const metrics = ctx.measureText(this.text);
    const textW = Math.min(w - 140, metrics.width + 60);
    const startX = (w - textW) / 2;
    const revealX = startX + textW * easedWrite;

    // Clipped progressive handwriting reveal
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, revealX, h);
    ctx.clip();

    // Pass 1: Wide lush atmospheric neon bloom
    ctx.globalAlpha = 0.72 * breathe;
    ctx.shadowColor = activePal.outer;
    ctx.shadowBlur = 46;
    ctx.fillStyle = activePal.outer;
    ctx.fillText(this.text, w / 2, h * 0.5);

    // Pass 2: Vibrant mid neon tube glow
    ctx.globalAlpha = 0.92 * breathe;
    ctx.shadowColor = activePal.mid;
    ctx.shadowBlur = 22;
    ctx.strokeStyle = activePal.mid;
    ctx.lineWidth = 5;
    ctx.strokeText(this.text, w / 2, h * 0.5);

    // Pass 3: White-hot inner glass filament with traveling light-wave gradient
    const waveX = ((elapsed * 0.34) % 1.6) - 0.3;
    const grad = ctx.createLinearGradient(startX, 0, startX + textW, 0);
    grad.addColorStop(0, activePal.core);
    grad.addColorStop(Math.max(0.02, Math.min(0.98, waveX - 0.12)), activePal.mid);
    grad.addColorStop(Math.max(0.04, Math.min(0.99, waveX)), '#ffffff');
    grad.addColorStop(Math.max(0.06, Math.min(1, waveX + 0.14)), nextPal.mid);
    grad.addColorStop(1, activePal.core);

    ctx.globalAlpha = 1.0;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.fillStyle = grad;
    ctx.fillText(this.text, w / 2, h * 0.5);

    // Delicate glowing neon underline flourish that sweeps out right after text finishes writing
    const lineProg = Math.max(0, Math.min(1, (cycle - 1.9) / 1.1));
    if (lineProg > 0) {
      const lw = textW * 0.76 * (1 - Math.pow(1 - lineProg, 2));
      const lx0 = w / 2 - lw / 2;
      const lx1 = w / 2 + lw / 2;
      const ly = h * 0.84;

      const lineGrad = ctx.createLinearGradient(lx0, ly, lx1, ly);
      lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
      lineGrad.addColorStop(0.25, activePal.mid);
      lineGrad.addColorStop(0.5, '#ffffff');
      lineGrad.addColorStop(0.75, nextPal.mid);
      lineGrad.addColorStop(1, 'rgba(255,255,255,0)');

      ctx.shadowColor = activePal.outer;
      ctx.shadowBlur = 18;
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(lx0, ly);
      ctx.lineTo(lx1, ly);
      ctx.stroke();
    }

    ctx.restore();

    // Emit & render blazing handwriting sparks while the neon pen is actively writing!
    if (writeProgress < 0.99) {
      const tipY = h * 0.5 + Math.sin(easedWrite * 24) * 26;
      for (let i = 0; i < 3; i++) {
        this.sparkParticles.push({
          x: revealX,
          y: tipY + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.65) * 140,
          vy: (Math.random() - 0.7) * 150,
          life: 0.45 + Math.random() * 0.35,
          age: 0,
          col: Math.random() < 0.5 ? '#ffffff' : activePal.mid,
        });
      }

      // Bright star flare at active pen tip
      ctx.save();
      ctx.shadowColor = activePal.outer;
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(revealX, tipY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Update & draw trailing pen sparks
    for (let i = this.sparkParticles.length - 1; i >= 0; i--) {
      const sp = this.sparkParticles[i];
      sp.age += stepDt;
      if (sp.age >= sp.life) {
        this.sparkParticles.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * stepDt;
      sp.y += sp.vy * stepDt;
      sp.vy += 260 * stepDt;
      const a = 1 - sp.age / sp.life;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = sp.col;
      ctx.shadowColor = activePal.outer;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.5 + a * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
  }
}
