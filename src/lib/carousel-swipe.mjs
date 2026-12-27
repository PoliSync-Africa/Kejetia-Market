// A carousel without arrows is moved by hand. A gesture counts as a swipe only
// when it is clearly sideways, so scrolling the page and tapping a slide still work.
export const CAROUSEL_SWIPE_MIN_DISTANCE = 40;

/**
 * @param {number} deltaX horizontal movement in pixels (negative = towards the next slide)
 * @param {number} deltaY vertical movement in pixels
 */
export function isHomeHeroSwipe(deltaX, deltaY) {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return false;
  return Math.abs(deltaX) >= CAROUSEL_SWIPE_MIN_DISTANCE && Math.abs(deltaX) > Math.abs(deltaY) * 1.5;
}
