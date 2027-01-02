/** Width (px) of the Delete action revealed by swiping a set row left. */
export const SWIPE_DELETE_WIDTH = 96;

/** Movement (px) before a press is treated as a swipe instead of a tap. */
export const SWIPE_DIRECTION_THRESHOLD = 10;

/** Spring used to settle a row after a swipe (see `springStep`). */
export const SWIPE_SPRING_STIFFNESS = 380;
export const SWIPE_SPRING_DAMPING = 30;

/**
 * Where a flick is headed: Apple's exponential-decay projection, not the
 * physics-textbook `v² / (2·decel)`.
 */
export function projectEndpoint(velocity: number, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * The snap target nearest the flick's projected resting point: the Delete
 * action (`-width`) or closed (`0`). Position alone decides when there is
 * no velocity.
 */
export function chooseSwipeTarget(
  offset: number,
  velocity: number,
  width: number,
) {
  return offset + projectEndpoint(velocity) < -width / 2 ? -width : 0;
}

/** Progressive resistance past the closed/open bounds instead of a hard stop. */
export function rubberBandOffset(raw: number, width: number, constant = 0.55) {
  if (raw > 0) return rubberband(raw, width, constant);
  if (raw < -width) return -width - rubberband(-width - raw, width, constant);
  return raw;
}

function rubberband(overshoot: number, dimension: number, constant: number) {
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}

/** Release velocity (px/s) from recent pointer samples, oldest usable first. */
export function releaseVelocity(samples: { x: number; t: number }[]) {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1]!;
  const reference =
    [...samples].reverse().find((sample) => last.t - sample.t >= 80) ??
    samples[0]!;
  const elapsed = (last.t - reference.t) / 1000;
  return elapsed > 0 ? (last.x - reference.x) / elapsed : 0;
}

export type SpringState = { offset: number; velocity: number };

/**
 * One semi-implicit Euler step toward `target`, carrying the incoming
 * velocity so a release continues at the finger's exact speed. Settles by
 * snapping to the target once close and slow.
 */
export function springStep(
  state: SpringState,
  target: number,
  dt: number,
  stiffness: number,
  damping: number,
): SpringState & { settled: boolean } {
  const step = Math.min(Math.max(dt, 0), 1 / 30);
  const acceleration =
    -stiffness * (state.offset - target) - damping * state.velocity;
  const velocity = state.velocity + acceleration * step;
  const offset = state.offset + velocity * step;
  if (Math.abs(offset - target) < 0.5 && Math.abs(velocity) < 8) {
    return { offset: target, velocity: 0, settled: true };
  }
  return { offset, velocity, settled: false };
}
