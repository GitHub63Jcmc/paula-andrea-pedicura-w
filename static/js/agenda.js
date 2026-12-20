import { api } from './api.js';
import { state, loadCatalog, loadClients } from './state.js';
import { openAppointmentInTpv } from './tpv.js';
import {
  STATUS, addDays, capitalize, confirmDialog, datetimeLocalValue, escapeHtml,
  formatDate, formatDateLong, formatDateTime, formatTime, minutesToTime, money,
  monthName, openModal, parseLocalInput, parseLocalDateTime, startOfWeek, toast,
  todayYmd, weekdayShort, whatsappUrl, ymd,
} from './utils.js';

const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 20 * 60 + 30;
const ROW_H = 36;
const MODE_KEY = 'pa-agenda-mode';

let bound = false;
let mode = localStorage.getItem(MODE_KEY) === 'week' ? 'week' : 'day';
let cursor = new Date();
let rangeData = null;

export function initAgenda() {
  if (bound) return;
  bound = true;

  document.querySelectorAll('#agenda-view-toggle button').forEach((button) => {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      localStorage.setItem(MODE_KEY, mode);
      document.querySelectorAll('#agenda-view-toggle button').forEach((item) => {
        item.classList.toggle('active', item.dataset.mode === mode);
      });
      renderAgenda();
    });
  });

  document.getElementById('agenda-prev').addEventListener('click', () => {
    cursor = addDays(cursor, mode === 'week' ? -7 : -1);
    renderAgenda();
  });
  document.getElementById('agenda-next').addEventListener('click', () => {
    cursor = addDays(cursor, mode === 'week' ? 7 : 1);
    renderAgenda();
  });
  document.getElementById('agenda-today').addEventListener('click', () => {
    cursor = new Date();
    renderAgenda();
  });
  document.getElementById('agenda-new').addEventListener('click', () => openAppointmentForm());

  document.getElementById('agenda-grid').addEventListener('click', (event) => {
    const block = event.target.closest('.appt');
    if (block) {
      openAppointmentDetail(Number(block.dataset.id));
      return;
    }
    const day = event.target.closest('.agenda-day');
    if (!day) return;
    const rect = day.getBoundingClientRect();
    const offset = event.clientY - rect.top;
    const raw = OPEN_MIN + (offset / ROW_H) * 30;
    const snapped = Math.min(CLOSE_MIN - 30, Math.max(OPEN_MIN, Math.round(raw / 15) * 15));
    openAppointmentForm(null, { date: day.dataset.date, time: minutesToTime(snapped) });
  });

  document.querySelectorAll('#agenda-view-toggle button').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === mode);
  });
}

export async function renderAgenda() {
  await Promise.all([loadCatalog(), loadClients()]);
  document.querySelectorAll('#agenda-view-toggle button').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === mode);
  });

  const days = mode === 'week'
    ? Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(cursor), index))
    : [new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate())];

  let payload;
  try {
    const response = await api.get(`/api/appointments?date=${ymd(cursor)}&view=${mode}`);
    payload = response.data;
  } catch (error) {
    toast(error.message, 'error');
    return;
  }
  rangeData = payload;

  document.getElementById('agenda-range-label').textContent = rangeLabel(days);
  const activeCount = payload.summary.active;
  document.getElementById('agenda-summary').innerHTML = `
    <span><strong>${activeCount}</strong> ${activeCount === 1 ? 'cita activa' : 'citas activas'}</span>
    <span>Estimado: <strong>${money(payload.summary.estimated_revenue)}</strong></span>`;

  paintGrid(days, payload.appointments);
}

function rangeLabel(days) {
  if (days.length === 1) return capitalize(formatDateLong(days[0]));
  const first = days[0];
  const last = days[days.length - 1];
  if (first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()) {
    return `${first.getDate()} – ${last.getDate()} de ${monthName(first)} de ${first.getFullYear()}`;
  }
  if (first.getFullYear() === last.getFullYear()) {
    return `${first.getDate()} ${monthName(first)} – ${last.getDate()} ${monthName(last)} de ${last.getFullYear()}`;
  }
  return `${formatDate(first)} – ${formatDate(last)}`;
}

function paintGrid(days, appointments) {
  const grid = document.getElementById('agenda-grid');
  const byDate = {};
  appointments.forEach((appointment) => {
    const key = String(appointment.start_at).slice(0, 10);
    (byDate[key] ||= []).push(appointment);
  });

  const today = todayYmd();
  let html = `<div class="agenda-inner" style="--days:${days.length}">`;
  html += '<div class="agenda-header"><div class="agenda-corner">Hora</div>';
  days.forEach((day) => {
    const key = ymd(day);
    html += `<div class="agenda-day-head ${key === today ? 'today' : ''}">
      <span>${weekdayShort(day)}</span><strong>${day.getDate()}</strong></div>`;
  });
  html += '</div><div class="agenda-body"><div class="agenda-gutter">';
  for (let minute = OPEN_MIN; minute < CLOSE_MIN; minute += 30) {
    html += `<div class="agenda-time">${minutesToTime(minute)}</div>`;
  }
  html += '</div>';

  days.forEach((day) => {
    const key = ymd(day);
    const items = (byDate[key] || []).map((appointment) => {
      const start = parseLocalDateTime(appointment.start_at);
      const end = parseLocalDateTime(appointment.end_at);
      let startMin = start.getHours() * 60 + start.getMinutes();
      let endMin = end.getHours() * 60 + end.getMinutes();
      if (endMin <= startMin) endMin = startMin + 30;
      startMin = Math.max(startMin, OPEN_MIN);
      endMin = Math.min(endMin, CLOSE_MIN);
      return { appointment, startMin, endMin };
    }).filter((item) => item.endMin > item.startMin);

    const laidOut = layoutColumns(items);
    html += `<div class="agenda-day" data-date="${key}">`;
    laidOut.forEach((item) => {
      const { appointment } = item;
      const top = ((item.startMin - OPEN_MIN) / 30) * ROW_H;
      const height = Math.max(20, ((item.endMin - item.startMin) / 30) * ROW_H - 2);
      const width = 100 / item.lanes;
      const left = item.lane * width;
      const serviceNames = (appointment.services || []).map((service) => service.name).join(' + ');
      const clientName = appointment.client_name || 'Cliente de paso';
      const isWeb = appointment.source === 'web';
      const originLabel = isWeb ? 'Web · ' : '';
      html += `<button type="button" class="appt appt-${appointment.status}${isWeb ? ' appt-web' : ''}"
        data-id="${appointment.id}"
        style="top:${top.toFixed(1)}px;height:${height.toFixed(1)}px;left:calc(${left.toFixed(3)}% + 2px);width:calc(${width.toFixed(3)}% - 4px)"
        title="${escapeHtml(`${clientName} · ${serviceNames}${isWeb ? ' · Reserva web pendiente de confirmar' : ''}`)}">
        <strong>${formatTime(appointment.start_at)} · ${escapeHtml(originLabel + clientName)}</strong>
        <span>${escapeHtml(serviceNames)}</span>
      </button>`;
    });
    html += '</div>';
  });

  html += '</div></div>';
  grid.innerHTML = html;
}

function layoutColumns(items) {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const result = [];
  let group = [];
  let groupEnd = -1;

  const flush = () => {
    if (!group.length) return;
    const laneEnds = [];
    group.forEach((item) => {
      let lane = laneEnds.findIndex((end) => end <= item.startMin);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.endMin);
      } else {
        laneEnds[lane] = item.endMin;
      }
      item.lane = lane;
    });
    const lanes = Math.max(1, laneEnds.length);
    group.forEach((item) => { item.lanes = lanes; });
    result.push(...group);
    group = [];
    groupEnd = -1;
  };

  sorted.forEach((item) => {
    if (group.length && item.startMin >= groupEnd) flush();
    group.push(item);
    groupEnd = Math.max(groupEnd, item.endMin);
  });
  flush();
  return result;
}

async function openAppointmentDetail(appointmentId) {
  let appointment;
  try {
    const response = await api.get(`/api/appointments/${appointmentId}`);
    appointment = response.data;
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  const client = appointment.client_id
    ? state.clients.find((item) => item.id === appointment.client_id)
    : null;
  const isWeb = appointment.source === 'web';
  const services = (appointment.services || []).map((service) => `
    <div class="top-service">
      <div>
        <strong>${escapeHtml(service.name)}</strong>
        <small> · ${service.duration_minutes} min${service.qty > 1 ? ` · x${service.qty}` : ''}</small>
      </div>
      <div>${money(Number(service.price) * Number(service.qty))}</div>
    </div>`).join('');

  const statusOptions = Object.entries(STATUS).map(([value, meta]) => (
    `<option value="${value}" ${appointment.status === value ? 'selected' : ''}>${meta.label}</option>`
  )).join('');

  const body = `
    <div class="appt-summary" style="margin-bottom:14px">
      <span><strong>${formatDate(appointment.start_at)}</strong></span>
      <span>${formatTime(appointment.start_at)} – ${formatTime(appointment.end_at)}</span>
      <span><strong>${money(appointment.total_price)}</strong></span>
      ${isWeb ? '<span class="badge badge-rose">Reserva web</span>' : ''}
    </div>
    <div class="appt-summary" style="margin-bottom:14px">
      <span><strong>Cliente:</strong> ${escapeHtml(appointment.client_name || 'Cliente de paso')}</span>
      <span><strong>Teléfono:</strong> ${escapeHtml(appointment.client_phone || '—')}</span>
    </div>
    ${isWeb ? '<div class="web-origin-note">Reserva recibida desde la web pública · <strong>pendiente de confirmar</strong>.</div>' : ''}
    ${client?.allergies ? `<div class="hint" style="margin:0 0 14px;color:var(--danger)"><strong>Alergias:</strong> ${escapeHtml(client.allergies)}</div>` : ''}
    <h3 style="font-size:17px;margin-bottom:8px">Servicios</h3>
    ${services || '<p class="hint">Sin servicios asociados.</p>'}
    <div class="form-grid" style="margin-top:18px">
      <label>Estado de la cita<select id="appt-detail-status">${statusOptions}</select></label>
      <div style="display:flex;align-items:flex-end">
        <span id="appt-detail-badge">${statusBadgeHtml(appointment.status)}</span>
      </div>
      ${appointment.notes ? `<div class="span-2">
        <div class="stat-label" style="margin-bottom:4px">Notas</div>
        <p class="hint">${escapeHtml(appointment.notes)}</p>
      </div>` : ''}
    </div>`;

  openModal({
    title: `Cita #${appointment.id}`,
    body,
    footer: `
      <button class="btn btn-danger btn-sm" type="button" id="appt-delete">Eliminar</button>
      <span class="spacer"></span>
      ${appointment.client_phone ? `<a class="btn btn-ghost" target="_blank" rel="noopener"
        href="${whatsappUrl(appointment.client_phone, `Hola ${appointment.client_name || ''}, te recordamos tu cita en Paula Andrea Nails & Spa el ${formatDate(appointment.start_at)} a las ${formatTime(appointment.start_at)}.`)}">WhatsApp</a>` : ''}
      <button class="btn btn-ghost" type="button" id="appt-edit">Editar</button>
      <button class="btn btn-primary" type="button" id="appt-charge">Cobrar cita</button>`,
    onMount(el, close) {
      const statusSelect = el.querySelector('#appt-detail-status');
      statusSelect.addEventListener('change', async () => {
        try {
          await api.patch(`/api/appointments/${appointment.id}/status`, { status: statusSelect.value });
          appointment.status = statusSelect.value;
          el.querySelector('#appt-detail-badge').innerHTML = statusBadgeHtml(appointment.status);
          await renderAgenda();
          toast('Estado actualizado.');
        } catch (error) {
          toast(error.message, 'error');
        }
      });

      el.querySelector('#appt-edit').addEventListener('click', () => {
        close();
        openAppointmentForm(appointment);
      });

      el.querySelector('#appt-charge').addEventListener('click', () => {
        close();
        openAppointmentInTpv(appointment);
      });

      el.querySelector('#appt-delete').addEventListener('click', async () => {
        const confirmed = await confirmDialog(
          '¿Eliminar esta cita de la agenda? Esta acción no se puede deshacer.',
          { title: 'Eliminar cita', confirmText: 'Eliminar', danger: true }
        );
        if (!confirmed) return;
        try {
          await api.del(`/api/appointments/${appointment.id}`);
          close();
          await renderAgenda();
          toast('Cita eliminada.');
        } catch (error) {
          toast(error.message, 'error');
        }
      });
    },
  });
}

function statusBadgeHtml(status) {
  const meta = STATUS[status] || { label: status, className: 'badge-gray' };
  return `<span class="badge ${meta.className}">${meta.label}</span>`;
}

function defaultStartValue() {
  if (ymd(cursor) !== todayYmd()) return `${ymd(cursor)}T10:00`;
  const now = new Date();
  let minutes = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15;
  if (minutes < OPEN_MIN || minutes > CLOSE_MIN - 30) minutes = 10 * 60;
  return `${ymd(cursor)}T${minutesToTime(minutes)}`;
}

export async function openAppointmentForm(appointment = null, preset = null) {
  await Promise.all([loadCatalog(), loadClients(true)]);
  const isEdit = Boolean(appointment);

  const selectedIds = new Set(
    (appointment?.services || []).map((service) => Number(service.service_id)).filter(Boolean)
  );

  let startValue;
  if (appointment) startValue = String(appointment.start_at).slice(0, 16).replace(' ', 'T');
  else if (preset?.date && preset?.time) startValue = `${preset.date}T${preset.time}`;
  else startValue = defaultStartValue();

  const clientOptions = [
    '<option value="">Cliente de paso / sin ficha</option>',
    ...state.clients.map((client) => (
      `<option value="${client.id}" ${appointment?.client_id === client.id ? 'selected' : ''}>${escapeHtml(client.name)}${client.phone ? ` · ${escapeHtml(client.phone)}` : ''}</option>`
    )),
  ].join('');

  const statusOptions = Object.entries(STATUS).map(([value, meta]) => (
    `<option value="${value}" ${(appointment?.status || 'pendiente') === value ? 'selected' : ''}>${meta.label}</option>`
  )).join('');

  const services = state.services
    .filter((service) => service.active === 1 || selectedIds.has(service.id))
    .sort((a, b) => a.category_id - b.category_id || a.name.localeCompare(b.name));

  const groups = state.categories.map((category) => {
    const rows = services.filter((service) => service.category_id === category.id);
    if (!rows.length) return '';
    return `<div class="picker-group-title">${escapeHtml(category.name)}</div>` + rows.map((service) => `
      <label class="pick-row">
        <input type="checkbox" name="service" value="${service.id}"
          data-duration="${service.duration_minutes}" data-price="${Number(service.price)}"
          ${selectedIds.has(service.id) ? 'checked' : ''}>
        <span class="pick-name">${escapeHtml(service.name)}${service.active === 0 ? ' <span class="badge badge-gray">inactivo</span>' : ''}</span>
        <span class="pick-meta">${service.duration_minutes} min · ${money(service.price)}</span>
      </label>`).join('');
  }).join('');

  const body = `
    <form id="appt-form" class="form-grid">
      <div class="span-2 ticket-client">
        <div class="input-row" style="align-items:flex-end">
          <label style="flex:1">Cliente
            <select name="client_id" id="appt-client">${clientOptions}</select>
          </label>
          <button class="btn btn-ghost btn-sm" type="button" id="appt-toggle-client">+ Cliente nuevo</button>
        </div>
        <div id="appt-quick-client" class="form-grid" hidden style="margin-top:10px">
          <label>Nombre del cliente
            <input name="new_client_name" type="text" maxlength="120" placeholder="Nombre y apellidos">
          </label>
          <label>Teléfono
            <input name="new_client_phone" type="tel" maxlength="30" placeholder="600 000 000">
          </label>
        </div>
      </div>
      <label>Inicio de la cita
        <input type="datetime-local" id="appt-start" name="start_at" required value="${startValue}">
      </label>
      <label>Estado
        <select name="status">${statusOptions}</select>
      </label>
      <div class="span-2">
        <div class="label" style="margin-bottom:6px">Servicios reservados</div>
        <div class="picker">${groups}</div>
      </div>
      <div class="span-2 appt-summary" id="appt-summary"></div>
      <label class="span-2">Notas de la cita
        <textarea name="notes" rows="2" maxlength="800" placeholder="Preferencias, avisos, quién atiende…">${escapeHtml(appointment?.notes || '')}</textarea>
      </label>
    </form>`;

  openModal({
    title: isEdit ? `Editar cita #${appointment.id}` : 'Nueva cita',
    body,
    wide: true,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="appt-save">${isEdit ? 'Guardar cambios' : 'Crear cita'}</button>`,
    onMount(el, close) {
      const form = el.querySelector('#appt-form');
      const summary = el.querySelector('#appt-summary');
      const quickBlock = el.querySelector('#appt-quick-client');

      el.querySelector('#appt-toggle-client').addEventListener('click', () => {
        quickBlock.hidden = !quickBlock.hidden;
        if (!quickBlock.hidden) quickBlock.querySelector('input').focus();
      });
      if (!state.clients.length) {
        quickBlock.hidden = false;
      }

      const updateSummary = () => {
        const checked = [...form.querySelectorAll('input[name="service"]:checked')];
        const duration = checked.reduce((total, input) => total + Number(input.dataset.duration), 0);
        const price = checked.reduce((total, input) => total + Number(input.dataset.price), 0);
        const startValueInput = form.querySelector('#appt-start').value;
        let endLabel = '—';
        if (startValueInput && duration) {
          const startDate = parseLocalInput(startValueInput);
          const endDate = new Date(startDate.getTime() + duration * 60000);
          endLabel = `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`;
        }
        summary.innerHTML = `
          <span>Servicios: <strong>${checked.length}</strong></span>
          <span>Duración: <strong>${duration} min</strong></span>
          <span>Fin estimado: <strong>${endLabel}</strong></span>
          <span>Total: <strong>${money(price)}</strong></span>`;
      };

      form.addEventListener('change', updateSummary);
      form.addEventListener('input', updateSummary);
      updateSummary();

      el.querySelector('#appt-save').addEventListener('click', async () => {
        if (!form.reportValidity()) return;
        const formData = new FormData(form);
        const serviceIds = [...form.querySelectorAll('input[name="service"]:checked')]
          .map((input) => Number(input.value));
        if (!serviceIds.length) {
          toast('Selecciona al menos un servicio.', 'error');
          return;
        }

        const button = el.querySelector('#appt-save');
        button.disabled = true;
        try {
          let clientId = formData.get('client_id') ? Number(formData.get('client_id')) : null;
          const newName = String(formData.get('new_client_name') || '').trim();
          const newPhone = String(formData.get('new_client_phone') || '').trim();

          if (!clientId && (newName || newPhone)) {
            if (!newName || !newPhone) {
              throw new Error('Para crear el cliente indica nombre y teléfono.');
            }
            const created = await api.post('/api/clients', { name: newName, phone: newPhone });
            clientId = created.data.id;
            await loadClients(true);
            document.dispatchEvent(new CustomEvent('clients:updated'));
          }

          const payload = {
            client_id: clientId,
            start_at: formData.get('start_at'),
            service_ids: serviceIds,
            status: formData.get('status'),
            notes: String(formData.get('notes') || '').trim(),
            force: false,
          };

          const save = async () => (isEdit
            ? api.put(`/api/appointments/${appointment.id}`, payload)
            : api.post('/api/appointments', payload));

          let response;
          try {
            response = await save();
          } catch (error) {
            if (error.code === 'overlap') {
              const proceed = await confirmDialog(error.message, {
                title: 'Horario ocupado',
                confirmText: 'Guardar de todos modos',
              });
              if (!proceed) {
                button.disabled = false;
                return;
              }
              payload.force = true;
              response = await save();
            } else {
              throw error;
            }
          }

          close();
          await renderAgenda();
          document.dispatchEvent(new CustomEvent('appointments:updated'));
          toast(isEdit ? 'Cita actualizada.' : `Cita creada a las ${formatTime(response.data.start_at)}.`);
        } catch (error) {
          toast(error.message, 'error');
          button.disabled = false;
        }
      });
    },
  });
}
