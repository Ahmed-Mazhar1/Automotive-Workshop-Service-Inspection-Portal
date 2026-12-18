import { state } from './state.js';
import { $, esc, egp } from './util.js';

const STATUSES = ['Booked', 'In Progress', 'Completed'];

const FILTERS = [['active', 'Active'], ['completed', 'Completed'], ['all', 'All']];
const matches = (job, filter) => filter === 'all' || (filter === 'completed') === (job.status === 'Completed');

export function renderJobs() {
  const tech = state.user.role === 'technician';
  $('#job-filter').innerHTML = FILTERS.map(([key, label]) =>
    `<button data-filter="${key}" aria-pressed="${state.filter === key}">${label} (${state.jobs.filter((j) => matches(j, key)).length})</button>`).join('');
  $('#job-list').innerHTML = state.jobs.filter((j) => matches(j, state.filter)).map((j) => {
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
        ${j.status === 'Completed' ? '' : `<div class="row"><input class="desc" aria-label="Cost description" placeholder="Cost description" maxlength="200"><input class="amount" aria-label="Amount in EGP" placeholder="Amount (EGP)" inputmode="decimal"><button data-action="cost">Add cost</button></div>`}
        ${next ? `<div class="row"><button class="primary" data-action="status" data-next="${next}">Mark ${next}</button></div>` : ''}`
      : j.status === 'Booked' ? '<button data-action="cancel">Cancel booking</button>' : ''}
    </article>`;
  }).join('') || `<p>No ${state.filter === 'all' ? '' : state.filter + ' '}bookings.</p>`;
}

