// The City news panel: what needs attention now, and what changed. The game decides the problems
// (report.mjs); this file words the changes and draws the panel.

const signed = (value, mark = '') => `${value < 0 ? '−' : '+'}${mark}${Math.abs(value).toLocaleString()}`;
const people = value => `${signed(value)} ${Math.abs(value) === 1 ? 'person' : 'people'}`;

// The button's words: the worst problem that can't wait, or how many lesser ones there are.
export function newsLabel(items) {
  const urgent = items.filter(item => item.level >= 2);
  if (urgent.length) return urgent[0].title + (items.length > 1 ? ` · ${items.length - 1} more` : '');
  return items.length ? `City news · ${items.length}` : 'City news';
}

// Problems that are newly urgent since [before]: their titles without numbers, so a count that moves is not news.
const subject = item => item.title.replace(/[\d,]+/g, '#').replace(/\b(is|are|has|have)\b/g, '').replace(/s\b/g, '');
export function newlyUrgent(before, items) {
  const known = new Set(before.filter(item => item.level === 3).map(subject));
  return items.filter(item => item.level === 3 && !known.has(subject(item)));
}

// What moved from one reading of the city to the next: { residents, cash, housing, shops, work }.
export function dayChange(before, now) {
  const parts = [];
  if (now.residents !== before.residents) parts.push(people(now.residents - before.residents));
  if (now.cash !== before.cash) parts.push(signed(now.cash - before.cash, '$'));
  return parts.join(' · ') || 'No change';
}
// Demand meters that moved by a tenth or more over a month.
export function demandChange(before, now) {
  return [['Housing', 'housing'], ['Shop', 'shops'], ['Job', 'work']]
    .filter(([, key]) => Math.abs(now[key] - before[key]) >= 10)
    .map(([name, key]) => `${name} demand ${now[key] > before[key] ? 'rose' : 'fell'} from ${before[key]}% to ${now[key]}%.`);
}
export function peopleLine({ value, before, cause }) {
  return `${people(value)}${cause ? `: ${cause}` : ''}. The month before: ${signed(before)}.`;
}
export function moneyLine({ value, before, cause }) {
  return `${signed(value, '$')}. The month before: ${signed(before, '$')}.${cause ? ` Biggest change: ${cause}.` : ''}`;
}
// For the status line as a month ends.
export function monthLine({ people: moved, money }) {
  return [moved && people(moved.value), money && signed(money.value, '$')].filter(Boolean).join(' · ');
}

const levelNames = { 1: 'Note', 2: 'Soon', 3: 'Urgent' };

// [onGo] shows a problem's place; [onTool] also picks what fixes it. [toolName] is the tool's name, or '' when it can't be used.
export function createCityNews({ button, panel, onGo, onTool, onOpen, toolName }) {
  panel.innerHTML = `
    <div class="inspector-header"><h2>City news</h2><button type="button" data-news="close" aria-label="Close city news">×</button></div>
    <h3>Needs attention</h3><ol data-news="items"></ol><p data-news="clear">Nothing needs you right now.</p>
    <h3>What changed</h3><dl data-news="changes"></dl><ul data-news="events"></ul>`;
  const part = name => panel.querySelector(`[data-news="${name}"]`);
  let items = [], drawn = '';

  function close() {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  function open() {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    onOpen?.();
  }
  button.addEventListener('click', () => panel.hidden ? open() : close());
  part('close').addEventListener('click', () => { close(); button.focus({ preventScroll: true }); });

  function row(item) {
    const entry = document.createElement('li');
    entry.dataset.level = item.level;
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'news-go';
    const title = document.createElement('strong');
    title.textContent = item.title;
    const level = document.createElement('span');
    level.className = 'visually-hidden';
    level.textContent = `${levelNames[item.level]}: `;
    title.prepend(level);
    const detail = document.createElement('span');
    detail.textContent = item.detail;
    go.append(title, detail);
    go.addEventListener('click', () => onGo(item));
    entry.append(go);
    const name = item.tool > 0 ? toolName(item.tool) : '';
    if (name) {
      const fix = document.createElement('button');
      fix.type = 'button';
      fix.className = 'news-fix';
      fix.dataset.newsTool = item.tool;
      fix.textContent = name;
      fix.addEventListener('click', () => onTool(item));
      entry.append(fix);
    }
    return entry;
  }
  function term(name, text) {
    const label = document.createElement('dt'), value = document.createElement('dd');
    label.textContent = name;
    value.textContent = text;
    return [label, value];
  }

  return {
    open, close,
    get isOpen() { return !panel.hidden; },
    get items() { return items; },
    // [changes] are [name, text] pairs and [events] { lot, title }.
    update(next, changes, events) {
      items = next;
      const label = newsLabel(items);
      if (button.textContent !== label) button.textContent = label;
      button.dataset.level = items[0]?.level ?? 0;
      // Drawing the rows again would drop the focus, so do it only when they differ.
      const shown = JSON.stringify([items, changes, events]);
      if (shown === drawn) return;
      drawn = shown;
      const focused = [...panel.querySelectorAll('button')].indexOf(document.activeElement);
      part('items').replaceChildren(...items.map(row));
      part('clear').hidden = items.length > 0;
      part('changes').replaceChildren(...changes.flatMap(([name, text]) => term(name, text)));
      part('events').replaceChildren(...events.map(event => {
        const entry = document.createElement('li'), go = document.createElement('button');
        go.type = 'button';
        go.textContent = event.title;
        go.disabled = event.lot < 0;
        go.addEventListener('click', () => onGo({ lot: event.lot, layer: 0, tool: 0, tab: -1 }));
        entry.append(go);
        return entry;
      }));
      if (focused > 0) panel.querySelectorAll('button')[focused]?.focus({ preventScroll: true });
    },
  };
}
