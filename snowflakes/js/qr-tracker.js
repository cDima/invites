import * as THREE from 'three';

// Fast, reliable QR-code 3D planar tracker (locks fireplace & photo pile straight onto the 5x7 card's QR!)
export function startQrAnchorTracker(video, { onPose, onLost, signal }) {
  const scanCanvas = document.createElement('canvas');
  const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
  const poseMatrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  let worker = null;
  let stopped = false;
  let busy = false;
  let frameId = 0;
  let lastScan = 0;
  let lastSeen = -Infinity;
  let hasLock = false;
  let raf = 0;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    try {
      worker?.terminate();
    } catch {}
    worker = null;
  };
  signal?.addEventListener('abort', stop, { once: true });

  worker = new Worker(new URL('../qr-worker.js', import.meta.url));
  worker.onmessage = ({ data }) => {
    busy = false;
    if (stopped || data.frameId !== frameId || !data.rotation) return;
    const r = data.rotation;
    const t = data.translation;
    poseMatrix.set(
      r[0][0], r[0][1], -r[0][2], t[0],
      r[1][0], r[1][1], -r[1][2], t[1],
      -r[2][0], -r[2][1], r[2][2], -t[2],
      0, 0, 0, 1
    );
    pos.set(t[0], t[1], -t[2]);
    quat.setFromRotationMatrix(poseMatrix);
    lastSeen = performance.now();
    hasLock = true;
    onPose(
      { position: pos.clone(), quaternion: quat.clone(), qrText: data.text },
      { width: video.videoWidth || 1280, height: video.videoHeight || 960 }
    );
  };
  worker.onerror = () => {
    busy = false;
  };

  const loop = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);

    if (hasLock && now - lastSeen > 420) {
      hasLock = false;
      onLost?.();
    }

    if (!busy && now - lastScan > 60 && video.readyState >= 2 && video.videoWidth > 0) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const down = Math.min(1, 640 / Math.max(vw, vh));
      const sw = Math.round(vw * down);
      const sh = Math.round(vh * down);
      if (scanCanvas.width !== sw || scanCanvas.height !== sh) {
        scanCanvas.width = sw;
        scanCanvas.height = sh;
      }
      lastScan = now;
      scanCtx.drawImage(video, 0, 0, sw, sh);
      const pixels = scanCtx.getImageData(0, 0, sw, sh);
      busy = true;
      frameId++;
      worker.postMessage({ buffer: pixels.data.buffer, width: sw, height: sh, frameId }, [pixels.data.buffer]);
    }
  };
  raf = requestAnimationFrame(loop);

  return { stop };
}
