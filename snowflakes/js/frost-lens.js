// Full-screen interactive crystalline frost windowpane + snowflakes physically landing on the phone lens + warm touch-to-melt!
export class FrostLensOverlay {
  constructor(canvas, { onMelt } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onMelt = onMelt || (() => {});

    // Offscreen frost accumulation buffer (we draw ice crystals here & erase them with destination-out when finger melts!)
    this.frostBuf = document.createElement('canvas');
    this.fctx = this.frostBuf.getContext('2d');

    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.enabled = false;
    this.lookingUp = 0; // 0..1 based on phone camera pitch looking up at the snowy sky
    this.freezeAccum = 0;
    this.flakeTimer = 0;
    this.frostTimer = 0;
    this.lastMeltSound = 0;

    this.landedFlakes = []; // snowflakes physically stuck on the glass
    this.meltSparks = [];   // warm golden ember sparks & mist trails where your finger melts ice
    this.lastTouch = null;

    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    // Keep frost buffer crisp & fast
    const fw = Math.round(this.width * 0.75);
    const fh = Math.round(this.height * 0.75);
    if (this.frostBuf.width !== fw || this.frostBuf.height !== fh) {
      this.frostBuf.width = fw;
      this.frostBuf.height = fh;
    }
  }

  start() {
    this.enabled = true;
    this.clearFrost();
    // Seed a cozy, delicate frosty winter-window frame around the edges right away
    this.seedEdgeFrost(28, 0.24);
  }

  stop() {
    this.enabled = false;
    this.clearFrost();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  clearFrost() {
    this.fctx.clearRect(0, 0, this.frostBuf.width, this.frostBuf.height);
    this.landedFlakes.length = 0;
    this.meltSparks.length = 0;
    this.freezeAccum = 0;
  }

  setLookingUp(amount) {
    this.lookingUp = Math.max(0, Math.min(1, amount));
  }

  // Trigger a playful frost wave + flurry of snowflakes landing directly on the screen glass!
  triggerFrostWave(heavy = false) {
    this.seedEdgeFrost(heavy ? 48 : 22, heavy ? 0.55 : 0.3);
    const count = heavy ? 16 : 9;
    for (let i = 0; i < count; i++) {
      this.spawnLensSnowflake(heavy);
    }
  }

  // Draw intricate translucent ice-fern crystal clusters creeping inward from edges
  seedEdgeFrost(clusters = 12, inwardReach = 0.35) {
    const fw = this.frostBuf.width;
    const fh = this.frostBuf.height;
    const ctx = this.fctx;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < clusters; i++) {
      // Pick one of the 4 screen edges & creep inward
      const edge = Math.floor(Math.random() * 4);
      let x, y;
      const depth = Math.pow(Math.random(), 1.6) * inwardReach;
      if (edge === 0) {
        x = Math.random() * fw;
        y = depth * fh;
      } else if (edge === 1) {
        x = Math.random() * fw;
        y = fh * (1 - depth);
      } else if (edge === 2) {
        x = depth * fw;
        y = Math.random() * fh;
      } else {
        x = fw * (1 - depth);
        y = Math.random() * fh;
      }

      // Soft milky translucent ice-rime fog patch
      const r = 28 + Math.random() * 68;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(214, 240, 255, 0.24)');
      g.addColorStop(0.55, 'rgba(180, 224, 255, 0.12)');
      g.addColorStop(1, 'rgba(180, 224, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Delicate crystalline frost fern veins radiating outward
      ctx.strokeStyle = `rgba(235, 248, 255, ${0.18 + Math.random() * 0.22})`;
      ctx.lineWidth = 0.8 + Math.random() * 0.9;
      const branches = 5 + Math.floor(Math.random() * 4);
      const baseAngle = Math.random() * Math.PI * 2;
      for (let b = 0; b < branches; b++) {
        const a = baseAngle + (b / branches) * Math.PI * 2;
        const len = 14 + Math.random() * 34;
        const ex = x + Math.cos(a) * len;
        const ey = y + Math.sin(a) * len;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(ex, ey);
        // Tiny frost side needles
        const mx = x + Math.cos(a) * len * 0.55;
        const my = y + Math.sin(a) * len * 0.55;
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a + 0.65) * len * 0.35, my + Math.sin(a + 0.65) * len * 0.35);
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a - 0.65) * len * 0.35, my + Math.sin(a - 0.65) * len * 0.35);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Spawn a detailed 6-fold crystal snowflake that physically lands & sticks onto the screen glass!
  spawnLensSnowflake(anywhere = false) {
    if (this.landedFlakes.length > 42) this.landedFlakes.shift();
    const x = anywhere
      ? this.width * (0.08 + Math.random() * 0.84)
      : (Math.random() < 0.65
          ? (Math.random() < 0.5 ? Math.random() * this.width * 0.32 : this.width * (0.68 + Math.random() * 0.32))
          : this.width * (0.2 + Math.random() * 0.6));
    const y = anywhere
      ? this.height * (0.1 + Math.random() * 0.76)
      : this.height * (0.08 + Math.random() * 0.8);

    this.landedFlakes.push({
      x,
      y,
      r: 10 + Math.random() * 20,
      rot: Math.random() * Math.PI * 2,
      age: 0,
      life: 6.5 + Math.random() * 5.5,
      melting: false,
      meltProg: 0,
      seed: Math.random() * 10,
    });
  }

  // Called on pointerdown / pointermove to melt frost & stuck snowflakes right beneath the user's warm fingertip!
  meltAt(clientX, clientY, isStart = false) {
    if (!this.enabled) return false;
    const fx = (clientX / this.width) * this.frostBuf.width;
    const fy = (clientY / this.height) * this.frostBuf.height;
    const brushR = Math.max(44, Math.min(this.frostBuf.width, this.frostBuf.height) * 0.12);

    // Check if there is actually frost or a landed snowflake near this touch so we emit warm melt sparks!
    let hitIce = false;
    try {
      const sample = this.fctx.getImageData(
        Math.max(0, Math.min(this.frostBuf.width - 1, Math.round(fx))),
        Math.max(0, Math.min(this.frostBuf.height - 1, Math.round(fy))),
        1,
        1
      ).data;
      if (sample[3] > 10) hitIce = true;
    } catch {}

    // Erase frost smoothly with warm feathered melt brush
    const fctx = this.fctx;
    fctx.save();
    fctx.globalCompositeOperation = 'destination-out';
    const g = fctx.createRadialGradient(fx, fy, brushR * 0.18, fx, fy, brushR);
    g.addColorStop(0, 'rgba(0,0,0,0.92)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(fx, fy, brushR, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();

    // Melt any snowflakes stuck on the glass near your finger!
    const meltDist = 66;
    for (const fl of this.landedFlakes) {
      if (!fl.melting && Math.hypot(fl.x - clientX, fl.y - clientY) < meltDist) {
        fl.melting = true;
        hitIce = true;
      }
    }

    // Emit cozy warm amber-gold melting glow & tiny rising ember droplets!
    if (hitIce || isStart) {
      const count = hitIce ? 5 : 2;
      for (let i = 0; i < count; i++) {
        this.meltSparks.push({
          x: clientX + (Math.random() - 0.5) * 26,
          y: clientY + (Math.random() - 0.5) * 26,
          vx: (Math.random() - 0.5) * 42,
          vy: -18 - Math.random() * 48,
          r: 2.5 + Math.random() * 4.5,
          age: 0,
          life: 0.55 + Math.random() * 0.45,
          warm: hitIce,
        });
      }
      const now = performance.now();
      if (hitIce && now - this.lastMeltSound > 240) {
        this.lastMeltSound = now;
        this.onMelt();
      }
    }

    this.lastTouch = { x: clientX, y: clientY, age: 0 };
    return hitIce;
  }

  drawCrystalFlake(ctx, fl, alpha) {
    ctx.save();
    ctx.translate(fl.x, fl.y);
    ctx.rotate(fl.rot);
    const scale = fl.melting ? 1 + fl.meltProg * 0.35 : Math.min(1, fl.age * 5);
    ctx.scale(scale, scale);

    // Soft glowing translucent ice halo around the landed flake
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, fl.r * 1.15);
    g.addColorStop(0, `rgba(255, 255, 255, ${0.42 * alpha})`);
    g.addColorStop(0.6, `rgba(182, 232, 255, ${0.18 * alpha})`);
    g.addColorStop(1, 'rgba(182, 232, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, fl.r * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // 6-fold sharp icy snowflake branches stuck on the lens
    ctx.strokeStyle = fl.melting
      ? `rgba(255, 224, 152, ${0.85 * alpha})`
      : `rgba(242, 250, 255, ${0.88 * alpha})`;
    ctx.lineWidth = Math.max(1.1, fl.r * 0.085);
    ctx.lineCap = 'round';

    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -fl.r);
      // Inner chevron
      ctx.moveTo(0, -fl.r * 0.44);
      ctx.lineTo(-fl.r * 0.24, -fl.r * 0.62);
      ctx.moveTo(0, -fl.r * 0.44);
      ctx.lineTo(fl.r * 0.24, -fl.r * 0.62);
      // Outer chevron
      ctx.moveTo(0, -fl.r * 0.72);
      ctx.lineTo(-fl.r * 0.16, -fl.r * 0.88);
      ctx.moveTo(0, -fl.r * 0.72);
      ctx.lineTo(fl.r * 0.16, -fl.r * 0.88);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  update(dt) {
    if (!this.enabled) return;
    const safeDt = Math.min(dt, 0.05);

    // 1. Frost creeps faster when looking UP at the winter sky!
    const freezeRate = 1 + this.lookingUp * 4.5;
    this.frostTimer += safeDt * freezeRate;
    if (this.frostTimer > 1.35) {
      this.frostTimer = 0;
      const reach = Math.min(0.46, 0.18 + this.freezeAccum * 0.02 + this.lookingUp * 0.22);
      this.seedEdgeFrost(this.lookingUp > 0.25 ? 6 : 2, reach);
      this.freezeAccum = Math.min(18, this.freezeAccum + 1);
    }

    // 2. Snowflakes physically land on the glass — dramatically more when you physically look UP!
    this.flakeTimer += safeDt * (1 + this.lookingUp * 5.8);
    if (this.flakeTimer > 1.75) {
      this.flakeTimer = 0;
      this.spawnLensSnowflake(this.lookingUp > 0.28);
    }

    // 3. Render frost buffer + landed snowflakes + warm melting ember glow
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Draw accumulated frosted window edges
    ctx.drawImage(this.frostBuf, 0, 0, this.width, this.height);

    // Draw landed glass snowflakes
    for (let i = this.landedFlakes.length - 1; i >= 0; i--) {
      const fl = this.landedFlakes[i];
      fl.age += safeDt;
      if (fl.melting) {
        fl.meltProg += safeDt * 2.4;
        if (fl.meltProg >= 1) {
          this.landedFlakes.splice(i, 1);
          continue;
        }
      } else if (fl.age >= fl.life) {
        this.landedFlakes.splice(i, 1);
        continue;
      }

      const fadeIn = Math.min(1, fl.age * 3.5);
      const fadeOut = fl.melting ? 1 - fl.meltProg : Math.min(1, (fl.life - fl.age) / 1.8);
      this.drawCrystalFlake(ctx, fl, fadeIn * fadeOut);
    }

    // Soft warm glow right where the user's warm fingertip just melted ice
    if (this.lastTouch) {
      this.lastTouch.age += safeDt;
      if (this.lastTouch.age > 0.35) {
        this.lastTouch = null;
      } else {
        const a = (1 - this.lastTouch.age / 0.35) * 0.34;
        const g = ctx.createRadialGradient(this.lastTouch.x, this.lastTouch.y, 4, this.lastTouch.x, this.lastTouch.y, 64);
        g.addColorStop(0, `rgba(255, 204, 118, ${a})`);
        g.addColorStop(0.55, `rgba(255, 134, 52, ${a * 0.45})`);
        g.addColorStop(1, 'rgba(255, 134, 52, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(this.lastTouch.x, this.lastTouch.y, 64, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Warm rising melt sparks
    for (let i = this.meltSparks.length - 1; i >= 0; i--) {
      const sp = this.meltSparks[i];
      sp.age += safeDt;
      if (sp.age >= sp.life) {
        this.meltSparks.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * safeDt;
      sp.y += sp.vy * safeDt;
      const a = 1 - sp.age / sp.life;
      ctx.fillStyle = sp.warm
        ? `rgba(255, 212, 128, ${a * 0.9})`
        : `rgba(186, 234, 255, ${a * 0.65})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
  }
}
