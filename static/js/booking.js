import { api } from './api.js';
import {
  addDays, capitalize, escapeHtml, formatDateLong, formatTime, money,
  parseYmd, todayYmd, ymd,
} from './utils.js';

const els = {
  form: document.getElementById('booking-form'),
  alert: document.getElementById('booking-alert'),
  services: document.getElementById('booking-services'),
  date: document.getElementById('booking-date'),
  slots: document.getElementById('booking-slots'),
  name: document.getElementById('booking-name'),
  phone: document.getElementById('booking-phone'),
  email: document.getElementById('booking-email'),
  notes: document.getElementById('booking-notes'),
  summary: document.getElementById('booking-summary'),
  ideaHint: document.getElementById('booking-idea-hint'),
  submit: document.getElementById('booking-submit'),
  success: document.getElementById('booking-success'),
  footerName: document.getElementById('booking-footer-name'),
  footerContact: document.getElementById('booking-footer-contact'),
};

const state = {
  categories: [],
  services: [],
  salon: {},
  schedule: {},
  selectedServiceId: null,
  selectedDate: '',
  selectedSlot: null,
  availability: null,
};

let availabilityRequest = 0;

function selectedService() {
  return state.services.find((service) => service.id === state.selectedServiceId) || null;
}

function showAlert(message) {
  els.alert.textContent = message;
  els.alert.hidden = false;
}

function hideAlert() {
  els.alert.hidden = true;
  els.alert.textContent = '';
}

function updateSubmitState() {
  const hasService = Boolean(selectedService());
  const hasSlot = Boolean(state.selectedSlot);
  const validFields = els.form.checkValidity();
  els.submit.disabled = !(hasService && hasSlot && validFields);
}

function renderServices() {
  if (!state.services.length) {
    els.services.innerHTML = '<p class="booking-slots-empty">No hay servicios disponibles en este momento.</p>';
    return;
  }
  els.services.innerHTML = state.categories.map((category) => {
    const services = category.services || [];
    if (!services.length) return '';
    const cards = services.map((service) => {
      const checked = service.id === state.selectedServiceId;
      const description = service.description
        ? `<small>${escapeHtml(service.description)}</small>`
        : '';
      return `<label class="service-option ${checked ? 'selected' : ''}">
        <input type="radio" name="service" value="${service.id}" ${checked ? 'checked' : ''}>
        <span class="service-copy">
          <strong>${escapeHtml(service.name)}</strong>
          ${description}
        </span>
        <span class="service-meta">
          <span>${service.duration_minutes} min</span>
          <span class="price">${money(service.price)}</span>
          <span>IVA ${Number(service.vat_rate)}% incluido</span>
        </span>
      </label>`;
    }).join('');
    return `<div class="service-category">
      <h3>${escapeHtml(category.name)}</h3>
      <div class="booking-services">${cards}</div>
    </div>`;
  }).join('');
}

function renderSlotsMessage(message) {
  els.slots.innerHTML = `<p class="booking-slots-empty">${escapeHtml(message)}</p>`;
}

function renderSlots() {
  const data = state.availability;
  if (!data) {
    renderSlotsMessage('Elige un servicio y una fecha para ver los huecos disponibles.');
    return;
  }
  if (data.closed) {
    renderSlotsMessage(data.closed_reason || 'El salón está cerrado ese día.');
    return;
  }
  if (!data.slots || !data.slots.length) {
    renderSlotsMessage('No quedan huecos para este servicio ese día. Prueba otra fecha.');
    return;
  }
  els.slots.innerHTML = data.slots.map((slot) => (
    `<button type="button" class="slot" data-start="${escapeHtml(slot.start_at)}" data-time="${escapeHtml(slot.time)}">${escapeHtml(slot.time)}</button>`
  )).join('');
}

function renderSummary() {
  const service = selectedService();
  const slot = state.selectedSlot;
  if (!service || !slot || !state.selectedDate) {
    els.summary.hidden = true;
    els.summary.innerHTML = '';
    return;
  }
  const day = parseYmd(state.selectedDate);
  els.summary.innerHTML = `
    <h2 class="summary-title">Tu reserva</h2>
    <div class="summary-row"><span>Servicio</span><strong>${escapeHtml(service.name)}</strong></div>
    <div class="summary-row"><span>Fecha</span><strong>${escapeHtml(capitalize(formatDateLong(day)))}</strong></div>
    <div class="summary-row"><span>Hora</span><strong>${escapeHtml(slot.time)}</strong></div>
    <div class="summary-row"><span>Duración</span><strong>${service.duration_minutes} min</strong></div>
    <div class="summary-row total"><span>Precio</span><strong>${money(service.price)}</strong></div>
    <p class="summary-note">Precio con IVA incluido. La cita quedará pendiente de confirmación.</p>`;
  els.summary.hidden = false;
}

async function loadAvailability() {
  const service = selectedService();
  state.selectedDate = els.date.value;
  state.selectedSlot = null;
  renderSummary();
  updateSubmitState();
  if (!service) {
    state.availability = null;
    renderSlotsMessage('Primero elige un servicio.');
    return;
  }
  if (!state.selectedDate) {
    state.availability = null;
    renderSlotsMessage('Elige una fecha para ver los huecos disponibles.');
    return;
  }
  const requestId = ++availabilityRequest;
  renderSlotsMessage('Buscando huecos disponibles…');
  try {
    const response = await api.get(
      `/api/public/availability?service_id=${encodeURIComponent(service.id)}&date=${encodeURIComponent(state.selectedDate)}`
    );
    if (requestId !== availabilityRequest) return;
    state.availability = response.data;
    renderSlots();
  } catch (error) {
    if (requestId !== availabilityRequest) return;
    state.availability = null;
    els.slots.innerHTML = '';
    showAlert(error.message);
  } finally {
    if (requestId === availabilityRequest) updateSubmitState();
  }
}

function selectService(serviceId) {
  if (state.selectedServiceId === serviceId) return;
  state.selectedServiceId = serviceId;
  state.selectedSlot = null;
  state.availability = null;
  els.services.querySelectorAll('.service-option').forEach((option) => {
    const input = option.querySelector('input[name="service"]');
    option.classList.toggle('selected', Number(input.value) === serviceId);
  });
  els.date.disabled = false;
  hideAlert();
  loadAvailability();
}

function selectSlot(button) {
  state.selectedSlot = {
    start_at: button.dataset.start,
    time: button.dataset.time,
  };
  els.slots.querySelectorAll('.slot').forEach((slot) => {
    slot.classList.toggle('selected', slot === button);
  });
  hideAlert();
  renderSummary();
  updateSubmitState();
}

function updateSalon() {
  const name = state.salon.name || 'Paula Andrea Nails & Spa';
  els.footerName.textContent = name;
  const contact = [state.salon.address, state.salon.phone, state.salon.email].filter(Boolean);
  els.footerContact.textContent = contact.join(' · ');
}

function showSuccess(appointment) {
  const service = appointment.services && appointment.services[0];
  const serviceName = service?.name || selectedService()?.name || 'Servicio';
  const dayText = appointment.start_at
    ? capitalize(formatDateLong(parseYmd(String(appointment.start_at).slice(0, 10))))
    : capitalize(formatDateLong(parseYmd(state.selectedDate)));
  const phone = state.salon.phone;
  const contactLine = phone
    ? `<p class="booking-success-contact">¿Necesitas cambiar algo? Llámanos al <a href="tel:${escapeHtml(phone.replace(/[^\d+]/g, ''))}">${escapeHtml(phone)}</a>.</p>`
    : '';
  els.form.hidden = true;
  els.success.innerHTML = `
    <div class="success-mark" aria-hidden="true">✓</div>
    <p class="eyebrow">Reserva recibida</p>
    <h1>Gracias, ${escapeHtml(appointment.client_name || els.name.value.trim())}</h1>
    <p>Hemos recibido tu solicitud. Te contactaremos para confirmar la cita.</p>
    <div class="booking-success-details">
      <div class="summary-row"><span>Servicio</span><strong>${escapeHtml(serviceName)}</strong></div>
      <div class="summary-row"><span>Fecha</span><strong>${escapeHtml(dayText)}</strong></div>
      <div class="summary-row"><span>Hora</span><strong>${escapeHtml(formatTime(appointment.start_at))}</strong></div>
      <div class="summary-row"><span>Estado</span><strong>Pendiente de confirmar</strong></div>
      <div class="summary-row total"><span>Precio</span><strong>${money(appointment.total_price)}</strong></div>
    </div>
    <div class="summary-row"><span>Referencia</span><strong>#${appointment.id}</strong></div>
    ${contactLine}
    <button type="button" class="btn btn-ghost" id="booking-again">Hacer otra reserva</button>`;
  els.success.hidden = false;
  els.success.querySelector('#booking-again').addEventListener('click', () => window.location.reload());
  els.success.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function handleSubmit(event) {
  event.preventDefault();
  hideAlert();
  const service = selectedService();
  if (!service) {
    showAlert('Elige un servicio para continuar.');
    return;
  }
  if (!state.selectedSlot) {
    showAlert('Elige una hora disponible para continuar.');
    return;
  }
  if (!els.form.reportValidity()) return;

  const payload = {
    name: els.name.value.trim(),
    phone: els.phone.value.trim(),
    email: els.email.value.trim(),
    notes: els.notes.value.trim(),
    service_id: service.id,
    start_at: state.selectedSlot.start_at,
  };

  els.submit.disabled = true;
  els.submit.textContent = 'Enviando solicitud…';
  try {
    const response = await api.post('/api/public/appointments', payload);
    showSuccess(response.data);
  } catch (error) {
    showAlert(error.message);
    if (error.code === 'overlap') {
      state.selectedSlot = null;
      renderSummary();
      await loadAvailability();
    }
  } finally {
    if (!els.form.hidden) {
      els.submit.textContent = 'Confirmar reserva';
      updateSubmitState();
    }
  }
}

async function init() {
  els.date.min = todayYmd();
  els.date.max = ymd(addDays(new Date(), 90));
  els.date.value = todayYmd();

  const query = new URLSearchParams(window.location.search);
  const preselectedServiceId = Number(els.form.dataset.serviceId || query.get('service_id')) || null;
  const ideaTitle = String(els.form.dataset.ideaTitle || query.get('idea_title') || '').trim().slice(0, 150);
  if (ideaTitle) {
    if (!els.notes.value.trim()) {
      els.notes.value = `Referencia: idea «${ideaTitle}»`.slice(0, 800);
    }
    if (els.ideaHint) {
      els.ideaHint.textContent = `Inspiración seleccionada: ${ideaTitle}`;
      els.ideaHint.hidden = false;
    }
  }

  els.form.addEventListener('submit', handleSubmit);
  els.form.addEventListener('input', updateSubmitState);
  els.form.addEventListener('change', updateSubmitState);
  els.date.addEventListener('change', loadAvailability);
  els.services.addEventListener('change', (event) => {
    const input = event.target.closest('input[name="service"]');
    if (input) selectService(Number(input.value));
  });
  els.slots.addEventListener('click', (event) => {
    const button = event.target.closest('.slot');
    if (button) selectSlot(button);
  });

  try {
    const response = await api.get('/api/public/services');
    const data = response.data;
    state.categories = data.categories || [];
    state.services = data.services || [];
    state.salon = data.salon || {};
    state.schedule = data.schedule || {};
    updateSalon();
    renderServices();
    if (preselectedServiceId) {
      const input = els.services.querySelector(`input[name="service"][value="${preselectedServiceId}"]`);
      if (input) {
        input.checked = true;
        selectService(preselectedServiceId);
      }
    }
    if (!state.services.length) {
      showAlert('No hay servicios disponibles en este momento.');
    }
  } catch (error) {
    showAlert(error.message);
    els.services.innerHTML = '<p class="booking-slots-empty">No se pudieron cargar los servicios.</p>';
  }
  updateSubmitState();
}

init();
