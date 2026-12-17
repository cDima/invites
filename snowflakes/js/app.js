import { CONFIG } from './config.js';
import { WinterAudio } from './audio.js';
import { SnowflakeEngine } from './engine.js';
import { FrostLensOverlay } from './frost-lens.js';
import { startQrAnchorTracker } from './qr-tracker.js';

const $ = (id) => document.getElementById(id);

const audio = new WinterAudio();
const frostLens = new FrostLensOverlay($('frost-canvas'), {
  onMelt: () => audio.playMeltSpark(),
  onCleared: () => {
    $('frost-prompt').hidden = true;
    audio.playBloom();
    engine?.triggerFireworks();
    setStatus('Frost melted! Swipe freely through our 2026 photo pile · Look UP for snow', 5200);
  },
});

let engine = null;
let stream = null;
let qrTracker = null;
let qrAbort = null;
let rafId = 0;
let lastFrame = 0;
let mode = 'welcome'; // 'welcome' | 'qr-ar' | 'room-ar' | 'virtual'
let ready = false;
let activePhotoIndex = -1;
let wishTimer = 0;
let lastShake = 0;
let lookUpHintShown = false;

function setStatus(text, autoClearMs = 0) {
  const el = $('status-pill');
  if (!el) return;
  el.textContent = text;
  el.hidden = !text;
  clearTimeout(el._timer);
  if (text && autoClearMs) {
    el._timer = setTimeout(() => {
      el.hidden = true;
    }, autoClearMs);
  }
}

function showWishToast(item) {
  const toast = $('wish-toast');
  if (!toast) return;
  $('wish-month').textContent = item.location;
  $('wish-title').textContent = item.title;
  $('wish-note').textContent = item.note;
  $('wish-author').textContent = item.author ? `— ${item.author}` : '';
  toast.hidden = false;
  toast.classList.add('visible');
  clearTimeout(wishTimer);
  wishTimer = setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => {
      if (!toast.classList.contains('visible')) toast.hidden = true;
    }, 260);
  }, 5600);
}

function openPhotoSheet(photoIndex) {
  const item = CONFIG.photos[photoIndex];
  if (!item) return;
  activePhotoIndex = photoIndex;
  $('sheet-img').src = item.src;
  $('sheet-img').alt = `${item.title} — ${item.location}`;
  $('sheet-month').textContent = item.location;
  $('sheet-title').textContent = item.title;
  $('sheet-note').textContent = item.note;
  $('sheet-counter').textContent = `${photoIndex + 1} / ${CONFIG.photos.length}`;
  $('photo-sheet').hidden = false;
  requestAnimationFrame(() => $('photo-sheet').classList.add('open'));
}

function closePhotoSheet() {
  const sheet = $('photo-sheet');
  sheet.classList.remove('open');
  setTimeout(() => {
    if (!sheet.classList.contains('open')) sheet.hidden = true;
  }, 220);
}

function stepPhoto(delta) {
  const total = CONFIG.photos.length;
  if (!total) return;
  const cur = activePhotoIndex >= 0 ? activePhotoIndex : 0;
  const next = (cur + delta + total) % total;
  audio.playChime(next);
  engine?.focusPhotoByIndex(next);
  openPhotoSheet(next);
}

function onSelectItem(item, index) {
  audio.unlock();
  if (item.type === 'photo') {
    audio.playChime(index);
    openPhotoSheet(index);
  } else {
    audio.playChime(item.seed || index);
    showWishToast(item);
  }
}

function stopCamera() {
  qrAbort?.abort();
  qrAbort = null;
  qrTracker?.stop();
  qrTracker = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  const video = $('camera');
  video.srcObject = null;
  video.hidden = true;
}

function attachMotionSensors() {
  if (attachMotionSensors._attached) return;
  const attach = () => {
    if (attachMotionSensors._attached) return;
    attachMotionSensors._attached = true;
    window.addEventListener('deviceorientation', (e) => {
      if (!engine || mode === 'qr-ar') return;
      const angle = screen.orientation?.angle ?? window.orientation ?? 0;
      engine.setDeviceOrientation(e.alpha, e.beta, e.gamma, angle);
    });
    window.addEventListener('devicemotion', (e) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc || !engine) return;
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
      const now = performance.now();
      if (mag > 22 && now - lastShake > 1600) {
        lastShake = now;
        triggerFlurry();
      }
    });
  };
  if (typeof DeviceOrientationEvent?.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission()
      .then((res) => {
        if (res === 'granted') attach();
      })
      .catch(() => {});
  } else {
    attach();
  }
}

function triggerFlurry() {
  audio.unlock();
  audio.playFlurry();
  engine?.triggerFlurry();
  frostLens.freezeWindow();
  $('frost-prompt').hidden = false;
  setStatus('Window frosted over! Rub with your finger to melt it forever', 3800);
}

async function ensureEngine() {
  if (engine) return engine;
  engine = new SnowflakeEngine($('stage'), {
    onSelectItem,
    onFireworkBurst: () => audio.playFireworkBurst(),
    onPointerInteract: (x, y, isStart) => frostLens.meltAt(x, y, isStart),
    onLookingUp: (amt) => {
      frostLens.setLookingUp(amt);
      if (amt > 0.45 && !lookUpHintShown) {
        lookUpHintShown = true;
        setStatus('Snowflakes are landing on your screen — rub to melt the frost!', 4200);
      }
    },
    onProgress: (p, label) => {
      $('load-fill').style.width = `${Math.round(p * 100)}%`;
      $('load-label').textContent = label;
    },
  });
  await engine.load();
  return engine;
}

function startLoop() {
  cancelAnimationFrame(rafId);
  lastFrame = performance.now();
  const tick = (now) => {
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;
    engine?.update(dt);
    frostLens.update(dt);
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

async function openRearCamera() {
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) return false;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
    });
    const video = $('camera');
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    return true;
  } catch {
    return false;
  }
}

async function launch(desiredMode) {
  audio.unlock();
  attachMotionSensors();

  $('welcome-actions').hidden = true;
  $('welcome-loading').hidden = false;
  $('welcome-error').textContent = '';

  const needsCamera = desiredMode === 'qr-ar' || desiredMode === 'room-ar';
  const cameraPromise = needsCamera ? openRearCamera() : Promise.resolve(false);

  try {
    await ensureEngine();
    const cameraReady = await cameraPromise;

    $('welcome').hidden = true;
    $('hud').hidden = false;
    $('controls-bar').hidden = false;
    $('welcome-actions').hidden = false;
    $('welcome-loading').hidden = true;
    lookUpHintShown = false;

    if (desiredMode === 'qr-ar' && cameraReady) {
      activateQrAnchorMode();
    } else if (desiredMode === 'room-ar' && cameraReady) {
      activateRoom360Mode();
    } else {
      activateVirtualMode(needsCamera);
    }

    startLoop();
    ready = true;
  } catch (err) {
    console.error(err);
    stopCamera();
    $('welcome-actions').hidden = false;
    $('welcome-loading').hidden = true;
    $('welcome-error').textContent = 'Could not start the 3D scene. Please try again.';
  }
}

function activateQrAnchorMode() {
  qrAbort?.abort();
  qrTracker?.stop();

  mode = 'qr-ar';
  document.body.dataset.mode = 'qr-ar';
  engine.setMode('qr-ar');
  frostLens.start(false);
  $('frost-prompt').hidden = true;
  $('scan-guide').hidden = false;
  $('mode-badge').textContent = 'QR CARD ANCHOR · AR';
  setStatus('Point at the QR code on the 5×7 card — the tree & presents grow right out of it!');

  qrAbort = new AbortController();
  let announcedLock = false;
  qrTracker = startQrAnchorTracker($('camera'), {
    signal: qrAbort.signal,
    onPose: (pose, dims) => {
      engine.applyQrPose(pose, dims);
      $('scan-guide').hidden = true;
      if (!announcedLock) {
        announcedLock = true;
        audio.playBloom();
        $('mode-badge').textContent = 'LOCKED TO QR · LIVE AR';
        setStatus('Holiday tree anchored to QR! Swipe to fly through 2026 memories', 4600);
      }
    },
    onLost: () => {
      engine.clearQrLock();
      announcedLock = false;
      $('scan-guide').hidden = false;
      $('mode-badge').textContent = 'QR CARD ANCHOR · AR';
      setStatus('Bring the card QR code back into view', 2600);
    },
  });
}

function activateRoom360Mode() {
  qrAbort?.abort();
  qrAbort = null;
  qrTracker?.stop();
  qrTracker = null;

  mode = 'room-ar';
  document.body.dataset.mode = 'room-ar';
  $('scan-guide').hidden = true;
  engine.setMode('room-ar');
  engine.startBloom();
  audio.playBloom();
  frostLens.start(true);
  $('frost-prompt').hidden = false;
  $('mode-badge').textContent = '360° ROOM AR · GYRO LOCK';
  setStatus('Rub the frosted screen to melt the ice & reveal the tree and memories!', 5600);
}

function activateVirtualMode(cameraFailed = false) {
  stopCamera();
  mode = 'virtual';
  document.body.dataset.mode = 'virtual';
  $('scan-guide').hidden = true;
  engine.setMode('virtual');
  engine.startBloom();
  audio.playBloom();
  frostLens.start(true);
  $('frost-prompt').hidden = false;
  $('mode-badge').textContent = 'COZY 3D CELEBRATION';
  setStatus(
    cameraFailed
      ? 'Camera unavailable — rub the frost to melt & reveal the 3D tree!'
      : 'Rub the frosty glass to melt it away — then swipe through our 2026 memories!',
    5200
  );
}

function exitToWelcome() {
  cancelAnimationFrame(rafId);
  stopCamera();
  frostLens.stop();
  $('frost-prompt').hidden = true;
  closePhotoSheet();
  $('wish-toast').hidden = true;
  $('scan-guide').hidden = true;
  $('hud').hidden = true;
  $('controls-bar').hidden = true;
  $('welcome').hidden = false;
  document.body.dataset.mode = 'welcome';
  mode = 'welcome';
  setStatus('');
}

// Welcome buttons
$('btn-qr-ar').addEventListener('click', () => launch('qr-ar'));
$('btn-room-ar').addEventListener('click', () => launch('room-ar'));
$('btn-3d').addEventListener('click', () => launch('virtual'));

// QR guide fallback buttons
$('btn-place-air').addEventListener('click', activateRoom360Mode);
$('btn-switch-3d').addEventListener('click', () => activateVirtualMode(false));

// Bottom controls
$('btn-fireworks').addEventListener('click', () => {
  audio.unlock();
  engine?.triggerFireworks();
});
$('btn-flurry').addEventListener('click', triggerFlurry);
$('btn-gallery').addEventListener('click', () => {
  audio.unlock();
  if (CONFIG.photos.length) {
    const idx = activePhotoIndex >= 0 ? activePhotoIndex : 0;
    audio.playChime(0);
    engine?.focusPhotoByIndex(idx);
    openPhotoSheet(idx);
  }
});

// Top HUD controls
$('btn-recenter')?.addEventListener('click', () => {
  engine?.recenterWorld();
  setStatus('Anchored fireplace right in front of you', 2200);
});
$('btn-mute').addEventListener('click', (e) => {
  const muted = audio.toggleMute();
  e.currentTarget.textContent = muted ? 'Sound off' : 'Sound on';
  e.currentTarget.setAttribute('aria-pressed', String(muted));
});
$('btn-exit').addEventListener('click', exitToWelcome);

// Close-up photo modal + snappy swipe gestures
$('sheet-close').addEventListener('click', closePhotoSheet);
$('sheet-prev').addEventListener('click', () => stepPhoto(-1));
$('sheet-next').addEventListener('click', () => stepPhoto(1));
$('photo-sheet').addEventListener('click', (e) => {
  if (e.target === $('photo-sheet')) closePhotoSheet();
});

(() => {
  const card = document.querySelector('.sheet-card');
  if (!card) return;
  let swiping = false;
  let sx = 0, sy = 0, dx = 0, dy = 0;

  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    swiping = true;
    sx = e.clientX;
    sy = e.clientY;
    dx = dy = 0;
    card.style.transition = 'none';
  });

  window.addEventListener('pointermove', (e) => {
    if (!swiping) return;
    dx = e.clientX - sx;
    dy = e.clientY - sy;
    if (Math.abs(dx) > Math.abs(dy)) {
      card.style.transform = `translate3d(${dx * 0.55}px, 0, 0) rotate(${dx * 0.025}deg)`;
    } else if (dy > 0) {
      card.style.transform = `translate3d(0, ${dy * 0.45}px, 0)`;
    }
  });

  window.addEventListener('pointerup', () => {
    if (!swiping) return;
    swiping = false;
    card.style.transition = 'transform .22s cubic-bezier(.22,1,.36,1)';
    card.style.transform = '';
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
      stepPhoto(dx < 0 ? 1 : -1);
    } else if (dy > 95 && dy > Math.abs(dx) * 1.4) {
      closePhotoSheet();
    }
  });
})();

window.addEventListener('keydown', (e) => {
  if (!$('photo-sheet').hidden) {
    if (e.key === 'Escape') closePhotoSheet();
    if (e.key === 'ArrowLeft') stepPhoto(-1);
    if (e.key === 'ArrowRight') stepPhoto(1);
  } else if (mode !== 'welcome') {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') engine?.stepPile(1);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') engine?.stepPile(-1);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && stream) {
    stopCamera();
    if (mode === 'qr-ar' || mode === 'room-ar') {
      activateVirtualMode(false);
    }
  }
});

window.__snowflakes = {
  launch,
  openPhoto: (idx) => openPhotoSheet(idx ?? 0),
  closePhoto: closePhotoSheet,
  stepPile: (dir) => engine?.stepPile(dir),
  triggerFlurry,
  triggerFireworks: () => engine?.triggerFireworks(),
  burstFireworksNow: () => engine?.burstFireworksNow(),
  meltForever: () => frostLens.completeMeltForever(),
  meltAt: (x, y) => frostLens.meltAt(x, y, true),
  setBloom: (sec) => engine?.setBloomProgress(sec),
  get state() {
    return {
      mode,
      loaded: !!engine,
      ready,
      frozen: frostLens.isFrozen(),
      meltedForever: frostLens.meltedForever,
      photoCount: CONFIG.photos.length,
      wishCount: CONFIG.snowflakeWishes.length,
      landedSnowflakes: frostLens.landedFlakes.length,
    };
  },
};
