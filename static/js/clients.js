import { api } from './api.js';
import { state, loadClients, refreshClients } from './state.js';
import {
  debounce, escapeHtml, formatDate, formatDateTime, money, openModal,
  statusBadge, toast, confirmDialog, whatsappUrl,
} from './utils.js';

let bound = false;
let searchTerm = '';

export function initClients() {
  if (bound) return;
  bound = true;
  document.getElementById('client-new').addEventListener('click', () => openClientForm());
  document.getElementById('client-search').addEventListener('input', debounce((event) => {
    searchTerm = event.target.value.trim().toLowerCase();
    paintClients();
  }, 150));
}

export async function renderClients() {
  await loadClients(true);
  paintClients();
}

function paintClients() {
  const tbody = document.querySelector('#clients-table tbody');
  const empty = document.getElementById('clients-empty');

  const visible = state.clients.filter((client) => {
    if (!searchTerm) return true;
    return `${client.name} ${client.phone} ${client.email || ''}`.toLowerCase().includes(searchTerm);
  });

  empty.hidden = visible.length > 0;
  empty.textContent = state.clients.length
    ? 'Ningún cliente coincide con la búsqueda.'
    : 'Todavía no hay clientes. Crea la primera ficha.';

  tbody.innerHTML = visible.map((client) => {
    const observations = [client.allergies, client.notes].filter(Boolean).join(' · ');
    return `
      <tr>
        <td>
          <div class="cell-main">${escapeHtml(client.name)}</div>
          ${client.email ? `<div class="cell-sub">${escapeHtml(client.email)}</div>` : ''}
        </td>
        <td>
          <div>${escapeHtml(client.phone)}</div>
          <a class="badge badge-green" style="margin-top:4px" href="${whatsappUrl(client.phone, `Hola ${client.name}, te escribimos de Paula Andrea Nails & Spa.`)}" target="_blank" rel="noopener">WhatsApp</a>
        </td>
        <td class="cell-notes">${observations ? escapeHtml(observations) : '<span class="muted">—</span>'}</td>
        <td class="num">${Number(client.visit_count) || 0}</td>
        <td class="num">${money(client.total_spent)}</td>
        <td>${client.last_visit ? formatDate(client.last_visit) : '<span class="muted">—</span>'}</td>
        <td class="actions">
          <div class="row-actions">
            <button class="link-btn" data-view="${client.id}">Ver ficha</button>
            <button class="link-btn" data-edit="${client.id}">Editar</button>
            <button class="link-btn danger" data-delete="${client.id}">Eliminar</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  tbody.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => openClientDetail(Number(button.dataset.view)));
  });
  tbody.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const client = state.clients.find((item) => item.id === Number(button.dataset.edit));
      if (client) openClientForm(client);
    });
  });
  tbody.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', () => deleteClient(Number(button.dataset.delete)));
  });
}

export function openClientForm(client = null, onSaved = null) {
  const isEdit = Boolean(client);
  const body = `
    <form id="client-form" class="form-grid">
      <label class="span-2">Nombre y apellidos
        <input name="name" type="text" maxlength="120" required value="${escapeHtml(client?.name || '')}" placeholder="Ej. María García">
      </label>
      <label>Teléfono
        <input name="phone" type="tel" maxlength="30" required value="${escapeHtml(client?.phone || '')}" placeholder="600 000 000">
      </label>
      <label>Email (opcional)
        <input name="email" type="email" maxlength="160" value="${escapeHtml(client?.email || '')}" placeholder="cliente@email.com">
      </label>
      <label class="span-2">Alergias / sensibilidad
        <textarea name="allergies" rows="2" maxlength="500" placeholder="Ej. sensibilidad a la acetona, uña fina…">${escapeHtml(client?.allergies || '')}</textarea>
      </label>
      <label class="span-2">Observaciones
        <textarea name="notes" rows="2" maxlength="800" placeholder="Preferencias, historial, color habitual…">${escapeHtml(client?.notes || '')}</textarea>
      </label>
    </form>`;

  openModal({
    title: isEdit ? 'Editar cliente' : 'Nuevo cliente',
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="client-save">Guardar ficha</button>`,
    onMount(el, close) {
      el.querySelector('#client-save').addEventListener('click', async () => {
        const form = el.querySelector('#client-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const payload = {
          name: String(data.get('name') || '').trim(),
          phone: String(data.get('phone') || '').trim(),
          email: String(data.get('email') || '').trim(),
          allergies: String(data.get('allergies') || '').trim(),
          notes: String(data.get('notes') || '').trim(),
        };
        const button = el.querySelector('#client-save');
        button.disabled = true;
        try {
          const response = isEdit
            ? await api.put(`/api/clients/${client.id}`, payload)
            : await api.post('/api/clients', payload);
          await refreshClients();
          paintClients();
          close();
          document.dispatchEvent(new CustomEvent('clients:updated'));
          toast(isEdit ? 'Ficha actualizada.' : 'Cliente creado.');
          if (typeof onSaved === 'function') onSaved(response.data);
        } catch (error) {
          toast(error.message, 'error');
          button.disabled = false;
        }
      });
    },
  });
}

async function openClientDetail(clientId) {
  let client;
  try {
    const response = await api.get(`/api/clients/${clientId}`);
    client = response.data;
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  const appointments = (client.appointments || []).map((appointment) => `
    <div class="top-service">
      <div>
        <strong>${formatDate(appointment.start_at)}</strong>
        <small> · ${String(appointment.start_at).slice(11, 16)}</small>
      </div>
      <div>${statusBadge(appointment.status)}</div>
    </div>`).join('') || '<div class="hint">Sin citas registradas.</div>';

  const sales = (client.sales || []).map((sale) => `
    <div class="top-service">
      <div>
        <strong>${escapeHtml(sale.ticket_number)}</strong>
        <small> · ${formatDate(sale.created_at)}</small>
      </div>
      <div>${money(sale.total)} ${sale.status === 'anulada' ? '<span class="badge badge-danger">Anulado</span>' : ''}</div>
    </div>`).join('') || '<div class="hint">Sin compras registradas.</div>';

  const body = `
    <div class="stat-grid" style="margin-bottom:16px">
      <div class="stat"><span class="stat-label">Visitas cobradas</span><span class="stat-value">${Number(client.visit_count) || 0}</span></div>
      <div class="stat"><span class="stat-label">Gasto acumulado</span><span class="stat-value small-value">${money(client.total_spent)}</span></div>
      <div class="stat"><span class="stat-label">Citas registradas</span><span class="stat-value">${Number(client.appointment_count) || 0}</span></div>
    </div>
    <div class="appt-summary" style="margin-bottom:14px">
      <span><strong>Teléfono:</strong> ${escapeHtml(client.phone)}</span>
      <span><strong>Email:</strong> ${escapeHtml(client.email || '—')}</span>
      <span><strong>Última visita:</strong> ${client.last_visit ? formatDateTime(client.last_visit) : '—'}</span>
    </div>
    <div class="form-grid">
      <div class="span-2">
        <div class="stat-label" style="margin-bottom:6px">Alergias / sensibilidad</div>
        <p style="font-size:13px;color:var(--ink-soft)">${escapeHtml(client.allergies || 'Sin alergias registradas.')}</p>
      </div>
      <div class="span-2">
        <div class="stat-label" style="margin-bottom:6px">Observaciones</div>
        <p style="font-size:13px;color:var(--ink-soft)">${escapeHtml(client.notes || 'Sin observaciones.')}</p>
      </div>
    </div>
    <div class="cash-layout" style="margin-top:20px">
      <div>
        <h3 style="font-size:16px;margin-bottom:8px">Últimas citas</h3>
        ${appointments}
      </div>
      <div>
        <h3 style="font-size:16px;margin-bottom:8px">Últimas compras</h3>
        ${sales}
      </div>
    </div>`;

  openModal({
    title: client.name,
    body,
    wide: true,
    footer: `
      <a class="btn btn-ghost" href="${whatsappUrl(client.phone, `Hola ${client.name}, te escribimos de Paula Andrea Nails & Spa.`)}" target="_blank" rel="noopener">WhatsApp</a>
      <span class="spacer"></span>
      <button class="btn btn-ghost" type="button" data-close>Cerrar</button>
      <button class="btn btn-primary" type="button" id="client-edit">Editar ficha</button>`,
    onMount(el, close) {
      el.querySelector('#client-edit').addEventListener('click', () => {
        close();
        openClientForm(client);
      });
    },
  });
}

async function deleteClient(clientId) {
  const client = state.clients.find((item) => item.id === clientId);
  const confirmed = await confirmDialog(
    `¿Eliminar la ficha de «${client?.name || 'cliente'}»? Su historial de ventas y citas se conservará, pero quedará sin asociar.`,
    { title: 'Eliminar cliente', confirmText: 'Eliminar', danger: true }
  );
  if (!confirmed) return;
  try {
    await api.del(`/api/clients/${clientId}`);
    await refreshClients();
    paintClients();
    document.dispatchEvent(new CustomEvent('clients:updated'));
    toast('Cliente eliminado.');
  } catch (error) {
    toast(error.message, 'error');
  }
}
