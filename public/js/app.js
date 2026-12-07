const BRANDS = ['Toyota', 'Hyundai', 'Kia', 'Nissan', 'Chevrolet', 'Renault', 'MG', 'BMW', 'Mercedes', 'Chery'];
const STATUSES = ['Booked', 'In Progress', 'Completed'];
const state = { user: null, services: [], jobs: [], view: 'services' };
const $ = (s) => document.querySelector(s);
const form = $('#booking');
const field = (name) => form.elements[name];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const egp = (n) => `${Number(n).toLocaleString('en-EG')} EGP`;
const options = (first, list) => `<option value="">${first}</option>` + list.map((v) => `<option>${esc(v)}</option>`).join('');

async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error || 'Request failed.'), { status: res.status, fields: data?.fields });
  return data;
}

function say(text) {
  $('#message').textContent = text;
  $('#message').hidden = !text;
  if (text) $('#message').scrollIntoView({ block: 'nearest' });
}

function render() {
  for (const id of ['services', 'book', 'jobs']) $('#' + id).hidden = id !== state.view;
  document.querySelectorAll('[data-view]').forEach((b) =>
    b.dataset.view === state.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const tech = state.user?.role === 'technician';
  $('#jobs-tab').textContent = $('#jobs-title').textContent = tech ? 'Job list' : 'My bookings';
  $('#account').innerHTML = state.user
    ? `${esc(state.user.name)} <button data-action="logout">Sign out</button>`
    : '<button data-action="login">Sign in</button>';
}

function renderServices() {
  const q = $('#q').value.trim().toLowerCase();
  const list = state.services.filter((s) =>
    s.name.toLowerCase().includes(q) &&
    (!$('#category').value || s.category === $('#category').value) &&
    (!$('#tier').value || s.tier === $('#tier').value));
  $('#service-list').innerHTML = list.map((s) => `
    <li><h3>${esc(s.name)}</h3><span>${esc(s.category)}, ${esc(s.tier)} tier</span>
      <p>${esc(s.description)}</p><span class="price">${egp(s.price_egp)}</span>
      <button class="primary" data-action="choose" data-id="${s.id}">Choose a time</button></li>`).join('')
    || '<li>No services match. Clear the search or filters.</li>';
}

function renderJobs() {
  const tech = state.user.role === 'technician';
  $('#job-list').innerHTML = state.jobs.map((j) => {
    const step = STATUSES.indexOf(j.status);
    const next = STATUSES[step + 1];
    return `<article class="job" data-id="${j.id}">
      <h3>${esc(j.service_name)}: ${esc(j.car_brand)} ${esc(j.car_model)} ${j.car_year}</h3>
      <p>${esc(j.slot_date)} at ${esc(j.slot_time)}. Reference <strong>${esc(j.reference_code)}</strong></p>
      <ol class="track">${STATUSES.map((s, i) => `<li class="${i <= step ? 'done' : ''}" ${i === step ? 'aria-current="step"' : ''}>${s}</li>`).join('')}</ol>
      <p dir="auto">${esc(j.issue_description)}</p>
      ${tech ? `<p>Contact: ${esc(j.contact_mobile)}, ${esc(j.contact_email)}${j.mileage_km === null ? '' : `. Mileage ${j.mileage_km} km`}</p>` : ''}
      ${j.inspection_notes ? `<p dir="auto"><strong>Inspection notes:</strong> ${esc(j.inspection_notes)}</p>` : ''}
      <ul>${j.estimate_items.map((i) => `<li>${esc(i.description)}: ${egp(i.amount_egp)}</li>`).join('')}</ul>
      <p><strong>Estimate total: ${egp(j.estimate_total)}</strong></p>
      ${tech ? `
        <div class="row"><textarea aria-label="Inspection notes" maxlength="2000" dir="auto">${esc(j.inspection_notes)}</textarea><button data-action="notes">Save notes</button></div>
        ${j.status === 'Completed' ? '' : `<div class="row"><input class="desc" aria-label="Cost description" placeholder="Cost description" maxlength="200"><input class="amount" aria-label="Amount in EGP" placeholder="Amount (EGP)" type="number" inputmode="decimal" min="1"><button data-action="cost">Add cost</button></div>`}
        ${next ? `<div class="row"><button class="primary" data-action="status" data-next="${next}">Mark ${next}</button></div>` : ''}`
      : j.status === 'Booked' ? '<button data-action="cancel">Cancel booking</button>' : ''}
    </article>`;
  }).join('') || '<p>No bookings yet.</p>';
}

async function show(view) {
  say('');
  if (view === 'jobs' && !state.user) return $('#login').showModal();
  state.view = view;
  render();
  if (view === 'jobs') {
    $('#job-list').textContent = 'Loading…';
    state.jobs = await api('/api/bookings');
    renderJobs();
  }
}

async function loadSlots() {
  const id = field('service_id').value;
  const date = field('slot_date').value;
  const select = field('slot_time');
  if (!id || !date) return void (select.innerHTML = options('Choose a service and date', []));
  const slots = await api(`/api/slots?serviceId=${encodeURIComponent(id)}&date=${encodeURIComponent(date)}`);
  if (id !== field('service_id').value || date !== field('slot_date').value) return;
  select.innerHTML = `<option value="">${slots.length ? 'Choose a time' : 'No free times on this date'}</option>` +
    slots.map((s) => `<option value="${s.time}">${s.time} (${s.remaining} left)</option>`).join('');
}

function serviceChanged() {
  const service = state.services.find((s) => String(s.id) === field('service_id').value);
  const oil = /oil change/i.test(service?.name ?? '');
  form.querySelectorAll('.oil').forEach((el) => (el.hidden = !oil));
  return loadSlots();
}

function clearErrors() {
  form.querySelectorAll('.error').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors();
  if (!state.user) return $('#login').showModal();
  const body = Object.fromEntries(new FormData(form));
  for (const key of ['service_id', 'car_year', 'mileage_km']) body[key] = body[key] === '' ? null : Number(body[key]);
  const button = form.querySelector('.primary');
  button.disabled = true;
  try {
    const booking = await api('/api/bookings', 'POST', body);
    form.reset();
    await serviceChanged();
    await show('jobs');
    say(`Booking confirmed. Your reference is ${booking.reference_code}.`);
  } catch (err) {
    for (const [name, text] of Object.entries(err.fields ?? {})) {
      field(name)?.setAttribute('aria-invalid', 'true');
      field(name)?.insertAdjacentHTML('afterend', `<span class="error">${esc(text)}</span>`);
    }
    say(err.fields ? 'Check the highlighted fields.' : err.message);
    form.querySelector('[aria-invalid]')?.focus();
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('click', async (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { view, action, id, next } = button.dataset;
  const job = button.closest('.job');
  const url = `/api/bookings/${job?.dataset.id}`;
  try {
    if (view) await show(view);
    if (action === 'login') $('#login').showModal();
    if (action === 'logout') { await api('/api/auth/logout', 'POST'); state.user = null; state.jobs = []; $('#job-list').innerHTML = ''; form.reset(); await show('services'); }
    if (action === 'choose') { field('service_id').value = id; await show('book'); await serviceChanged(); }
    if (!job || !action) return;
    if (action === 'cancel') {
      // second press confirms
      if (!button.dataset.sure) { button.dataset.sure = '1'; button.textContent = 'Press again to cancel'; return; }
      await api(url, 'DELETE');
    }
    if (action === 'notes') await api(`${url}/notes`, 'PATCH', { inspection_notes: job.querySelector('textarea').value });
    if (action === 'cost') await api(`${url}/estimate-items`, 'POST', { description: job.querySelector('.desc').value, amount_egp: Number(job.querySelector('.amount').value) });
    if (action === 'status') await api(`${url}/status`, 'PATCH', { status: next });
    await show('jobs');
    say('Saved.');
  } catch (err) {
    say(err.message);
  }
});

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    state.user = (await api('/api/auth/login', 'POST', Object.fromEntries(new FormData(e.target)))).user;
    e.target.reset();
    $('#login-error').textContent = '';
    $('#login').close();
    render();
    if (state.view !== 'book') await show('jobs');
  } catch (err) {
    $('#login-error').textContent = err.message;
  }
});
$('#close-login').addEventListener('click', () => $('#login').close());
$('#q').addEventListener('input', renderServices);
$('#category').addEventListener('change', renderServices);
$('#tier').addEventListener('change', renderServices);
field('service_id').addEventListener('change', () => serviceChanged().catch((err) => say(err.message)));
field('slot_date').addEventListener('change', () => loadSlots().catch((err) => say(err.message)));

async function init() {
  field('car_brand').innerHTML = options('Choose a brand', BRANDS);
  field('slot_date').min = new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Cairo' });
  render();
  state.user = await api('/api/auth/me').then((d) => d.user, () => null);
  render();
  state.services = await api('/api/services');
  $('#category').innerHTML = options('All categories', [...new Set(state.services.map((s) => s.category))]);
  $('#tier').innerHTML = options('All tiers', [...new Set(state.services.map((s) => s.tier))]);
  field('service_id').innerHTML = '<option value="">Choose a service</option>' +
    state.services.map((s) => `<option value="${s.id}">${esc(s.name)} (${egp(s.price_egp)})</option>`).join('');
  renderServices();
  await serviceChanged();
}
init().catch((err) => say(err.message));
