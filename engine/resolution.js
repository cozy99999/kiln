// Render resolution. Frame time in a post-processed scene is mostly per-pixel work (MSAA, AO, bloom), and a high-DPI
// window asks for several times the pixels of a 720p screenshot: a game that shows 60 fps in `shot` can run at 20 fps in
// the player's window. So the pixel count is budgeted, and the scale then follows the measured frame time.
export function resolution({ budget, cap, min = 0.6 }) {
  let scale = 1, ceiling = 1, times = [], span = 0, calm = 0, settle = 2, raised = false, retry = 15, probing = false;
  return {
    /** the pixel ratio for a window of w x h CSS pixels on a screen of this devicePixelRatio */
    ratio: (w, h, dpr) => Math.min(dpr, cap, Math.sqrt(budget / Math.max(1, w * h))) * scale,
    get scale() { return scale; },
    /** back to full resolution: a held picture (a screenshot) must not keep what a busy moment cost */
    full() { scale = 1; times = []; span = 0; settle = 2; },
    /** feed it the seconds since the last frame; true when the scale changed and the renderer needs the new ratio */
    sample(seconds) {
      if (seconds > 0.25) return false; // a stall or a hidden tab says nothing about the steady cost
      if (settle > 0) { settle -= seconds; return false; } // loading, shader compiles, the last resize
      times.push(seconds); span += seconds;
      if (span < 2) return false;
      // judged by the share of late frames, not the median: with vsync, a third of frames can
      // miss their slot (a visible stutter) while the median still reads 60 fps
      const late = times.filter((t) => t > 0.022).length / times.length;
      times = []; span = 0;
      let next = scale;
      if (late > 0.12) {
        if (raised) { ceiling = scale * 0.92; retry = Math.min(240, retry * 2); probing = false; } // that step up was too much
        next = Math.max(min, scale * (late > 0.5 ? 0.8 : 0.9)); calm = 0; raised = false;
      } else if (late < 0.04) {
        // below the ceiling, climb after a few smooth windows (sooner while no step up has ever failed).
        // At the ceiling, try again after a long smooth run: the failure may have been a passing load.
        // Each failed step doubles that wait, so a machine that really is at its limit is mostly left alone.
        calm++;
        if (probing && raised && calm === 2) { retry = 15; probing = false; } // a step past the old ceiling held: the limit has moved
        if (scale < ceiling - 0.005) {
          if (calm >= (ceiling < 1 ? 4 : 2)) { next = Math.min(ceiling, scale * 1.08); calm = 0; raised = true; }
        } else if (ceiling < 1 && calm >= retry) {
          ceiling = Math.min(1, scale * 1.08); calm = 4; probing = true;
        }
      } else calm = 0;
      if (Math.abs(next - scale) < 0.01) return false;
      scale = next; settle = 0.5;
      return true;
    },
  };
}
