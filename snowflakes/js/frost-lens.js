// Interactive scratch-to-melt frosted winter window + look-up snowflakes landing on the glass!
// While frozen, rubbing melts the ice cleanly WITHOUT scrolling photos behind it; once scratched enough,
// the ice dissolves forever with a golden sparkle burst so swiping photos is 100% effortless!
export class FrostLensOverlay {
  constructor(canvas, { onMelt, onCleared } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onMelt = onMelt || (() => {});
    this.onCleared = onCleared || (() => {});

    this.frostBuf = document.createElement('canvas');
    this.fctx = this.frostBuf.getContext('2d');

    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.enabled = false;

    // Two distinct states:
    // - frozen = true: full cozy frosty glass ready to rub/scratch away (blocks photo scrolling until melted!)
    // - meltedForever = true: window stays completely clear forever (unless user clicks "❄ Frost" to replay!)
    this.frozen = false;
    this.meltedForever = false;
    this.dissolveAlpha = 1;
    this.dissolving = false;

    // Fast 14x14 coverage grid (O(1), zero GPU readback) to measure when ~36% of the frosted glass has been melted
    this.gridCols = 14;
    this.gridRows = 14;
    this.grid = new Uint8Array(this.gridCols * this.gridRows);
    this.clearedCount = 0;

    this.lookingUp = 0;
    this.flakeTimer = 0;
    this.lastMeltSound = 0;
    this.landedFlakes = [];
    this.meltSparks = [];
    this.lastTouch = null;

    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  isFrozen() {
    return this.enabled && this.frozen && !this.dissolving;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    const fw = Math.round(this.width * 0.72);
    const fh = Math.round(this.height * 0.72);
    if (this.frostBuf.width !== fw || this.frostBuf.height !== fh) {
      this.frostBuf.width = fw;
      this.frostBuf.height = fh;
      if (this.frozen && !this.dissolving) this.paintFullFrostWindow();
    }
  }

  // Start experience with a gorgeous translucent frosted winter window waiting to be melted once!
  start(withFrostReveal = true) {
    this.enabled = true;
    this.landedFlakes.length = 0;
    this.meltSparks.length = 0;
    if (withFrostReveal) {
      this.freezeWindow();
    } else {
      this.frozen = false;
      this.meltedForever = true;
      this.dissolving = false;
      this.fctx.clearRect(0, 0, this.frostBuf.width, this.frostBuf.height);
    }
  }

  freezeWindow() {
    this.frozen = true;
    this.meltedForever = false;
    this.dissolving = false;
    this.dissolveAlpha = 1;
    this.grid.fill(0);
    this.clearedCount = 0;
    this.paintFullFrostWindow();
    // Sprinkle a few crisp snowflakes stuck on the frosty glass
    this.landedFlakes.length = 0;
    for (let i = 0; i < 10; i++) this.spawnLensSnowflake(true);
  }

  stop() {
    this.enabled = false;
    this.frozen = false;
    this.dissolving = false;
    this.landedFlakes.length = 0;
    this.meltSparks.length = 0;
    this.fctx.clearRect(0, 0, this.frostBuf.width, this.frostBuf.height);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  setLookingUp(amount) {
    this.lookingUp = Math.max(0, Math.min(1, amount));
  }

  paintFullFrostWindow() {
    const fw = this.frostBuf.width;
    const fh = this.frostBuf.height;
    const ctx = this.fctx;
    ctx.clearRect(0, 0, fw, fh);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    // Translucent frosted ice sheet (thick & crystalline near edges, softly hazy across the middle so warm candlelight glows through!)
    const bg = ctx.createRadialGradient(fw * 0.5, fh * 0.5, Math.min(fw, fh) * 0.08, fw * 0.5, fh * 0.5, Math.max(fw, fh) * 0.72);
    bg.addColorStop(0, 'rgba(198, 228, 250, 0.42)');
    bg.addColorStop(0.55, 'rgba(182, 220, 248, 0.62)');
    bg.addColorStop(1, 'rgba(164, 212, 246, 0.82)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, fw, fh);

    // Paint rich icy frost fern clusters across the windowpane
    for (let i = 0; i < 65; i++) {
      const x = Math.random() * fw;
      const y = Math.random() * fh;
      const r = 24 + Math.random() * 64;

      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(232, 247, 255, 0.34)');
      g.addColorStop(0.6, 'rgba(195, 232, 255, 0.14)');
      g.addColorStop(1, 'rgba(195, 232, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(244, 251, 255, ${0.22 + Math.random() * 0.24})`;
      ctx.lineWidth = 0.85 + Math.random() * 0.9;
      const branches = 6;
      const baseAngle = Math.random() * Math.PI * 2;
      for (let b = 0; b < branches; b++) {
        const a = baseAngle + (b / branches) * Math.PI * 2;
        const len = 14 + Math.random() * 34;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        const mx = x + Math.cos(a) * len * 0.56;
        const my = y + Math.sin(a) * len * 0.56;
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a + 0.62) * len * 0.34, my + Math.sin(a + 0.62) * len * 0.34);
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a - 0.62) * len * 0.34, my + Math.sin(a - 0.62) * len * 0.34);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  spawnLensSnowflake(anywhere = false) {
    if (this.landedFlakes.length > 28) this.landedFlakes.shift();
    const x = anywhere
      ? this.width * (0.08 + Math.random() * 0.84)
      : this.width * (0.12 + Math.random() * 0.76);
    const y = this.height * (0.1 + Math.random() * 0.76);

    this.landedFlakes.push({
      x,
      y,
      r: 10 + Math.random() * 18,
      rot: Math.random() * Math.PI * 2,
      age: 0,
      life: 4.8 + Math.random() * 3.5,
      melting: false,
      meltProg: 0,
    });
  }

  // Trigger dramatic melt-forever dissolution once enough frost has been scratched!
  completeMeltForever() {
    if (this.dissolving || this.meltedForever) return;
    this.dissolving = true;
    this.meltedForever = true;

    // Melt all landed snowflakes & scatter warm celebratory golden dust across the window!
    for (const fl of this.landedFlakes) fl.melting = true;
    for (let i = 0; i < 36; i++) {
      this.meltSparks.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 70,
        vy: -25 - Math.random() * 75,
        r: 3 + Math.random() * 5,
        age: 0,
        life: 0.85 + Math.random() * 0.5,
        warm: true,
      });
    }
    this.onCleared();
  }

  // Rubbing/touching melts frost right beneath the finger and tracks coverage until auto-clearing forever!
  meltAt(clientX, clientY, isStart = false) {
    if (!this.enabled) return false;

    // Always let a touch melt any individual snowflake stuck on the glass (even after window is cleared)
    let meltedFlake = false;
    for (const fl of this.landedFlakes) {
      if (!fl.melting && Math.hypot(fl.x - clientX, fl.y - clientY) < 62) {
        fl.melting = true;
        meltedFlake = true;
      }
    }

    if (!this.isFrozen()) {
      if (meltedFlake) {
        for (let i = 0; i < 4; i++) {
          this.meltSparks.push({
            x: clientX + (Math.random() - 0.5) * 20,
            y: clientY + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 38,
            vy: -16 - Math.random() * 40,
            r: 2.5 + Math.random() * 3.5,
            age: 0,
            life: 0.45 + Math.random() * 0.35,
            warm: true,
          });
        }
      }
      return false;
    }

    // Actively scratching the frozen window!
    const fx = (clientX / this.width) * this.frostBuf.width;
    const fy = (clientY / this.height) * this.frostBuf.height;
    const brushR = Math.max(54, Math.min(this.frostBuf.width, this.frostBuf.height) * 0.145);

    const fctx = this.fctx;
    fctx.save();
    fctx.globalCompositeOperation = 'destination-out';
    const g = fctx.createRadialGradient(fx, fy, brushR * 0.24, fx, fy, brushR);
    g.addColorStop(0, 'rgba(0,0,0,0.96)');
    g.addColorStop(0.58, 'rgba(0,0,0,0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(fx, fy, brushR, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();

    // Mark grid cells within the melt brush radius
    const nx = clientX / this.width;
    const ny = clientY / this.height;
    const radCols = Math.ceil((brushR / this.frostBuf.width) * this.gridCols * 0.85);
    const radRows = Math.ceil((brushR / this.frostBuf.height) * this.gridRows * 0.85);
    const cx = Math.floor(nx * this.gridCols);
    const cy = Math.floor(ny * this.gridRows);
    for (let r = Math.max(0, cy - radRows); r <= Math.min(this.gridRows - 1, cy + radRows); r++) {
      for (let c = Math.max(0, cx - radCols); c <= Math.min(this.gridCols - 1, cx + radCols); c++) {
        const idx = r * this.gridCols + c;
        if (!this.grid[idx]) {
          this.grid[idx] = 1;
          this.clearedCount++;
        }
      }
    }

    // Warm candlelight melt sparks under fingertip
    for (let i = 0; i < (isStart ? 6 : 3); i++) {
      this.meltSparks.push({
        x: clientX + (Math.random() - 0.5) * 28,
        y: clientY + (Math.random() - 0.5) * 28,
        vx: (Math.random() - 0.5) * 48,
        vy: -20 - Math.random() * 52,
        r: 2.8 + Math.random() * 4.5,
        age: 0,
        life: 0.55 + Math.random() * 0.45,
        warm: true,
      });
    }

    const now = performance.now();
    if (now - this.lastMeltSound > 210) {
      this.lastMeltSound = now;
      this.onMelt();
    }
    this.lastTouch = { x: clientX, y: clientY, age: 0 };

    // Once ~34% of the frosty glass has been rubbed away, dissolve all remaining ice forever!
    const progress = this.clearedCount / (this.gridCols * this.gridRows);
    if (progress >= 0.34) {
      this.completeMeltForever();
    }

    return true;
  }

  getMeltProgress() {
    if (this.meltedForever) return 1;
    return Math.min(1, this.clearedCount / (this.gridCols * this.gridRows * 0.34));
  }

  drawCrystalFlake(ctx, fl, alpha) {
    ctx.save();
    ctx.translate(fl.x, fl.y);
    ctx.rotate(fl.rot);
    const scale = fl.melting ? 1 + fl.meltProg * 0.35 : Math.min(1, fl.age * 5);
    ctx.scale(scale, scale);

    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, fl.r * 1.15);
    g.addColorStop(0, `rgba(255, 255, 255, ${0.4 * alpha})`);
    g.addColorStop(0.6, `rgba(182, 232, 255, ${0.16 * alpha})`);
    g.addColorStop(1, 'rgba(182, 232, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, fl.r * 1.15, 0, Math.PI * 2);
    ctx.fill();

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
      ctx.moveTo(0, -fl.r * 0.44);
      ctx.lineTo(-fl.r * 0.24, -fl.r * 0.62);
      ctx.moveTo(0, -fl.r * 0.44);
      ctx.lineTo(fl.r * 0.24, -fl.r * 0.62);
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

    // Smoothly dissolve remaining frost once cleared forever
    if (this.dissolving) {
      this.dissolveAlpha = Math.max(0, this.dissolveAlpha - safeDt * 1.4);
      if (this.dissolveAlpha <= 0) {
        this.dissolving = false;
        this.frozen = false;
        this.fctx.clearRect(0, 0, this.frostBuf.width, this.frostBuf.height);
      }
    }

    // When physically looking UP at the snowy sky, delicate 6-fold snowflakes land on the glass
    // (never re-freezing the window once meltedForever is true!)
    if (this.lookingUp > 0.28) {
      this.flakeTimer += safeDt * (1.5 + this.lookingUp * 5.0);
      if (this.flakeTimer > 0.95) {
        this.flakeTimer = 0;
        this.spawnLensSnowflake(true);
      }
    }

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Draw frosted windowpane (while frozen or dissolving)
    if (this.frozen || this.dissolving) {
      ctx.save();
      ctx.globalAlpha = this.dissolving ? this.dissolveAlpha : 1;
      ctx.drawImage(this.frostBuf, 0, 0, this.width, this.height);
      ctx.restore();
    }

    // Draw landed glass snowflakes
    for (let i = this.landedFlakes.length - 1; i >= 0; i--) {
      const fl = this.landedFlakes[i];
      fl.age += safeDt;
      if (fl.melting) {
        fl.meltProg += safeDt * 2.5;
        if (fl.meltProg >= 1) {
          this.landedFlakes.splice(i, 1);
          continue;
        }
      } else if (this.meltedForever && fl.age >= fl.life) {
        this.landedFlakes.splice(i, 1);
        continue;
      }

      const fadeIn = Math.min(1, fl.age * 3.5);
      const fadeOut = fl.melting
        ? 1 - fl.meltProg
        : this.meltedForever
          ? Math.min(1, (fl.life - fl.age) / 1.4)
          : 1;
      this.drawCrystalFlake(ctx, fl, fadeIn * fadeOut);
    }

    // Warm candlelight finger glow while rubbing frost
    if (this.lastTouch) {
      this.lastTouch.age += safeDt;
      if (this.lastTouch.age > 0.32) {
        this.lastTouch = null;
      } else {
        const a = (1 - this.lastTouch.age / 0.32) * 0.38;
        const g = ctx.createRadialGradient(this.lastTouch.x, this.lastTouch.y, 4, this.lastTouch.x, this.lastTouch.y, 68);
        g.addColorStop(0, `rgba(255, 214, 128, ${a})`);
        g.addColorStop(0.55, `rgba(255, 160, 66, ${a * 0.45})`);
        g.addColorStop(1, 'rgba(255, 160, 66, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(this.lastTouch.x, this.lastTouch.y, 68, 0, Math.PI * 2);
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
      ctx.fillStyle = `rgba(255, 218, 134, ${a * 0.92})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
  }
}
