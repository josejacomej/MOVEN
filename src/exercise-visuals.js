// Original schematic SVGs authored for MOVEN. They illustrate movement patterns,
// not technique instruction; no third-party images or external requests.
const head = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="currentColor" stroke="none"/>`;
const poses = {
  press: `${head(30, 65)}<path d="M40 67h36l15 20h15M59 67V42h28M87 35v14M99 35v14M82 42h22M24 78h58M31 78v16M76 78v16"/>`,
  overhead: `${head(66, 40)}<path d="M66 49v29l-16 21M66 78l17 21M66 60 44 46V23M66 60l22-14V23M36 23h61M40 16v14M93 16v14"/>`,
  pushup: `${head(31, 62)}<path d="m40 65 43 10 27 14M49 67l-6 22h-11M84 75l23 14M22 94h91"/>`,
  row: `${head(51, 39)}<path d="m56 47 26 24-13 25M81 71l22 24M65 56l-17 18h-17M37 67v15M47 66v16M31 74h23M75 51h29M93 51v43"/>`,
  pull: `${head(66, 51)}<path d="M66 60v23H47v14M66 83h17v14M66 66 44 50V36M66 66l22-16V36M34 29h64M66 12v17M38 29l-4 7M94 29l4 7"/>`,
  squat: `${head(58, 30)}<path d="m61 39 12 26-26 7 14 22H44M73 65l21 8-9 21h17M61 44H36M27 44h68M32 36v16M90 36v16"/>`,
  hinge: `${head(40, 43)}<path d="m48 48 30 16-10 29H51M78 64l13 29h17M52 51l-3 25M60 56l3 20M36 79h41M40 71v16M73 71v16"/>`,
  lunge: `${head(67, 29)}<path d="M67 38v28L42 78v17H27M67 66l23 9v20h16M66 47 46 59M66 47l20 12"/>`,
  bridge: `${head(27, 83)}<path d="m36 83 38-20 22 22 14 1M74 63l-1 21H59M21 95h94M54 68h31M59 62v12M81 62v12"/>`,
  calf: `${head(65, 27)}<path d="M65 36v37l-13 19h16M65 73l13 19h14M65 47l-18 17M65 47l19 17M43 98h55M52 92v6M78 92v6"/>`,
  curl: `${head(66, 29)}<path d="M66 38v35L52 97M66 73l15 24M66 48 44 64l-7-14M66 48l22 16 7-14M26 46h21M86 46h21M31 40v12M102 40v12"/>`,
  extension: `${head(66, 40)}<path d="M66 49v28L51 99M66 77l16 22M66 58 50 42l9-20M66 58l16-16-8-20M54 18h25M59 12v12M74 12v12"/>`,
  raise: `${head(66, 30)}<path d="M66 39v35L51 98M66 74l16 24M66 48H30M66 48h37M23 42v12M110 42v12M17 48h19M97 48h19"/>`,
  core: `${head(27, 65)}<path d="m36 68 44 8 30 16M44 70 36 91H22M80 76l27 16M18 98h95"/>`,
  crunch: `${head(45, 62)}<path d="m50 70 20 16 20-26 22 25M70 86H34M51 70l14-13 10 7M22 96h94"/>`,
};
export const EXERCISE_PATTERNS = Object.keys(poses);
export function exerciseVisual(pattern = 'press', label = '', esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))) {
  return `<svg class="lm-exercise-visual" viewBox="0 0 132 112" role="img" aria-label="${esc(label || pattern)}"><rect x="1" y="1" width="130" height="110" rx="18" fill="var(--exercise-bg, #e8f2ee)" stroke="none"/><g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${poses[pattern] || poses.press}</g></svg>`;
}
