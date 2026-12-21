// 3D Phase Step E — Lightweight frame-time & draw-call budget tracker.
// Pure advisory flags only: never auto-switches quality on first launch or during gameplay.

export const DRAW_CALL_BUDGET = 150;
export const LOW_FPS_THRESHOLD = 30;
export const LOW_FPS_WINDOW_SAMPLES = 30;

/**
 * Create a lightweight rolling FPS and draw-call budget monitor.
 */
export function createPerfMonitor(opts = {}) {
  const windowSize = Math.max(1, opts.windowSize ?? LOW_FPS_WINDOW_SAMPLES);
  const lowFpsThreshold = opts.lowFpsThreshold ?? LOW_FPS_THRESHOLD;
  const drawCallBudget = opts.drawCallBudget ?? DRAW_CALL_BUDGET;

  const samples = [];
  let sumFps = 0;

  return {
    drawCallBudget,
    lowFpsThreshold,
    windowSize,

    /** Record a frame duration in milliseconds and return the current rolling avg FPS. */
    recordFrame(dtMs) {
      if (!Number.isFinite(dtMs) || dtMs <= 0) return this.getAvgFps();
      const fps = Math.min(240, 1000 / dtMs);
      samples.push(fps);
      sumFps += fps;
      if (samples.length > windowSize) {
        sumFps -= samples.shift();
      }
      return this.getAvgFps();
    },

    /** Current rolling average FPS (0 if no frames recorded yet). */
    getAvgFps() {
      return samples.length ? sumFps / samples.length : 0;
    },

    /** Number of recorded samples in the rolling window. */
    getSampleCount() {
      return samples.length;
    },

    /** Returns true if drawCalls exceeds the draw-call budget (default 150). */
    overBudget(drawCalls) {
      return Number(drawCalls) > drawCallBudget;
    },

    /**
     * Pure advisory flag: true only after a full sustained window where avg FPS < 30.
     * Callers may show a Settings hint, but must NEVER auto-switch quality.
     */
    shouldSuggestLow(fpsOverride) {
      if (typeof fpsOverride === 'number') {
        return Number.isFinite(fpsOverride) && fpsOverride > 0 && fpsOverride < lowFpsThreshold;
      }
      if (samples.length < windowSize) return false;
      return this.getAvgFps() < lowFpsThreshold;
    },

    reset() {
      samples.length = 0;
      sumFps = 0;
    },
  };
}
