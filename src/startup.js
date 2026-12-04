export function remainingSplashTime(start, now, minimum = 700) {
  return Number.isFinite(start) && Number.isFinite(now) ? Math.max(0, Math.min(minimum, minimum - (now - start))) : 0;
}

export function finishSplash() {
  const splash = document.getElementById('moven-splash');
  if (!splash) return;
  const delay = remainingSplashTime(Number(splash.dataset.startedAt), performance.now());
  window.setTimeout(() => {
    splash.classList.add('is-ready');
    window.setTimeout(() => splash.remove(), 160);
  }, delay);
}
