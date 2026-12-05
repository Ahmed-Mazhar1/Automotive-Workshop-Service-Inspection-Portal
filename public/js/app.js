const state = {
  user: null,
  services: [],
  bookings: [],
};

// DOM References
const views = document.querySelectorAll('.view');
const navBtns = document.querySelectorAll('.nav-btn');
const toastEl = document.getElementById('toast');
const servicesGrid = document.getElementById('services-grid');
const serviceSelect = document.getElementById('service-select');
const serviceSearch = document.getElementById('service-search');
const bookingForm = document.getElementById('booking-form');
const bookingsList = document.getElementById('bookings-list');
const authControls = document.getElementById('auth-controls');
const loginModal = document.getElementById('login-modal');
const loginForm = document.getElementById('login-form');

function showToast(message, type = 'info') {
  toastEl.textContent = message;
  toastEl.className = `toast ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toastEl.classList.add('hidden'), 4000);
}

function switchView(viewName) {
  views.forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
  navBtns.forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  if (viewName === 'dashboard' && state.user) loadBookings();
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// 1. Services
async function loadServices() {
  try {
    const data = await api('/api/services');
    state.services = Array.isArray(data) ? data : data.services || [];
    renderServices(state.services);
    populateServiceSelect(state.services);
  } catch (err) {
    servicesGrid.innerHTML = `<p class="muted">Unable to load services: ${err.message}</p>`;
  }
}

function renderServices(list) {
  if (!list.length) {
    servicesGrid.innerHTML = '<p class="muted">No matching service packages found.</p>';
    return;
  }

  servicesGrid.innerHTML = list
    .map(
      (s) => `
      <article class="service-card">
        <div>
          <h3>${escapeHtml(s.name)}</h3>
          <p class="muted">${escapeHtml(s.description || '')}</p>
        </div>
        <div>
          <div class="service-meta">
            <span class="price-tag">${Number(s.price_egp ?? s.price ?? 0).toLocaleString()} EGP</span>
            <span class="duration-badge">${s.duration_minutes || 60} mins</span>
          </div>
          <button class="btn btn-primary full-width" style="margin-top:0.85rem" data-book-id="${s.id}">
            Book Package
          </button>
        </div>
      </article>`
    )
    .join('');

  servicesGrid.querySelectorAll('[data-book-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      serviceSelect.value = btn.dataset.bookId;
      switchView('book');
    });
  });
}

function populateServiceSelect(list) {
  serviceSelect.innerHTML =
    '<option value="">-- Select a service --</option>' +
    list
      .map(
        (s) =>
          `<option value="${s.id}">${escapeHtml(s.name)} — ${Number(s.price_egp ?? s.price ?? 0).toLocaleString()} EGP</option>`
      )
      .join('');
}

// 2. Auth Session
async function checkSession() {
  try {
    const data = await api('/api/auth/me');
    state.user = data.user || data;
  } catch {
    state.user = null;
  }
  renderAuthUI();
}

function renderAuthUI() {
  const dashTitle = document.getElementById('dashboard-title');
  const dashSub = document.getElementById('dashboard-subtitle');

  if (state.user) {
    authControls.innerHTML = `
      <span class="muted" style="font-size:0.85rem;margin-right:0.5rem">
        ${escapeHtml(state.user.name || state.user.email)} (${state.user.role})
      </span>
      <button class="btn btn-outline" id="logout-btn">Sign Out</button>
    `;
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    if (state.user.role === 'technician') {
      dashTitle.textContent = 'Technician Inspection Bay';
      dashSub.textContent = 'Update booking statuses and record vehicle inspection notes.';
    } else {
      dashTitle.textContent = 'My Bookings & Inspection Reports';
      dashSub.textContent = 'Track your vehicle service progress and technician findings.';
    }
  } else {
    authControls.innerHTML = `<button class="btn btn-outline" id="open-login-btn">Sign In</button>`;
    document.getElementById('open-login-btn').addEventListener('click', () => {
      loginModal.classList.remove('hidden');
    });
    dashTitle.textContent = 'Service & Inspection Portal';
    dashSub.textContent = 'Sign in to view your bookings or manage bay inspections.';
    bookingsList.innerHTML = '<div class="empty-state"><p>Please sign in to access your bookings.</p></div>';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    state.user = data.user || data;
    loginModal.classList.add('hidden');
    renderAuthUI();
    showToast(`Welcome back, ${state.user.name || state.user.email}!`, 'success');
    switchView('dashboard');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleLogout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } finally {
    state.user = null;
    renderAuthUI();
    showToast('Signed out.');
    switchView('services');
  }
}

// 3. Bookings & Technician Inspection Updates
async function handleBookingSubmit(e) {
  e.preventDefault();
  if (!state.user) {
    loginModal.classList.remove('hidden');
    showToast('Please sign in as a customer first.', 'error');
    return;
  }

  const formData = new FormData(bookingForm);
  const payload = Object.fromEntries(formData.entries());
  payload.service_id = Number(payload.service_id);
  payload.mileage = Number(payload.mileage);
  payload.vin = payload.vin.trim().toUpperCase();

  try {
    await api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    bookingForm.reset();
    showToast('Booking confirmed!', 'success');
    switchView('dashboard');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadBookings() {
  if (!state.user) return;
  try {
    const data = await api('/api/bookings');
    state.bookings = Array.isArray(data) ? data : data.bookings || [];
    renderBookings(state.bookings);
  } catch (err) {
    bookingsList.innerHTML = `<div class="empty-state"><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function renderBookings(list) {
  if (!list.length) {
    bookingsList.innerHTML = '<div class="empty-state"><p>No service bookings found yet.</p></div>';
    return;
  }

  const isTech = state.user?.role === 'technician';

  bookingsList.innerHTML = list
    .map((b) => {
      const status = b.status || 'pending';
      return `
      <article class="booking-card" data-booking-id="${b.id}">
        <div>
          <h3>${escapeHtml(b.service_name || `Service #${b.service_id}`)} — ${escapeHtml(b.vehicle_make)} ${escapeHtml(b.vehicle_model)}</h3>
          <p class="muted" style="font-size:0.88rem;margin:0.25rem 0">
            <strong>VIN:</strong> ${escapeHtml(b.vin)} &bull; <strong>Mileage:</strong> ${Number(b.mileage).toLocaleString()} km &bull; <strong>Date:</strong> ${escapeHtml(b.appointment_date)}
          </p>
          ${b.notes ? `<p style="font-size:0.9rem;margin-top:0.4rem"><strong>Customer Notes:</strong> ${escapeHtml(b.notes)}</p>` : ''}
          ${b.inspection_notes ? `<p style="font-size:0.9rem;margin-top:0.4rem;color:var(--success)"><strong>Inspection Report:</strong> ${escapeHtml(b.inspection_notes)}</p>` : ''}

          ${
            isTech
              ? `<div class="tech-controls">
                  <select class="status-select">
                    <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending</option>
                    <option value="in_progress" ${status === 'in_progress' ? 'selected' : ''}>In Progress</option>
                    <option value="completed" ${status === 'completed' ? 'selected' : ''}>Completed</option>
                    <option value="cancelled" ${status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                  </select>
                  <input type="text" class="inspection-input" style="flex:1;min-width:200px"
                    placeholder="Enter technician inspection findings..."
                    value="${escapeHtml(b.inspection_notes || '')}" />
                  <button class="btn btn-primary save-inspection-btn">Save Update</button>
                </div>`
              : ''
          }
        </div>
        <span class="status-badge status-${status}">${status.replace('_', ' ')}</span>
      </article>`;
    })
    .join('');

  if (isTech) {
    bookingsList.querySelectorAll('.save-inspection-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const card = btn.closest('.booking-card');
        const id = card.dataset.bookingId;
        const status = card.querySelector('.status-select').value;
        const inspection_notes = card.querySelector('.inspection-input').value.trim();

        try {
          await api(`/api/bookings/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status, inspection_notes }),
          });
          showToast(`Booking #${id} updated.`, 'success');
          loadBookings();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Event Listeners
navBtns.forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));

serviceSearch.addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  const filtered = state.services.filter(
    (s) => s.name.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q)
  );
  renderServices(filtered);
});

bookingForm.addEventListener('submit', handleBookingSubmit);
document.getElementById('refresh-bookings-btn').addEventListener('click', loadBookings);
document.getElementById('close-login-btn').addEventListener('click', () => loginModal.classList.add('hidden'));
loginForm.addEventListener('submit', handleLogin);

document.querySelectorAll('[data-demo]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const isTech = btn.dataset.demo === 'technician';
    document.getElementById('login-email').value = isTech ? 'tech@workshop.eg' : 'customer@workshop.eg';
    document.getElementById('login-password').value = isTech ? 'tech123' : 'customer123';
  });
});

// Init
loadServices();
checkSession();