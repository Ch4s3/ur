import { orderedUtilityAlerts, readUtility, readUtilityAlerts, utilityAlertPages, utilityService, utilityTime, visibleUtilityAlerts } from './utility-inspector-data.mjs';

// Ur.Hud.utility_inspector and utility_notices for the browser: a panel for the
// parcel clicked on a utility layer (what it receives, its network's totals, a
// jump to the bottleneck, a repair draft and the delivered-against-demand
// history) and the list of power, water and sewage outages.
const colours = { demand: '#e0a458', delivered: '#6fcfb0', axis: '#5f7882' };

function sparkline(canvas, points) {
  const ratio = window.devicePixelRatio || 1, width = 360, height = 56;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const draw = canvas.getContext('2d');
  draw.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw.clearRect(0, 0, width, height);
  if (!points.length) return;
  const top = Math.max(1, ...points.map(point => point.demand));
  const x = i => points.length === 1 ? width / 2 : 6 + i * (width - 12) / (points.length - 1);
  const y = value => height - 14 - (height - 22) * value / top;
  draw.strokeStyle = colours.axis;
  draw.beginPath(); draw.moveTo(6, height - 14); draw.lineTo(width - 6, height - 14); draw.stroke();
  for (const key of ['demand', 'delivered']) {
    draw.strokeStyle = draw.fillStyle = colours[key];
    draw.lineWidth = 2;
    draw.beginPath();
    points.forEach((point, i) => (i ? draw.lineTo(x(i), y(point[key])) : draw.moveTo(x(i), y(point[key]))));
    draw.stroke();
    points.forEach((point, i) => draw.fillRect(x(i) - 2, y(point[key]) - 2, 4, 4));
  }
  draw.fillStyle = '#9fb4bd';
  draw.font = '9px sans-serif';
  draw.textAlign = 'left';
  draw.fillText(utilityTime(points[0].stamp).split(' · ')[0], 6, height - 3);
  draw.textAlign = 'right';
  draw.fillText(utilityTime(points.at(-1).stamp).split(' · ')[0], width - 6, height - 3);
}

export function createUtilityInspector({ core, host, layer, onJump, onRepair, onAlert, onChange }) {
  const panel = document.createElement('aside');
  panel.id = 'utility-inspector';
  panel.setAttribute('aria-label', 'Utility inspector');
  panel.hidden = true;
  panel.innerHTML = `
    <div class="inspector-header"><div><h2 data-field="title"></h2><p data-field="reason"></p></div>
      <button type="button" data-field="close" aria-label="Close utility inspector">×</button></div>
    <p class="utility-network" data-field="network"></p>
    <div class="utility-actions"><button type="button" data-field="jump" hidden></button><button type="button" data-field="repair" hidden></button></div>
    <figure class="utility-history"><figcaption>Delivered <i style="--key:${colours.delivered}"></i> against demand <i style="--key:${colours.demand}"></i></figcaption>
      <canvas data-field="history" role="img" aria-label="Delivered against demand over the last day samples"></canvas></figure>`;
  const notices = document.createElement('aside');
  notices.id = 'utility-alerts';
  notices.setAttribute('aria-label', 'Utility alerts');
  notices.hidden = true;
  host.append(panel, notices);
  const field = name => panel.querySelector(`[data-field="${name}"]`);
  let lot = -1, current = null, page = 0;

  function close() {
    lot = -1;
    current = null;
    panel.hidden = true;
    onChange?.();
  }

  function fill() {
    current = readUtility(core, lot, layer());
    if (!current) {
      close();
      return false;
    }
    field('title').textContent = current.title;
    field('reason').textContent = current.reason;
    field('network').textContent = current.network;
    field('jump').hidden = !current.jumpLabel;
    field('jump').textContent = current.jumpLabel;
    field('repair').hidden = !current.repair;
    field('repair').textContent = current.repairLabel;
    panel.hidden = false;
    sparkline(field('history'), current.points);
    return true;
  }

  function renderAlerts() {
    const alerts = layer() && [1, 2, 31].includes(layer()) ? readUtilityAlerts(core) : [];
    notices.hidden = !alerts.length;
    if (!alerts.length) return;
    const pages = utilityAlertPages(alerts);
    page = ((page % pages) + pages) % pages;
    const header = document.createElement('div');
    header.className = 'utility-alerts-header';
    header.append(Object.assign(document.createElement('strong'), { textContent: 'Utility alerts' }));
    if (pages > 1) {
      const next = Object.assign(document.createElement('button'), { type: 'button', textContent: `${page + 1}/${pages}  Next` });
      next.addEventListener('click', () => { page++; renderAlerts(); });
      header.append(next);
    }
    notices.replaceChildren(header, ...visibleUtilityAlerts(layer(), alerts, page).map(alert => {
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.active = String(alert.resolved < 0);
      const service = utilityService(alert.layer);
      row.append(
        Object.assign(document.createElement('span'), {
          textContent: `${service} ${alert.resolved < 0 ? 'outage' : 'restored'} · ${alert.count} ${alert.count === 1 ? 'parcel' : 'parcels'}` }),
        Object.assign(document.createElement('small'), {
          textContent: alert.resolved < 0 ? `${utilityTime(alert.started)} · Click to inspect` : `${utilityTime(alert.started)} to ${utilityTime(alert.resolved)}` }));
      row.addEventListener('click', () => onAlert(alert));
      return row;
    }));
  }

  field('close').addEventListener('click', close);
  field('jump').addEventListener('click', () => { if (current?.jump >= 0) onJump(current.jump); });
  field('repair').addEventListener('click', () => { if (current?.repair) onRepair(current.repair); });

  return {
    get lot() { return lot; },
    get isOpen() { return lot >= 0; },
    close,
    // Inspect parcel `next` on the shown layer; false when the layer has nothing to say about it.
    open(next) {
      lot = next;
      const shown = fill();
      onChange?.();
      return shown;
    },
    // After an edit, a day, an undo or a layer change.
    refresh() {
      if (lot >= 0 && ![1, 2, 31].includes(layer())) close();
      else if (lot >= 0) fill();
      renderAlerts();
      onChange?.();
    },
    orderedAlerts: layerId => orderedUtilityAlerts(layerId, readUtilityAlerts(core)),
  };
}
