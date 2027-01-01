import { hudPixels, screenSize } from './ui-scale.mjs';
import { readString } from './core.mjs?v=3';

// Ur.Hud.truck_popup for the browser: the trash truck's popup beside the truck,
// and its planned route drawn over the map in three colours.
const routeColours = ['#6fcfb0', '#e0a458', '#85bff7'];
const svgNamespace = 'http://www.w3.org/2000/svg';

// [visible, x, y, driver, load, stage, pickup, kind] for a view w x h, and its text.
export function readTruck(core, w, h, camera) {
  const info = new Float64Array(core.memory.buffer, core.ur_truck_info(w, h, camera.cx, camera.cz, camera.zoom, camera.yaw), 8).slice();
  const text = new Uint32Array(core.memory.buffer, core.ur_truck_text(), 3);
  const [visible, x, y, driver, load, stage, pickup, kind] = info;
  return {
    visible: visible === 1, x, y, driver, load, stage, pickup, kind,
    name: readString(core, text[0]), status: readString(core, text[1]), destination: readString(core, text[2]),
  };
}

// The planned route's legs as [ax, ay, bx, by, colour] screen segments, each
// leg dashed as route_dashes does.
export function truckLegs(core, w, h, camera) {
  const count = new Int32Array(core.memory.buffer, core.ur_truck_route(), 1)[0];
  const words = new Int32Array(core.memory.buffer, core.ur_truck_route(), 1 + count * 7);
  const sin = Math.sin(camera.yaw), cos = Math.cos(camera.yaw), scale = w / (2 * camera.zoom);
  const project = (x, y, z) => {
    const dx = x * 0.25 - camera.cx, dy = y * 0.25 - 3, dz = z * 0.25 - camera.cz;
    return [w / 2 + (dx * cos - dz * sin) * scale, h / 2 - (dy * 0.795 - (dx * sin + dz * cos) * 0.607) * scale];
  };
  return Array.from({ length: count }, (_, i) => {
    const leg = words.subarray(1 + i * 7, 8 + i * 7);
    return [...project(leg[0], leg[1], leg[2]), ...project(leg[3], leg[4], leg[5]), leg[6]];
  });
}

// The hit box the desktop gives a truck: a square of max(10, w / zoom * 0.92) px.
export function truckHit(truck, x, y, w, zoom) {
  const radius = Math.max(10, w / zoom * 0.92);
  return truck.visible && Math.abs(x - truck.x) <= radius && Math.abs(y - truck.y) <= radius;
}

export function createTruckPopup({ core, canvas, host, camera }) {
  const popup = document.createElement('aside');
  popup.id = 'truck-popup';
  popup.setAttribute('aria-label', 'Trash truck');
  popup.hidden = true;
  popup.innerHTML = `
    <div class="inspector-header"><div><h2>Trash truck</h2><p data-field="name"></p></div>
      <button type="button" data-field="close" aria-label="Close trash truck popup">×</button></div>
    <dl class="truck-rows"><dt>Load</dt><dd><meter min="0" max="48" data-field="meter"></meter> <span data-field="load"></span></dd>
      <dt>Status</dt><dd data-field="status"></dd><dt>Going to</dt><dd data-field="destination"></dd></dl>
    <ul class="truck-key" aria-label="Planned route">
      <li style="--key:${routeColours[0]}">Pickup</li><li style="--key:${routeColours[1]}">Disposal</li><li style="--key:${routeColours[2]}">Return</li></ul>`;
  const overlay = document.createElementNS(svgNamespace, 'svg');
  overlay.id = 'truck-route';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  host.append(overlay, popup);
  const field = name => popup.querySelector(`[data-field="${name}"]`);
  let pickup = -1, open = false;

  function close() {
    open = false;
    pickup = -1;
    popup.hidden = overlay.hidden = true;
  }
  field('close').addEventListener('click', close);

  function sized() {
    const rect = canvas.getBoundingClientRect();
    return { rect, w: rect.width, h: rect.height };
  }

  return {
    get isOpen() { return open; },
    close,
    // Whether a click at client (x, y) lands on the truck.
    hit(x, y) {
      const { rect, w, h } = sized();
      return truckHit(readTruck(core, w, h, camera()), x - rect.left, y - rect.top, w, camera().zoom);
    },
    show() {
      const { w, h } = sized();
      const truck = readTruck(core, w, h, camera());
      if (!truck.visible) return false;
      open = true;
      pickup = truck.pickup;
      this.update();
      return open;
    },
    // Follow the truck each frame; close when its shift ends or its pickup changes.
    update() {
      const { rect, w, h } = sized();
      const view = camera();
      const truck = readTruck(core, w, h, view);
      // Where to click the truck, in client pixels: playthroughs read it.
      if (truck.visible) canvas.dataset.truck = `${Math.round(rect.left + truck.x)},${Math.round(rect.top + truck.y)}`;
      else delete canvas.dataset.truck;
      if (!open) return;
      if (!truck.visible || truck.driver < 0 || truck.pickup !== pickup) {
        close();
        return;
      }
      field('name').textContent = `Driver · ${truck.name}`;
      field('load').textContent = `${truck.load} / 48`;
      field('meter').value = truck.load;
      field('status').textContent = truck.status;
      field('destination').textContent = truck.destination;
      const { width: page, height: tall } = screenSize();
      const x = hudPixels(rect.left + truck.x), y = hudPixels(rect.top + truck.y);
      const width = page < 350 ? page - 16 : 326;
      popup.style.left = `${Math.max(8, x + width + 20 <= page ? x + 10 : page - width - 8)}px`;
      popup.style.top = `${Math.max(125, Math.min(tall - 303, y))}px`;
      popup.style.visibility = x >= 0 && x <= page + 40 && y >= -40 && y <= tall && page > 240 && tall > 337 ? '' : 'hidden';
      popup.hidden = false;
      overlay.setAttribute('viewBox', `0 0 ${w} ${h}`);
      overlay.style.left = `${hudPixels(rect.left)}px`;
      overlay.style.top = `${hudPixels(rect.top)}px`;
      overlay.style.width = `${hudPixels(w)}px`;
      overlay.style.height = `${hudPixels(h)}px`;
      overlay.replaceChildren(...truckLegs(core, w, h, view).map(([ax, ay, bx, by, colour]) => {
        const line = document.createElementNS(svgNamespace, 'line');
        line.setAttribute('x1', ax); line.setAttribute('y1', ay); line.setAttribute('x2', bx); line.setAttribute('y2', by);
        line.setAttribute('stroke', routeColours[Math.min(colour, 2)]);
        return line;
      }));
      overlay.hidden = false;
    },
  };
}
