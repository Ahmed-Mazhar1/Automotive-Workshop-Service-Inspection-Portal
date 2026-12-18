import { api } from './api.js';
import { state } from './state.js';
import { $, esc, egp, options, say } from './util.js';
import { loadResults, initFilters } from './services.js';
import { renderJobs } from './jobs.js';
import { form, field, serviceChanged, initBooking } from './booking.js';

function render() {
  for (const id of ['services', 'book', 'jobs']) $('#' + id).hidden = id !== state.view;
  document.querySelectorAll('[data-view]').forEach((b) =>
    b.dataset.view === state.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const tech = state.user?.role === 'technician';
  document.body.classList.toggle('tech', tech);
  $('#jobs-tab').textContent = $('#jobs-title').textContent = tech ? 'Job list' : 'My bookings';
  $('#account').innerHTML = state.user
    ? `${esc(state.user.name)} <button data-action="logout">Sign out</button>`
    : '<button data-action="login">Sign in</button>';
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

document.addEventListener('click', async (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { view, action, id, next, filter } = button.dataset;
  const job = button.closest('.job');
  const url = `/api/bookings/${job?.dataset.id}`;
  if (filter) { state.filter = filter; return renderJobs(); }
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
    if (state.view !== 'book' || state.user.role === 'technician') await show('jobs');
  } catch (err) {
    $('#login-error').textContent = err.message;
  }
});
$('#close-login').addEventListener('click', () => $('#login').close());

const registerForm = $('#register-form');
$('#open-register').addEventListener('click', () => { $('#login').close(); $('#register').showModal(); });
$('#close-register').addEventListener('click', () => $('#register').close());
$('#back-to-login').addEventListener('click', () => { $('#register').close(); $('#login').showModal(); });

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  registerForm.querySelectorAll('.field-error').forEach((el) => el.remove());
  registerForm.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  $('#register-error').textContent = '';
  const { confirm, ...body } = Object.fromEntries(new FormData(registerForm));
  if (body.password !== confirm) {
    registerForm.elements.confirm.setAttribute('aria-invalid', 'true');
    $('#register-error').textContent = 'The two passwords do not match.';
    return registerForm.elements.confirm.focus();
  }
  try {
    state.user = (await api('/api/auth/register', 'POST', body)).user;
    registerForm.reset();
    $('#register').close();
    render();
    if (state.view !== 'book' || state.user.role === 'technician') await show('jobs');
    say(`Welcome, ${state.user.name}. Your account is ready.`);
  } catch (err) {
    for (const [name, text] of Object.entries(err.fields ?? {})) {
      const input = registerForm.elements[name];
      input?.setAttribute('aria-invalid', 'true');
      input?.insertAdjacentHTML('afterend', `<span class="error field-error">${esc(text)}</span>`);
    }
    $('#register-error').textContent = err.fields ? 'Check the highlighted fields.' : err.message;
    registerForm.querySelector('[aria-invalid]')?.focus();
  }
});
async function init() {
  initFilters();
  initBooking(async (booking) => {
    await show('jobs');
    say(`Booking confirmed. Your reference is ${booking.reference_code}.`);
  });
  render();
  state.user = await api('/api/auth/me').then((d) => d.user, () => null);
  render();
  state.services = await api('/api/services');
  $('#category').innerHTML = options('All categories', [...new Set(state.services.map((s) => s.category))]);
  $('#tier').innerHTML = options('All tiers', [...new Set(state.services.map((s) => s.tier))]);
  field('service_id').innerHTML = '<option value="">Choose a service</option>' +
    state.services.map((s) => `<option value="${s.id}">${esc(s.name)} (${egp(s.price_egp)})</option>`).join('');
  await loadResults();
  await serviceChanged();
}
init().catch((err) => say(err.message));
