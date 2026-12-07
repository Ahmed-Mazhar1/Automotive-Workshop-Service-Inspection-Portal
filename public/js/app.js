/* AutoCare Workshop — Service & Inspection Portal
   Vanilla ES module. Sections: config · utils · api · toasts · state · auth · catalog · booking · dashboard · router · init */

/* ============================== CONFIG ============================== */
const API = {
  services: '/api/services',
  me: '/api/auth/me',
  login: '/api/auth/login',
  logout: '/api/auth/logout',
  bookings: '/api/bookings',
};

const STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'];
const STATUS_LABEL = { pending: 'Pending', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
const STATUS_BADGE = { pending: 'badge--amber', in_progress: '', completed: 'badge--green', cancelled: 'badge--red' };
const STEPS = ['pending', 'in_progress', 'completed'];
const VIEWS = ['view-services', 'view-book', 'view-dashboard'];
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

/* Request body for POST /api/bookings. If your backend names a field differently, change it here only. */
const buildBookingPayload = (v) => ({
  service_id: v.serviceId,
  scheduled_at: v.scheduledAt,
  vehicle: v.vehicle,
  vin: v.vin,
  mileage: v.mileage,
  notes: v.notes,
});

/* Maps a booking row from the API (several common field names are accepted) to one shape for the UI. */
const normalizeBooking = (b) => {
  const svc = state.services.find((s) => String(s.id) === String(b.service_id ?? b.service?.id));
  return {
    id: b.id,
    serviceName: b.service_name ?? b.service?.name ?? svc?.name ?? 'Service',
    scheduledAt: b.scheduled_at ?? b.appointment_at ?? b.appointment_date ?? b.preferred_datetime ?? b.date ?? null,
    vehicle: b.vehicle ?? b.vehicle_make_model ?? b.vehicle_model ?? b.car ?? '',
    vin: b.vin ?? '',
    mileage: b.mileage ?? b.mileage_km ?? b.odometer ?? null,
    notes: b.notes ?? b.symptoms ?? b.customer_notes ?? '',
    status: STATUSES.includes(b.status) ? b.status : 'pending',
    inspection: b.inspection_notes ?? b.inspection_report ?? b.findings ?? '',
    customer: b.customer_name ?? b.user_name ?? b.customer?.name ?? '',
    price: b.price_egp ?? svc?.price_egp ?? null,
    createdAt: b.created_at ?? null,
  };
};

/* ============================== UTILS ============================== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"'`]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch]));

const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const fmtNumber = (n) => Number(n).toLocaleString('en-US');
const fmtDate = (iso) => {
  if (!iso) return 'Not scheduled';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? escapeHtmlText(iso) : new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
};
const escapeHtmlText = (s) => String(s);

const toLocalInputValue = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const withTransition = (fn) => {
  if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(fn);
  else fn();
};

const categorize = (service) => {
  const text = `${service.name} ${service.description}`.toLowerCase();
  if (/(diagnos|scan|obd|fault|electrical|computer)/.test(text)) return 'Diagnostics';
  if (/(inspect|check-up|checkup|safety|pre-purchase|multi-point|report)/.test(text)) return 'Inspection';
  return 'Maintenance';
};

const serviceIcon = (service) => {
  const text = `${service.name} ${service.description}`.toLowerCase();
  if (/oil|lubric|fluid/.test(text)) return 'oil';
  if (/brake|rotor|pad/.test(text)) return 'brake';
  if (/diagnos|scan|obd/.test(text)) return 'scan';
  if (/inspect|check/.test(text)) return 'clipboard';
  if (/engine|spark|timing|belt/.test(text)) return 'engine';
  return 'wrench';
};

/* ============================== API ============================== */
class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data; }
}

async function api(url, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  let data = null;
  const text = await res.text();
  if (text) { try { data = JSON.parse(text); } catch { data = null; } }
  if (!res.ok) {
    const message = (data && (data.error || data.message)) || `Request failed (${res.status}).`;
    throw new ApiError(typeof message === 'string' ? message : 'Request failed.', res.status, data);
  }
  return data;
}

/* ============================== TOASTS ============================== */
function toast(title, message = '', type = 'info', timeout = 4500) {
  const host = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `
    <span class="toast__icon">${icon(type === 'success' ? 'check' : type === 'error' ? 'alert' : 'gauge')}</span>
    <div><div class="toast__title">${escapeHtml(title)}</div>${message ? `<div class="toast__msg">${escapeHtml(message)}</div>` : ''}</div>
    <button class="icon-btn" type="button" aria-label="Dismiss notification">${icon('x')}</button>`;
  const dismiss = () => {
    if (el.classList.contains('is-leaving')) return;
    el.classList.add('is-leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400);
  };
  $('button', el).addEventListener('click', dismiss);
  host.append(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  if (timeout) setTimeout(dismiss, timeout);
}

/* ============================== STATE ============================== */
const state = {
  user: null,
  services: [],
  servicesLoaded: false,
  bookings: [],
  bookingsLoaded: false,
  category: 'All',
  query: '',
  pendingView: null,
};

const isTech = () => state.user?.role === 'technician';

/* ============================== AUTH ============================== */
const modal = $('#login-modal');
const loginForm = $('#login-form');

function setUser(user) {
  state.user = user;
  const pill = $('#session-pill');
  const role = $('#session-role');
  pill.dataset.state = user ? user.role : 'guest';
  $('#session-name').textContent = user ? user.name || user.email : 'Guest';
  role.hidden = !user;
  role.textContent = user ? user.role : '';
  const btn = $('#auth-btn');
  btn.textContent = user ? 'Sign out' : 'Sign in';
  if (!user) { state.bookings = []; state.bookingsLoaded = false; }
  renderBookNotice();
}

const unwrapUser = (data) => {
  const u = data && (data.user || data);
  return u && (u.email || u.name) ? { ...u, role: u.role === 'technician' ? 'technician' : 'customer' } : null;
};

function openLogin(reason) {
  $('#login-reason').textContent = reason || 'Sign in to book services and read your inspection reports.';
  $('#login-error').textContent = '';
  if (!modal.open) modal.showModal();
  $('#l-email').focus();
}

function closeLogin() { if (modal.open) modal.close(); }

async function restoreSession() {
  try { setUser(unwrapUser(await api(API.me))); } catch { setUser(null); }
}

async function handleLogin(event) {
  event.preventDefault();
  const email = $('#l-email').value.trim();
  const password = $('#l-pass').value;
  const errorEl = $('#login-error');
  errorEl.textContent = '';
  if (!email || !password) { errorEl.textContent = 'Enter your email and password.'; return; }
  const btn = $('#login-submit');
  btn.classList.add('is-loading');
  try {
    const user = unwrapUser(await api(API.login, { method: 'POST', body: { email, password } }));
    if (!user) throw new ApiError('Sign in worked but no account details came back.', 500);
    setUser(user);
    closeLogin();
    loginForm.reset();
    toast(`Signed in as ${user.name || user.email}`, `Role: ${user.role}`, 'success');
    const next = state.pendingView;
    state.pendingView = null;
    if (next) navigate(next);
    else if (currentView() === 'view-dashboard') await loadBookings(true);
    else renderDashboard();
  } catch (err) {
    errorEl.textContent = err.status === 401 ? 'Email or password is incorrect.' : err.message;
  } finally {
    btn.classList.remove('is-loading');
  }
}

async function handleLogout() {
  try { await api(API.logout, { method: 'POST' }); } catch (err) { if (err.status !== 401) { toast('Sign out failed', err.message, 'error'); return; } }
  setUser(null);
  toast('Signed out', 'See you next visit.', 'info');
  renderDashboard();
  if (currentView() === 'view-dashboard') navigate('view-services');
}

function sessionExpired() {
  setUser(null);
  renderDashboard();
  openLogin('Your session ended. Sign in again to continue.');
}

/* ============================== CATALOG ============================== */
async function loadServices() {
  const grid = $('#service-grid');
  grid.innerHTML = '<div class="skeleton"></div>'.repeat(6);
  try {
    const data = await api(API.services);
    const list = Array.isArray(data) ? data : data?.services || [];
    state.services = list.map((s) => ({
      id: s.id,
      name: String(s.name ?? 'Service'),
      description: String(s.description ?? ''),
      price_egp: Number(s.price_egp ?? 0),
      duration_minutes: Number(s.duration_minutes ?? 0),
    })).map((s) => ({ ...s, category: categorize(s) }));
    state.servicesLoaded = true;
    $('#stat-services').textContent = state.services.length;
    populateServiceSelect();
    renderCatalog();
  } catch (err) {
    grid.innerHTML = `<div class="empty"><h3>The catalog did not load</h3><p>${escapeHtml(err.message)}</p><button class="btn btn--primary" type="button" id="retry-services">Try again</button></div>`;
    $('#retry-services').addEventListener('click', loadServices);
    toast('Could not load services', err.message, 'error');
  }
}

function renderCatalog() {
  const q = state.query.trim().toLowerCase();
  const items = state.services.filter((s) =>
    (state.category === 'All' || s.category === state.category) &&
    (!q || `${s.name} ${s.description} ${s.category}`.toLowerCase().includes(q)));

  $('#result-count').textContent = state.servicesLoaded
    ? `${items.length} ${items.length === 1 ? 'service' : 'services'}${state.category !== 'All' ? ` in ${state.category}` : ''}${q ? ` matching "${state.query.trim()}"` : ''}`
    : '';

  const grid = $('#service-grid');
  if (!items.length) {
    grid.innerHTML = `<div class="empty"><h3>No services match</h3><p>Try a shorter search or switch the category back to All.</p><button class="btn btn--ghost" type="button" id="clear-filters">Clear filters</button></div>`;
    $('#clear-filters').addEventListener('click', () => {
      state.query = ''; state.category = 'All'; $('#service-search').value = '';
      $$('.chip').forEach((c) => { const on = c.dataset.category === 'All'; c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', String(on)); });
      renderCatalog();
    });
    return;
  }

  grid.innerHTML = items.map((s) => `
    <article class="card svc">
      <div class="svc__top">
        <span class="svc__icon">${icon(serviceIcon(s))}</span>
        <span class="badge">${escapeHtml(s.category)}</span>
      </div>
      <h3>${escapeHtml(s.name)}</h3>
      <p class="svc__desc">${escapeHtml(s.description)}</p>
      <div class="svc__meta">
        <span class="svc__duration num">${icon('clock')}${escapeHtml(s.duration_minutes)} mins in bay</span>
        <span class="price num"><small>EGP</small>${escapeHtml(fmtNumber(s.price_egp))}</span>
      </div>
      <button class="btn btn--primary" type="button" data-book="${escapeHtml(s.id)}">Book this service</button>
    </article>`).join('');
}

/* ============================== BOOKING ============================== */
const form = $('#booking-form');
const fields = {
  service: $('#b-service'),
  datetime: $('#b-datetime'),
  vehicle: $('#b-vehicle'),
  vin: $('#b-vin'),
  mileage: $('#b-mileage'),
  notes: $('#b-notes'),
};

function populateServiceSelect(selectedId = fields.service.value) {
  fields.service.innerHTML = '<option value="">Select a service package</option>' +
    state.services.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} — EGP ${escapeHtml(fmtNumber(s.price_egp))}</option>`).join('');
  if (selectedId) fields.service.value = String(selectedId);
  updateServiceMeta();
}

function updateServiceMeta() {
  const s = state.services.find((x) => String(x.id) === fields.service.value);
  $('#b-service-meta').innerHTML = s
    ? `<span class="num">${escapeHtml(s.duration_minutes)} mins in bay · EGP ${escapeHtml(fmtNumber(s.price_egp))}</span>`
    : 'Choose a package to see its duration and price.';
}

function renderBookNotice() {
  const el = $('#book-notice');
  const submit = $('#book-submit');
  if (!state.user) {
    el.hidden = false;
    el.innerHTML = 'You can fill in the form now. We will ask you to sign in when you send it.';
    submit.disabled = false;
  } else if (isTech()) {
    el.hidden = false;
    el.textContent = 'Technician accounts review bookings in the Inspection Bay. Sign in as a customer to book a service.';
    submit.disabled = true;
  } else {
    el.hidden = true;
    submit.disabled = false;
  }
}

const validators = {
  service: (v) => (v ? '' : 'Choose a service package.'),
  datetime: (v) => {
    if (!v) return 'Pick a date and time.';
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return 'Enter a valid date and time.';
    return d.getTime() < Date.now() ? 'Choose a time in the future.' : '';
  },
  vehicle: (v) => (v.trim().length >= 3 ? '' : 'Enter the make, model and year, e.g. Toyota Corolla 2019.'),
  vin: (v) => {
    if (v.length !== 17) return `A VIN has 17 characters. You have entered ${v.length}.`;
    return VIN_PATTERN.test(v) ? '' : 'VINs use letters and digits only, and never I, O or Q.';
  },
  mileage: (v) => {
    if (v === '') return 'Enter the current mileage in km.';
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) return 'Mileage must be a whole number of 0 or more.';
    return n > 2000000 ? 'That mileage looks too high. Check the odometer.' : '';
  },
};

function showFieldState(key, message, touched = true) {
  const input = fields[key];
  const wrap = input.closest('.field');
  const err = $(`[data-error-for="${input.id}"]`);
  if (err) err.textContent = touched ? message : '';
  wrap.classList.toggle('is-invalid', touched && !!message);
  wrap.classList.toggle('is-valid', touched && !message && input.value !== '');
  input.setAttribute('aria-invalid', String(touched && !!message));
}

function validateField(key, touched = true) {
  const message = validators[key](fields[key].value);
  showFieldState(key, message, touched);
  return !message;
}

function updateVinCounter() {
  const len = fields.vin.value.length;
  const c = $('#vin-counter');
  c.textContent = `${len} / 17`;
  c.classList.toggle('is-complete', len === 17 && VIN_PATTERN.test(fields.vin.value));
}

function initBookingForm() {
  const refreshMin = () => { fields.datetime.min = toLocalInputValue(new Date()); };
  refreshMin();

  fields.vin.addEventListener('input', () => {
    const cleaned = fields.vin.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17);
    if (cleaned !== fields.vin.value) fields.vin.value = cleaned;
    updateVinCounter();
    if (fields.vin.dataset.touched) validateField('vin');
  });
  fields.vin.addEventListener('blur', () => { fields.vin.dataset.touched = '1'; validateField('vin'); });

  fields.notes.addEventListener('input', () => {
    const c = $('#notes-counter');
    c.textContent = `${fields.notes.value.length} / 1000`;
  });

  fields.service.addEventListener('change', () => { updateServiceMeta(); validateField('service'); });
  ['datetime', 'vehicle', 'mileage'].forEach((key) => {
    fields[key].addEventListener('blur', () => { fields[key].dataset.touched = '1'; validateField(key); });
    fields[key].addEventListener('input', () => { if (fields[key].dataset.touched) validateField(key); });
  });
  fields.datetime.addEventListener('focus', refreshMin);

  form.addEventListener('reset', () => {
    requestAnimationFrame(() => {
      Object.keys(validators).forEach((k) => { delete fields[k].dataset.touched; showFieldState(k, '', false); });
      updateVinCounter();
      $('#notes-counter').textContent = '0 / 1000';
      updateServiceMeta();
    });
  });

  form.addEventListener('submit', handleBookingSubmit);
}

async function handleBookingSubmit(event) {
  event.preventDefault();
  fields.datetime.min = toLocalInputValue(new Date());
  const results = Object.keys(validators).map((k) => [k, validateField(k)]);
  const firstBad = results.find(([, ok]) => !ok);
  if (firstBad) { fields[firstBad[0]].focus(); toast('Check the highlighted fields', 'Some details are missing or invalid.', 'error'); return; }

  if (!state.user) { state.pendingView = null; openLogin('Sign in as a customer to send this booking. Your form details stay where they are.'); return; }
  if (isTech()) return;

  const payload = buildBookingPayload({
    serviceId: fields.service.value,
    scheduledAt: new Date(fields.datetime.value).toISOString(),
    vehicle: fields.vehicle.value.trim(),
    vin: fields.vin.value,
    mileage: Number(fields.mileage.value),
    notes: fields.notes.value.trim(),
  });

  const btn = $('#book-submit');
  btn.classList.add('is-loading');
  btn.disabled = true;
  try {
    await api(API.bookings, { method: 'POST', body: payload });
    toast('Appointment requested', 'Track it in your bookings.', 'success');
    form.reset();
    state.bookingsLoaded = false;
    navigate('view-dashboard');
  } catch (err) {
    if (err.status === 401) sessionExpired();
    else if (err.status === 422 || err.status === 400) toast('Booking was not accepted', err.message, 'error', 7000);
    else toast('Booking failed', err.message, 'error', 7000);
  } finally {
    btn.classList.remove('is-loading');
    btn.disabled = isTech();
  }
}

function startBooking(serviceId) {
  populateServiceSelect(serviceId);
  fields.service.value = String(serviceId);
  updateServiceMeta();
  showFieldState('service', '', false);
  navigate('view-book');
  const s = state.services.find((x) => String(x.id) === String(serviceId));
  if (s) toast('Package selected', s.name, 'info', 2500);
  requestAnimationFrame(() => fields.datetime.focus({ preventScroll: true }));
}

/* ============================== DASHBOARD ============================== */
async function loadBookings(force = false) {
  if (!state.user) { renderDashboard(); return; }
  if (state.bookingsLoaded && !force) { renderDashboard(); return; }
  $('#booking-list').innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const data = await api(API.bookings);
    const list = Array.isArray(data) ? data : data?.bookings || [];
    state.bookings = list.map(normalizeBooking).sort((a, b) => new Date(b.scheduledAt || 0) - new Date(a.scheduledAt || 0));
    state.bookingsLoaded = true;
    renderDashboard();
  } catch (err) {
    if (err.status === 401) { sessionExpired(); return; }
    $('#booking-list').innerHTML = `<div class="empty"><h3>Bookings did not load</h3><p>${escapeHtml(err.message)}</p><button class="btn btn--primary" type="button" id="retry-bookings">Try again</button></div>`;
    $('#retry-bookings').addEventListener('click', () => loadBookings(true));
  }
}

function updateKpis() {
  const counts = { total: state.bookings.length, pending: 0, in_progress: 0, completed: 0 };
  state.bookings.forEach((b) => { if (b.status in counts) counts[b.status] += 1; });
  $$('[data-kpi]').forEach((el) => { el.textContent = counts[el.dataset.kpi]; });
}

function progressTracker(status) {
  const idx = STEPS.indexOf(status);
  return `<ol class="steps" aria-label="Progress: ${escapeHtml(STATUS_LABEL[status])}">${STEPS.map((s, i) => {
    const cls = status === 'cancelled' ? '' : i < idx || status === 'completed' ? 'is-done' : i === idx ? 'is-current' : '';
    return `<li class="step ${cls}"${cls === 'is-current' ? ' aria-current="step"' : ''}><span class="step__dot">${icon('check')}</span>${escapeHtml(STATUS_LABEL[s])}</li>`;
  }).join('')}</ol>`;
}

function inspectionReport(b) {
  if (b.inspection && b.inspection.trim()) {
    return `<div class="report"><div class="report__head">${icon('clipboard')}Digital technician inspection report</div><p>${escapeHtml(b.inspection)}</p></div>`;
  }
  return `<div class="report report--pending"><div class="report__head">${icon('clipboard')}Inspection report</div><p>${b.status === 'cancelled' ? 'This booking was cancelled, so no report was written.' : 'The technician has not added findings yet. They appear here as soon as they are saved.'}</p></div>`;
}

function telemetry(b, showCustomer) {
  return `<dl class="telemetry">
    <div><dt>Vehicle</dt><dd class="plain">${escapeHtml(b.vehicle || 'Not provided')}</dd></div>
    <div><dt>VIN</dt><dd>${escapeHtml(b.vin || '—')}</dd></div>
    <div><dt>Odometer</dt><dd>${b.mileage == null || b.mileage === '' ? '—' : `${escapeHtml(fmtNumber(b.mileage))} km`}</dd></div>
    ${showCustomer ? `<div><dt>Customer</dt><dd class="plain">${escapeHtml(b.customer || 'Unknown')}</dd></div>` : ''}
    ${b.price != null ? `<div><dt>Package price</dt><dd>EGP ${escapeHtml(fmtNumber(b.price))}</dd></div>` : ''}
  </dl>`;
}

function bookingCard(b) {
  const tech = isTech();
  const notes = b.notes ? `<p class="hint"><strong>Reported symptoms:</strong> ${escapeHtml(b.notes)}</p>` : '';
  const techControls = `
    <div class="tech">
      <div class="field">
        <label for="status-${escapeHtml(b.id)}">Status</label>
        <select id="status-${escapeHtml(b.id)}" data-status-for="${escapeHtml(b.id)}">
          ${STATUSES.map((s) => `<option value="${s}"${s === b.status ? ' selected' : ''}>${escapeHtml(STATUS_LABEL[s])}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="notes-${escapeHtml(b.id)}">Inspection notes</label>
        <textarea id="notes-${escapeHtml(b.id)}" data-notes-for="${escapeHtml(b.id)}" rows="5" maxlength="4000" placeholder="List each checkpoint and finding, e.g. Front pads 3 mm — replace soon.">${escapeHtml(b.inspection)}</textarea>
      </div>
      <div class="tech__actions">
        <button class="btn btn--green" type="button" data-save="${escapeHtml(b.id)}">Save changes</button>
        <span class="hint">Customers see saved notes in their portal.</span>
      </div>
    </div>`;

  return `
    <article class="card bk${b.status === 'cancelled' ? ' bk--cancelled' : ''}" data-booking="${escapeHtml(b.id)}">
      <div class="bk__head">
        <div>
          <h3 class="bk__title">${escapeHtml(b.serviceName)}</h3>
          <p class="bk__sub num">${escapeHtml(fmtDate(b.scheduledAt))}</p>
        </div>
        <div>
          <span class="badge ${STATUS_BADGE[b.status]}" data-status-badge>${escapeHtml(STATUS_LABEL[b.status])}</span>
          <p class="bk__id">Booking #${escapeHtml(b.id)}</p>
        </div>
      </div>
      ${telemetry(b, tech)}
      ${notes}
      ${tech ? '' : progressTracker(b.status)}
      ${tech ? techControls : inspectionReport(b)}
    </article>`;
}

function renderDashboard() {
  const list = $('#booking-list');
  const title = $('#dash-title');
  const sub = $('#dash-sub');

  if (!state.user) {
    title.textContent = 'My bookings';
    sub.textContent = 'Sign in to follow your bookings and read inspection reports.';
    updateKpis();
    list.innerHTML = `<div class="empty"><h3>You are not signed in</h3><p>Your bookings and technician reports show up here after you sign in.</p><button class="btn btn--primary" type="button" id="empty-signin">Sign in</button></div>`;
    $('#empty-signin').addEventListener('click', () => openLogin());
    return;
  }

  title.textContent = isTech() ? 'Inspection Bay' : 'My bookings';
  sub.textContent = isTech()
    ? 'All workshop bookings. Update status and write inspection notes for each vehicle.'
    : 'Follow each visit from request to finished inspection.';
  updateKpis();

  if (!state.bookings.length) {
    list.innerHTML = isTech()
      ? `<div class="empty"><h3>The bay is clear</h3><p>No bookings have been made yet. New requests appear here.</p></div>`
      : `<div class="empty"><h3>No bookings yet</h3><p>Pick a service from the catalog and we will hold a slot for your car.</p><button class="btn btn--primary" type="button" id="empty-browse">Browse services</button></div>`;
    const browse = $('#empty-browse');
    if (browse) browse.addEventListener('click', () => navigate('view-services'));
    return;
  }
  list.innerHTML = state.bookings.map(bookingCard).join('');
}

async function saveBooking(id, btn) {
  const status = $(`[data-status-for="${CSS.escape(id)}"]`).value;
  const inspection = $(`[data-notes-for="${CSS.escape(id)}"]`).value.trim();
  btn.classList.add('is-loading');
  btn.disabled = true;
  try {
    const data = await api(`${API.bookings}/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status, inspection_notes: inspection } });
    const idx = state.bookings.findIndex((b) => String(b.id) === String(id));
    if (idx > -1) {
      const server = data && typeof data === 'object' ? normalizeBooking(data.booking || data) : null;
      const merged = { ...state.bookings[idx], status, inspection };
      if (server && server.id != null && (data.status || data.booking)) Object.assign(merged, { status: server.status, inspection: server.inspection || inspection });
      state.bookings[idx] = merged;
      const card = $(`[data-booking="${CSS.escape(id)}"]`);
      if (card) {
        const badge = $('[data-status-badge]', card);
        badge.textContent = STATUS_LABEL[merged.status];
        badge.className = `badge ${STATUS_BADGE[merged.status]}`;
        card.classList.toggle('bk--cancelled', merged.status === 'cancelled');
      }
    }
    updateKpis();
    toast('Booking updated', `#${id} is now ${STATUS_LABEL[status].toLowerCase()}.`, 'success');
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      toast('Not allowed', err.status === 401 ? 'Your session ended. Sign in again.' : 'Only technician accounts can change bookings.', 'error');
      if (err.status === 401) sessionExpired();
    } else toast('Could not save changes', err.message, 'error', 7000);
  } finally {
    btn.classList.remove('is-loading');
    btn.disabled = false;
  }
}

/* ============================== ROUTER ============================== */
const currentView = () => (VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'view-services');

function navigate(view) {
  if (location.hash.slice(1) === view) render();
  else location.hash = view;
}

function render() {
  const view = currentView();
  withTransition(() => {
    VIEWS.forEach((v) => { $(`#${v}`).hidden = v !== view; });
    $$('.tab').forEach((t) => {
      const active = t.dataset.view === view;
      t.classList.toggle('is-active', active);
      if (active) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
  if (view === 'view-dashboard') loadBookings(!state.bookingsLoaded);
  if (view === 'view-book') { renderBookNotice(); fields.datetime.min = toLocalInputValue(new Date()); }
}

/* ============================== INIT ============================== */
function bindEvents() {
  $('#auth-btn').addEventListener('click', () => (state.user ? handleLogout() : openLogin()));
  loginForm.addEventListener('submit', handleLogin);
  $('#login-close').addEventListener('click', closeLogin);
  $('#login-cancel').addEventListener('click', closeLogin);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeLogin(); });
  $$('[data-demo-email]').forEach((btn) => btn.addEventListener('click', () => {
    $('#l-email').value = btn.dataset.demoEmail;
    $('#l-pass').value = btn.dataset.demoPass;
    $('#login-error').textContent = '';
    $('#login-submit').focus();
  }));

  $('#service-search').addEventListener('input', (e) => { state.query = e.target.value; renderCatalog(); });
  $('#category-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.category = chip.dataset.category;
    $$('.chip').forEach((c) => { const on = c === chip; c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', String(on)); });
    renderCatalog();
  });
  $('#service-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-book]');
    if (btn) startBooking(btn.dataset.book);
  });
  $('#booking-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-save]');
    if (btn) saveBooking(btn.dataset.save, btn);
  });

  window.addEventListener('hashchange', render);
}

async function init() {
  bindEvents();
  initBookingForm();
  updateVinCounter();
  renderBookNotice();
  render();
  await Promise.all([restoreSession(), loadServices()]);
  if (currentView() === 'view-dashboard') loadBookings(true);
}

init();
