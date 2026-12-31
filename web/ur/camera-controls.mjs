// Camera input for the 3D region: held keys, the wheel, and drags. Pure state, so Node can test it.
import { parcelRay } from './camera.mjs?v=6';

const minZoom = 18, maxZoom = 380;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export const cameraKeys = Object.freeze({
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  w: 'up', a: 'left', s: 'down', d: 'right', q: 'orbit-left', e: 'orbit-right',
  Home: 'reset', '+': 'zoom-in', '=': 'zoom-in', '-': 'zoom-out',
});

export function cameraAction(key) {
  if (Object.hasOwn(cameraKeys, key)) return cameraKeys[key];
  const lower = key.toLowerCase();
  return Object.hasOwn(cameraKeys, lower) ? cameraKeys[lower] : null;
}

// Move the camera by (right, back) metres on the ground, as seen on screen.
export function panBy(camera, right, back, bounds) {
  const c = Math.cos(camera.yaw), s = Math.sin(camera.yaw);
  camera.cx = clamp(camera.cx + right * c + back * s, 0, bounds.x);
  camera.cz = clamp(camera.cz - right * s + back * c, 0, bounds.z);
}

export function orbitBy(camera, angle) {
  camera.yaw += angle;
}

// Zoom by [factor], keeping the ground that was at view position [from] under position [to].
// The same call pans (factor 1), zooms about the cursor (from = to), and follows a pinch.
export function dragZoom(camera, from, to, factor, aspect, bounds) {
  const [x0, z0] = parcelRay(camera, from.u, from.v, aspect);
  camera.zoom = clamp(camera.zoom / factor, minZoom, maxZoom);
  const [x1, z1] = parcelRay(camera, to.u, to.v, aspect);
  camera.cx = clamp(camera.cx + (x0 - x1) * 8, 0, bounds.x);
  camera.cz = clamp(camera.cz + (z0 - z1) * 8, 0, bounds.z);
}

// A wheel notch (about 100 pixels) zooms by 1.14. A trackpad sends many small
// deltas, so the zoom follows the distance scrolled and not the event count.
// Browsers report a trackpad pinch as a wheel event with ctrlKey and small deltas.
export function wheelFactor({ deltaY, deltaMode = 0, ctrlKey = false }) {
  const pixels = deltaY * (deltaMode === 1 ? 100 / 3 : deltaMode === 2 ? 100 : 1) * (ctrlKey ? 8 : 1);
  return Math.exp(-clamp(pixels, -200, 200) * Math.log(1.14) / 100);
}

// Held camera keys. Each moves the camera for as long as it is down, and for at
// least [tap] ms, so a quick tap moves the same distance at any frame rate.
// The rates are the desktop's (lib/ur.march), with a quicker orbit.
export function createHeldKeys({ tap = 130 } = {}) {
  const held = new Map();
  return {
    get active() { return held.size > 0; },
    press(action, now) {
      const key = held.get(action);
      if (key) key.until = Infinity;
      else held.set(action, { last: now, until: Infinity, tapEnd: now + tap });
    },
    release(action, now) {
      const key = held.get(action);
      if (key) key.until = Math.max(now, key.tapEnd);
    },
    // Every key is let go when the page loses focus or a menu opens.
    clear() { held.clear(); },
    // Apply the time since the last call to [camera]; true when it moved.
    step(camera, now, bounds) {
      const seconds = {};
      for (const [action, key] of held) {
        const end = Math.min(now, key.until);
        seconds[action] = clamp((end - key.last) / 1000, 0, 0.25);
        key.last = Math.max(key.last, end);
        if (now >= key.until) held.delete(action);
      }
      const axis = (plus, minus) => (seconds[plus] ?? 0) - (seconds[minus] ?? 0);
      const right = axis('right', 'left'), back = axis('down', 'up');
      const orbit = axis('orbit-right', 'orbit-left'), zoom = axis('zoom-in', 'zoom-out');
      if (!right && !back && !orbit && !zoom) return false;
      // Diagonal pans are no faster than straight ones.
      const speed = camera.zoom * 0.7 / (right && back ? Math.SQRT2 : 1);
      panBy(camera, right * speed, back * speed, bounds);
      orbitBy(camera, orbit * 1.5);
      camera.zoom = clamp(camera.zoom * Math.exp(-zoom * 1.2), minZoom, maxZoom);
      return true;
    },
  };
}
