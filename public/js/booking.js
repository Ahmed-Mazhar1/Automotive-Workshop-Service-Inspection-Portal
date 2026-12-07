import { api } from './api.js';
import { state } from './state.js';
import { $, esc, options, say } from './util.js';

const BRANDS = ['Toyota', 'Hyundai', 'Kia', 'Nissan', 'Chevrolet', 'Renault', 'MG', 'BMW', 'Mercedes', 'Chery'];
export const form = $('#booking');
export const field = (name) => form.elements[name];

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

export function serviceChanged() {
  const service = state.services.find((s) => String(s.id) === field('service_id').value);
  const oil = /oil change/i.test(service?.name ?? '');
  form.querySelectorAll('.oil').forEach((el) => (el.hidden = !oil));
  return loadSlots();
}

function clearErrors() {
  form.querySelectorAll('.error').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
}

export function initBooking(onBooked) {
  field('car_brand').innerHTML = options('Choose a brand', BRANDS);
  field('slot_date').min = new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Cairo' });
  field('service_id').addEventListener('change', () => serviceChanged().catch((err) => say(err.message)));
  field('slot_date').addEventListener('change', () => loadSlots().catch((err) => say(err.message)));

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
    await onBooked(booking);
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
}
