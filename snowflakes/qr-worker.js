/* Off-thread QR corner detector + POSIT planar 3D pose estimator */
importScripts('vendor/jsQR.js', 'vendor/svd.js', 'vendor/posit1.js');

let estimator = null;
let lastDims = '';

self.onmessage = ({ data }) => {
  const { buffer, width, height, frameId } = data;
  try {
    const pixels = new Uint8ClampedArray(buffer);
    const code = jsQR(pixels, width, height, { inversionAttempts: 'attemptBoth' });
    if (!code) {
      self.postMessage({ frameId });
      return;
    }
    const key = `${width}:${height}`;
    const focal = Math.max(width, height) * 0.9;
    if (key !== lastDims) {
      estimator = new POS.Posit(1, focal);
      lastDims = key;
    }
    const loc = code.location;
    const corners = [
      loc.topLeftCorner,
      loc.topRightCorner,
      loc.bottomRightCorner,
      loc.bottomLeftCorner,
    ];
    const centered = corners.map(({ x, y }) => ({ x: x - width / 2, y: height / 2 - y }));
    const pose = estimator.pose(centered);
    const vals = [...pose.bestRotation.flat(), ...pose.bestTranslation, pose.bestError];
    if (!vals.every(Number.isFinite) || pose.bestTranslation[2] <= 0 || pose.bestError < 0 || pose.bestError / 8 > 5.5) {
      self.postMessage({ frameId });
      return;
    }
    self.postMessage({
      frameId,
      text: code.data,
      corners,
      rotation: pose.bestRotation,
      translation: pose.bestTranslation,
      error: pose.bestError,
    });
  } catch (err) {
    self.postMessage({ frameId, error: String(err.message || err) });
  }
};
