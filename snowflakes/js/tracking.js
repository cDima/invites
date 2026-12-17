import { CONFIG } from './config.js';

// Lazy-loaded MindAR image-target tracker for the printed 5x7 snowflake card
export async function startCardTracking(video, { onPose, onStatus, signal }) {
  video.width = video.videoWidth;
  video.height = video.videoHeight;
  let controller = null;
  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      controller?.stopProcessVideo();
      controller?.dispose();
    } catch {}
    setTimeout(() => {
      try {
        controller?.worker?.terminate();
      } catch {}
    }, 100);
  };

  signal?.addEventListener('abort', stop, { once: true });

  try {
    const response = await fetch(CONFIG.tracking, { signal });
    if (!response.ok) {
      onStatus('unavailable');
      return { stop };
    }
    const buffer = await response.arrayBuffer();
    if (signal?.aborted) return { stop };

    onStatus('loading');
    const { Controller } = await import('../vendor/mindar/mindar-image.prod.js');
    if (signal?.aborted) return { stop };

    let dimensions = [];
    controller = new Controller({
      inputWidth: video.videoWidth,
      inputHeight: video.videoHeight,
      maxTrack: 1,
      warmupTolerance: 2,
      missTolerance: 10,
      onUpdate: (data) => {
        if (stopped || data.type !== 'updateMatrix') return;
        if (!data.worldMatrix) {
          onStatus('lost');
          return;
        }
        const size = dimensions[data.targetIndex];
        if (!size) return;
        // Center the planar card target and normalize pixel units to target widths
        const m = data.worldMatrix.slice();
        const w = size[0];
        const h = size[1];
        m[12] += (m[0] * w + m[4] * h) / 2;
        m[13] += (m[1] * w + m[5] * h) / 2;
        m[14] += (m[2] * w + m[6] * h) / 2;
        m[12] /= w;
        m[13] /= w;
        m[14] /= w;
        onStatus('tracked');
        onPose(m, { width: video.videoWidth, height: video.videoHeight });
      },
    });

    dimensions = controller.addImageTargetsFromBuffer(buffer).dimensions;
    if (signal?.aborted) return { stop };
    await controller.dummyRun(video);
    if (signal?.aborted) return { stop };

    onStatus('searching');
    Promise.resolve(controller.processVideo(video)).catch(() => {
      if (!stopped) onStatus('unavailable');
    });
  } catch (err) {
    if (err.name !== 'AbortError') onStatus('unavailable');
    stop();
  }

  return { stop };
}
