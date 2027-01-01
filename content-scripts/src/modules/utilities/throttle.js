// Run immediately when idle, and once at the end of a burst. Keep the
// scheduled call even when X renders faster than the interval.
export default function throttle(callback, interval) {
  let timer;
  let lastRun = 0;
  const run = () => {
    timer = undefined;
    lastRun = Date.now();
    callback();
  };
  return () => {
    if (timer !== undefined) return;
    const remaining = interval - (Date.now() - lastRun);
    if (remaining <= 0) run();
    else timer = setTimeout(run, remaining);
  };
}
