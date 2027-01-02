// The fullscreen X viewer uses a transformed slide, even when only one video
// is mounted. Lock its paging gesture without replacing the native player.
const dialog = '[role="dialog"][data-slot="xds-modal-surface"]';
const stage = '.touch-none.overflow-hidden, .snap-y';
const controls = 'input, textarea, select, [contenteditable="true"], [role="slider"], [role="menu"], [role="listbox"]';

export const mobileVideoStyles = `
  ${dialog} .snap-y:has(> .snap-start video) {
    overflow-y: hidden !important;
    scroll-snap-type: none !important;
    overscroll-behavior-y: contain !important;
  }
`;

function videoStage(target) {
  const player = target.closest?.(stage);
  if (!player || !player.closest(dialog) || target.closest(controls)) return null;
  return player.querySelector("video") ? player : null;
}

function preventAutoNext(capture) {
  // The viewer can replace its slide or reuse the same video with a new source.
  // Key the guard to the open dialog so closing it releases the selection.
  const finished = new WeakMap();
  function onMedia(event) {
    const video = event.target;
    if (video.localName !== "video") return;
    if (event.type === "timeupdate" && !video.ended &&
        !(video.duration > 0 && video.currentTime >= video.duration)) return;
    const viewer = videoStage(video)?.closest(dialog);
    if (!viewer) return;
    const source = video.currentSrc || video.src;
    if (event.type === "play") {
      const clip = finished.get(viewer);
      if (!clip) return;
      if (clip.video === video && clip.source === source) {
        finished.delete(viewer);
        return;
      }
      video.pause();
    } else {
      // Suppress only the completion signals. Native pause and play still
      // update the controls, and replay starts from the same media.
      if (!finished.has(viewer)) finished.set(viewer, { video, source });
    }
    event.stopImmediatePropagation();
  }
  for (const type of ["timeupdate", "ended", "play"]) {
    window.addEventListener(type, onMedia, capture);
  }
}

export function lockMobileVideo() {
  // Only subscribe to non-passive movement events during a drag in the viewer.
  // Normal timeline scrolling, including over inline video, stays browser-native.
  const lifetime = new window.AbortController();
  const capture = { capture: true, signal: lifetime.signal };
  preventAutoNext(capture);
  let touch, pointer;
  function stopDrags() {
    touch?.abort();
    pointer?.abort();
  }

  function start(event) {
    const isTouch = event.type === "touchstart";
    if (event.touches?.length > 1 || event.isPrimary === false) {
      stopDrags();
      return;
    }
    if (isTouch) touch?.abort();
    else pointer?.abort();
    const player = videoStage(event.target);
    if (!player) return;
    // Safari can update the coordinates of a Touch object during the drag.
    const { clientX, clientY, pointerId } = isTouch ? event.touches[0] : event;
    const drag = new window.AbortController();
    if (isTouch) touch = drag;
    else pointer = drag;
    let vertical = false;
    function handle(move) {
      const end = move.type === "pointerup" || move.type === "touchend";
      if (!isTouch && move.pointerId !== pointerId) return;
      const point = isTouch ? (end ? move.changedTouches[0] : move.touches[0]) : move;
      if (end || !player.isConnected) drag.abort();
      if (!point || !player.isConnected) return;
      const dx = Math.abs(point.clientX - clientX);
      const dy = Math.abs(point.clientY - clientY);
      // Allow taps and horizontal scrubbing, including on X's full-size Play button.
      if (!vertical && (dy < 8 || dy <= dx)) return;
      vertical = true;
      if (move.cancelable) move.preventDefault();
      move.stopImmediatePropagation();
    }
    const options = { capture: true, passive: false, signal: drag.signal };
    window.addEventListener(isTouch ? "touchmove" : "pointermove", handle, options);
    window.addEventListener(isTouch ? "touchend" : "pointerup", handle, options);
    window.addEventListener(isTouch ? "touchcancel" : "pointercancel", () => drag.abort(), options);
  }

  window.addEventListener("touchstart", start, { ...capture, passive: true });
  window.addEventListener("pointerdown", start, capture);
  window.addEventListener("wheel", event => {
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || !videoStage(event.target)) return;
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }, { ...capture, passive: false });
  return () => {
    stopDrags();
    lifetime.abort();
  };
}
