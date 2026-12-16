import { readString } from './core.mjs?v=3';

// Ur.Hud.citizen_panel for the browser: pick a walker, read their panel rows.
// The rows come from ur_citizen_inspect, in the parcel inspector's row buffer.
export function readCitizen(core, id) {
  const count = core.ur_citizen_inspect(id);
  const words = new Uint32Array(core.memory.buffer, core.ur_inspector_rows(), 2 * count);
  const rows = Array.from({ length: count }, (_, i) => [readString(core, words[2 * i]), readString(core, words[2 * i + 1])]);
  if (!rows.length) return null;
  const concerns = rows.filter(([label]) => label === 'Concern').map(([, value]) => value);
  const fields = Object.fromEntries(rows.filter(([label]) => label !== 'Concern'));
  return { ...fields, concerns };
}

// The citizen nearest (x, y) within 12 px of the walker, or -1.
export function pickCitizen(core, x, y, w, h, camera) {
  return core.ur_citizen_pick(w, h, camera.cx, camera.cz, camera.zoom, camera.yaw, x, y);
}

export function createCitizenPanel({ core, host, canvas, camera }) {
  const panel = document.createElement('aside');
  panel.id = 'citizen-panel';
  panel.setAttribute('aria-label', 'Citizen');
  panel.hidden = true;
  panel.innerHTML = `
    <div class="inspector-header"><div><h2 data-field="name"></h2><p data-field="status"></p></div>
      <button type="button" data-field="close" aria-label="Close citizen panel">×</button></div>
    <h3>Household</h3>
    <dl class="citizen-rows"><dt>Home</dt><dd data-field="home"></dd><dt>Family</dt><dd data-field="household"></dd></dl>
    <dl class="citizen-rows"><dt>Happiness</dt><dd><meter min="0" max="100" data-field="meter"></meter> <span data-field="happiness"></span></dd>
      <dt>Budget after household costs</dt><dd data-field="budget"></dd><dt>Faith</dt><dd data-field="faith"></dd></dl>
    <h3 data-field="concerns-title"></h3>
    <ul class="citizen-concerns" data-field="concerns"></ul>`;
  host.append(panel);
  const field = name => panel.querySelector(`[data-field="${name}"]`);
  let id = -1, refreshed = 0;

  function close() {
    id = -1;
    panel.hidden = true;
  }
  field('close').addEventListener('click', close);

  function fill() {
    const citizen = readCitizen(core, id);
    if (!citizen) {
      close();
      return false;
    }
    field('name').textContent = citizen.Title;
    field('status').textContent = citizen.Status;
    field('home').textContent = citizen.Home;
    field('household').textContent = citizen.Household;
    field('happiness').textContent = citizen.Happiness.replace('Happiness · ', '');
    field('meter').value = Number(/\d+/.exec(citizen.Happiness)?.[0] ?? 0);
    field('budget').textContent = citizen.Budget;
    field('faith').textContent = citizen.Faith;
    field('concerns-title').textContent = citizen.concerns.length ? 'Top concerns' : 'No major concerns';
    field('concerns').replaceChildren(...citizen.concerns.map(text => Object.assign(document.createElement('li'), { textContent: text })));
    panel.hidden = false;
    return true;
  }

  return {
    get id() { return id; },
    get isOpen() { return id >= 0; },
    close,
    // Open on the walker under client (x, y), if there is one.
    pick(x, y) {
      const rect = canvas.getBoundingClientRect();
      const found = pickCitizen(core, x - rect.left, y - rect.top, rect.width, rect.height, camera());
      if (found < 0) return false;
      id = found;
      refreshed = performance.now();
      return fill();
    },
    // Re-read once a second while open; closes when the citizen is gone.
    update(now = performance.now()) {
      if (id < 0 || now - refreshed < 1000) return;
      refreshed = now;
      fill();
    },
  };
}
