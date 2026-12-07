import { api } from './api.js';
import { $, esc, egp, say } from './util.js';

let latest = 0;

// Asks the server for the services that match the current filters
export async function loadResults() {
  const query = new URLSearchParams();
  for (const key of ['q', 'category', 'tier']) {
    const value = $('#' + key).value.trim();
    if (value) query.set(key, value);
  }
  const request = ++latest;
  const list = await api(`/api/services?${query}`);
  if (request === latest) renderServices(list); // ignore out-of-date replies
}

function renderServices(list) {
  $('#service-list').innerHTML = list.map((s) => `
    <li><h3>${esc(s.name)}</h3><span>${esc(s.category)}, ${esc(s.tier)} tier</span>
      <p>${esc(s.description)}</p><span class="price">${egp(s.price_egp)}</span>
      <button class="primary" data-action="choose" data-id="${s.id}">Choose a time</button></li>`).join('')
    || '<li>No services match. Clear the search or filters.</li>';
}

export function initFilters() {
  const reload = () => loadResults().catch((err) => say(err.message));
  $('#q').addEventListener('input', reload);
  $('#category').addEventListener('change', reload);
  $('#tier').addEventListener('change', reload);
}
