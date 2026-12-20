import { api } from './api.js';
import { showTicket } from './ticket.js';
import {
  addDays, confirmDialog, debounce, escapeHtml, formatDateTime, money,
  PAYMENT_LABELS, statusBadge, toast, todayYmd, ymd,
} from './utils.js';

let bound = false;

const METHOD_LABELS = { emitida: { label: 'Emitido', className: 'badge-green' }, anulada: { label: 'Anulado', className: 'badge-danger' } };

export function initSales() {
  if (bound) return;
  bound = true;

  document.getElementById('sales-from').value = ymd(addDays(new Date(), -30));
  document.getElementById('sales-to').value = todayYmd();

  document.getElementById('sales-filter').addEventListener('click', loadSales);
  document.getElementById('sales-refresh').addEventListener('click', loadSales);
  document.getElementById('sales-payment').addEventListener('change', loadSales);
  document.getElementById('sales-status').addEventListener('change', loadSales);
  document.getElementById('sales-from').addEventListener('change', loadSales);
  document.getElementById('sales-to').addEventListener('change', loadSales);
  document.getElementById('sales-search').addEventListener('input', debounce(loadSales, 300));
  document.getElementById('sales-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') loadSales();
  });
}

export async function renderSales() {
  await loadSales();
}

async function loadSales() {
  const params = new URLSearchParams();
  const from = document.getElementById('sales-from').value;
  const to = document.getElementById('sales-to').value;
  const payment = document.getElementById('sales-payment').value;
  const status = document.getElementById('sales-status').value;
  const search = document.getElementById('sales-search').value.trim();

  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (payment) params.set('payment', payment);
  if (status) params.set('status', status);
  if (search) params.set('q', search);

  let rows;
  try {
    const response = await api.get(`/api/sales?${params.toString()}`);
    rows = response.data;
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  const valid = rows.filter((row) => row.status === 'emitida');
  const totalSales = valid.reduce((total, row) => total + Number(row.total), 0);
  const totalBase = valid.reduce((total, row) => total + Number(row.base_total), 0);
  const totalVat = valid.reduce((total, row) => total + Number(row.vat_total), 0);

  document.getElementById('sales-stats').innerHTML = `
    <div class="stat accent"><span class="stat-label">Tickets emitidos</span><span class="stat-value">${valid.length}</span></div>
    <div class="stat"><span class="stat-label">Total facturado</span><span class="stat-value small-value">${money(totalSales)}</span></div>
    <div class="stat"><span class="stat-label">Base imponible</span><span class="stat-value small-value">${money(totalBase)}</span></div>
    <div class="stat"><span class="stat-label">IVA repercutido</span><span class="stat-value small-value">${money(totalVat)}</span></div>`;

  const tbody = document.querySelector('#sales-table tbody');
  const empty = document.getElementById('sales-empty');
  empty.hidden = rows.length > 0;
  empty.textContent = 'No hay ventas para los filtros seleccionados.';

  tbody.innerHTML = rows.map((sale) => {
    const meta = METHOD_LABELS[sale.status] || { label: sale.status, className: 'badge-gray' };
    const methods = sale.methods
      ? String(sale.methods).split(',').map((method) => PAYMENT_LABELS[method] || method).join(' + ')
      : '—';
    return `
      <tr>
        <td class="cell-main">${escapeHtml(sale.ticket_number)}</td>
        <td>${formatDateTime(sale.created_at)}</td>
        <td>${escapeHtml(sale.client_name || 'Cliente de paso')}</td>
        <td>${escapeHtml(methods)}</td>
        <td class="num">${money(sale.base_total)}</td>
        <td class="num">${money(sale.vat_total)}</td>
        <td class="num"><strong>${money(sale.total)}</strong></td>
        <td><span class="badge ${meta.className}">${meta.label}</span></td>
        <td class="actions">
          <div class="row-actions">
            <button class="link-btn" data-view="${sale.id}">Ver / reimprimir</button>
            ${sale.status === 'emitida' ? `<button class="link-btn danger" data-cancel="${sale.id}">Anular</button>` : ''}
          </div>
        </td>
      </tr>`;
  }).join('');

  tbody.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => openSale(Number(button.dataset.view)));
  });
  tbody.querySelectorAll('[data-cancel]').forEach((button) => {
    button.addEventListener('click', () => cancelSale(Number(button.dataset.cancel)));
  });
}

async function openSale(saleId) {
  try {
    const response = await api.get(`/api/sales/${saleId}`);
    showTicket(response.data);
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function cancelSale(saleId) {
  const confirmed = await confirmDialog(
    '¿Anular este ticket? Dejará de contar en la caja del día y quedará marcado como anulado.',
    { title: 'Anular ticket', confirmText: 'Anular ticket', danger: true }
  );
  if (!confirmed) return;
  try {
    await api.post(`/api/sales/${saleId}/cancel`, { reason: 'Anulación manual desde historial' });
    toast('Ticket anulado.');
    document.dispatchEvent(new CustomEvent('inventory:updated'));
    await loadSales();
  } catch (error) {
    toast(error.message, 'error');
  }
}
