import { CONFIG } from './config.js';
import { WinterAudio } from './audio.js';
import { SnowflakeEngine } from './engine.js';

const $ = (id) => document.getElementById(id);

const audio = new WinterAudio();
let engine = null;
let stream = null;
let tracker = null;
let trackerAbort = null;
let rafId = 0;
let lastFrame = 0;
let mode = 'welcome';
let ready = false;
let activePhotoIndex = -1;
let wishTimer = 0;
let lastShake = 0;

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
  }, 5400);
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
  trackerAbort?.abort();
  trackerAbort = null;
  tracker?.stop();
  tracker = null;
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
      if (engine && mode !== 'tracked') engine.setGyro(e.alpha, e.beta, e.gamma);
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
}

async function ensureEngine() {
  if (engine) return engine;
  engine = new SnowflakeEngine($('stage'), {
    onSelectItem,
    onFireworkBurst: () => audio.playFireworkBurst(),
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
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

async function launch(desiredMode) {
  audio.unlock();
  attachMotionSensors();

  $('welcome-actions').hidden = true;
  $('welcome-loading').hidden = false;
  $('welcome-error').textContent = '';

  let cameraPromise = Promise.resolve(false);
  if (desiredMode === 'camera') {
    cameraPromise = (async () => {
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
    })();
  }

  try {
    await ensureEngine();
    const cameraReady = await cameraPromise;

    $('welcome').hidden = true;
    $('hud').hidden = false;
    $('controls-bar').hidden = false;
    $('welcome-actions').hidden = false;
    $('welcome-loading').hidden = true;

    if (cameraReady) {
      // Immediately bloom the cozy magic right into their room — zero blocking reticle overlay!
      mode = 'camera';
      document.body.dataset.mode = 'camera';
      engine.setMode('camera');
      engine.startBloom();
      audio.playBloom();
      $('scan-guide').hidden = true;
      $('mode-badge').textContent = 'LIVE AR · COZY ROOM';
      setStatus('Swipe photos or tilt to look around · Point at 5×7 card to anchor', 5200);

      // Quietly track the 5x7 card in the background if pointed at it
      trackerAbort = new AbortController();
      const signal = trackerAbort.signal;

      import('./tracking.js')
        .then(({ startCardTracking }) =>
          startCardTracking($('camera'), {
            signal,
            onStatus: (st) => {
              if (st === 'tracked') {
                $('mode-badge').textContent = 'CARD ANCHORED · LIVE AR';
                setStatus('Anchored to your 5×7 snowflake card!', 3500);
              }
            },
            onPose: (matrix, dims) => {
              if (signal.aborted) return;
              mode = 'tracked';
              document.body.dataset.mode = 'tracked';
              engine.applyCardPose(matrix, dims);
            },
          })
        )
        .then((handle) => {
          if (signal.aborted) handle.stop();
          else tracker = handle;
        })
        .catch(() => {});
    } else {
      mode = 'virtual';
      document.body.dataset.mode = 'virtual';
      engine.setMode('virtual');
      engine.startBloom();
      audio.playBloom();
      $('scan-guide').hidden = true;
      $('mode-badge').textContent = 'COZY 3D CELEBRATION';
      setStatus(
        desiredMode === 'camera'
          ? 'Camera unavailable — enjoying the cozy 3D celebration'
          : 'Swipe photos left or right · Tap sky for fireworks',
        4800
      );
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

function floatInCamera() {
  trackerAbort?.abort();
  trackerAbort = null;
  tracker?.stop();
  tracker = null;
  mode = 'camera';
  document.body.dataset.mode = 'camera';
  $('scan-guide').hidden = true;
  $('mode-badge').textContent = 'ROOM AR · FLOATING';
  engine?.setMode('camera');
  engine?.startBloom();
  audio.playBloom();
  setStatus('Floating in your space · Drag to spin, tap any memory', 4200);
}

function exitToWelcome() {
  cancelAnimationFrame(rafId);
  stopCamera();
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

$('btn-ar').addEventListener('click', () => launch('camera'));
$('btn-3d').addEventListener('click', () => launch('virtual'));
$('btn-place-air').addEventListener('click', floatInCamera);
$('btn-switch-3d').addEventListener('click', () => {
  stopCamera();
  mode = 'virtual';
  document.body.dataset.mode = 'virtual';
  $('scan-guide').hidden = true;
  $('mode-badge').textContent = '3D WINTER KEEPSAKE';
  engine?.setMode('virtual');
  engine?.startBloom();
  audio.playBloom();
  setStatus('Drag to spin our travels · Tap any photo or crystal snowflake', 4200);
});

$('btn-flurry').addEventListener('click', triggerFlurry);
$('btn-fireworks').addEventListener('click', () => {
  audio.unlock();
  engine?.triggerFireworks();
});
$('btn-gallery').addEventListener('click', () => {
  audio.unlock();
  if (CONFIG.photos.length) {
    const idx = activePhotoIndex >= 0 ? activePhotoIndex : 0;
    audio.playChime(0);
    engine?.focusPhotoByIndex(idx);
    openPhotoSheet(idx);
  }
});
$('btn-mute').addEventListener('click', (e) => {
  const muted = audio.toggleMute();
  e.currentTarget.textContent = muted ? 'Sound off' : 'Sound on';
  e.currentTarget.setAttribute('aria-pressed', String(muted));
});
$('btn-recenter')?.addEventListener('click', () => {
  engine?.recenterGyro();
  setStatus('View recentered', 2000);
});
$('btn-exit').addEventListener('click', exitToWelcome);

$('sheet-close').addEventListener('click', closePhotoSheet);
$('sheet-prev').addEventListener('click', () => stepPhoto(-1));
$('sheet-next').addEventListener('click', () => stepPhoto(1));
$('photo-sheet').addEventListener('click', (e) => {
  if (e.target === $('photo-sheet')) closePhotoSheet();
});

// Snappy touch & pointer swipe gestures inside the close-up photo sheet!
(() => {
  const card = document.querySelector('.sheet-card');
  if (!card) return;
  let swiping = false;
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dy = 0;

  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    swiping = true;
    sx = e.clientX;
    sy = e.clientY;
    dx = 0;
    dy = 0;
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
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && stream) {
    stopCamera();
    if (mode === 'camera' || mode === 'tracked') {
      mode = 'virtual';
      document.body.dataset.mode = 'virtual';
      engine?.setMode('virtual');
      $('mode-badge').textContent = '3D WINTER KEEPSAKE';
    }
  }
});

window.__snowflakes = {
  launch,
  openPhoto: (idx) => openPhotoSheet(idx ?? 0),
  closePhoto: closePhotoSheet,
  triggerFlurry,
  triggerFireworks: () => engine?.triggerFireworks(),
  burstFireworksNow: () => engine?.burstFireworksNow(),
  setBloom: (sec) => engine?.setBloomProgress(sec),
  get state() {
    return {
      mode,
      loaded: !!engine,
      ready,
      photoCount: CONFIG.photos.length,
      wishCount: CONFIG.snowflakeWishes.length,
    };
  },
};
