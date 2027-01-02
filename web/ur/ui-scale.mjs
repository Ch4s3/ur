// The size of the interface. CSS zoom enlarges .hud and the menu, and the map keeps its size. Code that places
// a panel over the map converts from screen pixels with [hudPixels] and [screenSize].
const storageKey = 'ur-ui-scale';
export const scaleNames = ['Normal', 'Large', 'Larger', 'Largest'];
const scales = [1, 1.15, 1.3, 1.5];
// The narrowest page the layout is made for, on a phone and on a wider screen.
const phoneWidth = 320, deskWidth = 960, phoneBelow = 720;

let choice = 0, scale = 1;

export const validScale = value => Number.isInteger(value) && value >= 0 && value < scales.length;
// The chosen scale, or as much of it as leaves the page wide enough to lay out.
export function fittingScale(value, width) {
  const needs = width < phoneBelow ? phoneWidth : deskWidth;
  return Math.max(1, Math.min(scales[value], width / needs));
}
export const scaleChoice = () => choice;
export const hudPixels = value => value / scale;
export const screenSize = () => ({
  width: document.documentElement.clientWidth / scale, height: document.documentElement.clientHeight / scale,
});

function apply() {
  scale = fittingScale(choice, document.documentElement.clientWidth);
  document.documentElement.style.setProperty('--ui-scale', scale);
}
export function setScale(value) {
  if (!validScale(value)) return;
  choice = value;
  try { localStorage.setItem(storageKey, String(value)); } catch { /* This visit keeps the setting. */ }
  apply();
  window.dispatchEvent(new Event('resize'));
}
export function startScale() {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored !== null && validScale(Number(stored))) choice = Number(stored);
  } catch { /* Storage may be blocked: start at the normal size. */ }
  apply();
  // Before the page's own resize handlers, which read the scale.
  window.addEventListener('resize', apply, { capture: true });
}
