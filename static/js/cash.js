import { api } from './api.js';
import { showCashTicket } from './ticket.js';
import {
  capitalize, confirmDialog, escapeHtml, formatDate, formatDateLong, formatDateTime,
  money, parseYmd, toast, todayYmd,
} from './utils.js';

let bound = false;
let summary = null;

export function initCash() {
  if (bound) return;
  bound = true;

  const dateInput = document.getElementById('cash-date');
  dateInput.value = todayYmd();
  dateInput.addEventListener('change', renderCash);
  document.getElementById('cash-refresh').addEventListener('click', renderCash);
  document.getElementById('cash-clean-tickets').addEventListener('click', cleanTicketFolders);

  ['cash-opening', 'cash-counted'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateDiff);
  });

  document.getElementById('cash-fill-expected').addEventListener('click', () => {
    const opening = Number(document.getElementById('cash-opening').value) || 0;
    const expected = Number(summary?.payments?.efectivo || 0) + opening;
    document.getElementById('cash-counted').value = expected.toFixed(2);
    updateDiff();
  });

  document.getElementById('cash-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.target.querySelector('button[type="submit"]');
    const payload = {
      date: document.getElementById('cash-date').value || todayYmd(),
      opening_float: Number(document.getElementById('cash-opening').value) || 0,
      counted_cash: Number(document.getElementById('cash-counted').value) || 0,
      notes: document.getElementById('cash-notes').value.trim(),
    };

    const cashSales = Number(summary?.payments?.efectivo || 0);
    if (payload.counted_cash === 0 && cashSales > 0) {
      const proceed = await confirmDialog(
        `El cierre tiene ${money(cashSales)} cobrados en efectivo pero has indicado 0,00 € contados. ¿Quieres guardarlo igualmente?`,
        { title: 'Posible descuadre de caja', confirmText: 'Guardar igualmente', danger: true }
      );
      if (!proceed) return;
    }

    button.disabled = true;
    try {
      const response = await api.post('/api/cash/close', payload);
      const file = response.data?.ticket_file;
      toast(file
        ? `Cierre de caja guardado · PDF: ${file.filename}`
        : 'Cierre de caja guardado.');
      await renderCash();
      await openCashTicket(payload.date);
    } catch (error) {
      toast(error.message, 'error');
      button.disabled = false;
    }
  });
}

async function cleanTicketFolders() {
  const date = document.getElementById('cash-date').value || todayYmd();
  const confirmed = await confirmDialog(
    `Se eliminarán los archivos PDF de tickets y cierres de caja del ${formatDate(date)} `
    + 'de las carpetas tickets/clientes y tickets/cajas. '
    + 'Los registros históricos guardados en MySQL no se modificarán. ¿Continuar?',
    { title: 'Limpiar carpetas de tickets', confirmText: 'Limpiar archivos', danger: true }
  );
  if (!confirmed) return;

  try {
    const response = await api.post('/api/tickets/clean', { date });
    const data = response.data || {};
    toast(
      `Archivos eliminados: ${data.clientes_deleted || 0} de clientes y `
      + `${data.cajas_deleted || 0} de cajas.`,
      'success',
      5000
    );
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function openCashTicket(date) {
  try {
    const response = await api.get(`/api/cash/ticket?date=${encodeURIComponent(date)}`);
    showCashTicket(response.data);
  } catch (error) {
    toast(error.message, 'error');
  }
}

export async function renderCash() {
  const date = document.getElementById('cash-date').value || todayYmd();
  document.getElementById('cash-date-label').textContent = capitalize(formatDateLong(parseYmd(date)));

  try {
    const response = await api.get(`/api/cash/summary?date=${encodeURIComponent(date)}`);
    summary = response.data;
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  paintSummary();
  await paintSessions();
}

function paintSummary() {
  if (!summary) return;
  const payments = summary.payments || {};

  document.getElementById('cash-stats').innerHTML = `
    <div class="stat accent"><span class="stat-label">Total facturado</span><span class="stat-value small-value">${money(summary.total_sales)}</span></div>
    <div class="stat"><span class="stat-label">Base imponible</span><span class="stat-value small-value">${money(summary.total_base)}</span></div>
    <div class="stat"><span class="stat-label">IVA repercutido</span><span class="stat-value small-value">${money(summary.total_vat)}</span></div>
    <div class="stat"><span class="stat-label">Tickets</span><span class="stat-value">${summary.ticket_count}</span></div>`;

  const rows = [
    ['efectivo', 'Efectivo'],
    ['tarjeta', 'Tarjeta'],
    ['bizum', 'Bizum'],
  ];
  document.getElementById('cash-payments').innerHTML = `
    <div class="pay-list">
      ${rows.map(([key, label]) => `
        <div class="pay-row">
          <span class="pay-name"><span class="pay-dot ${key}"></span>${label}</span>
          <span class="pay-amount">${money(payments[key] || 0)}</span>
        </div>`).join('')}
      <div class="pay-row" style="border-top:1px solid var(--line);margin-top:4px">
        <span class="pay-name"><strong>Total cobrado</strong></span>
        <span class="pay-amount">${money(summary.total_sales)}</span>
      </div>
    </div>`;

  const top = summary.top_services || [];
  document.getElementById('cash-top-services').innerHTML = top.length
    ? top.map((item) => `
      <div class="top-service">
        <span>${escapeHtml(item.description)}</span>
        <span><strong>${item.qty}</strong> uds · ${money(item.total)}</span>
      </div>`).join('')
    : '<div class="hint">Sin ventas registradas este día.</div>';

  const session = summary.session;
  const info = document.getElementById('cash-session-info');
  if (session) {
    const diffClass = Number(session.cash_diff) === 0
      ? ''
      : Number(session.cash_diff) > 0 ? 'diff-positive' : 'diff-negative';
    info.innerHTML = `
      <span class="badge badge-green">Cierre guardado</span>
      <span class="badge badge-gray">${formatDateTime(session.closed_at)}</span>
      <div class="hint" style="margin-top:8px">
        Contado: <strong>${money(session.counted_cash)}</strong> ·
        Esperado: <strong>${money(session.expected_cash)}</strong> ·
        Diferencia: <strong class="${diffClass}">${money(session.cash_diff)}</strong>
      </div>`;
    document.getElementById('cash-opening').value = Number(session.opening_float).toFixed(2);
    document.getElementById('cash-counted').value = Number(session.counted_cash).toFixed(2);
    document.getElementById('cash-notes').value = session.notes || '';
  } else {
    info.innerHTML = '<span class="badge badge-amber">Sin cierre guardado</span><div class="hint" style="margin-top:6px">Puedes guardar el arqueo al terminar el día.</div>';
    document.getElementById('cash-opening').value = '0';
    document.getElementById('cash-counted').value = '0';
    document.getElementById('cash-notes').value = '';
  }

  updateDiff();
}

function updateDiff() {
  if (!summary) return;
  const opening = Number(document.getElementById('cash-opening').value) || 0;
  const counted = Number(document.getElementById('cash-counted').value) || 0;
  const expected = Number(summary.payments?.efectivo || 0) + opening;
  const diff = Math.round((counted - expected) * 100) / 100;
  const hint = document.getElementById('cash-diff-hint');
  const diffClass = diff === 0 ? '' : diff > 0 ? 'diff-positive' : 'diff-negative';
  hint.innerHTML = `Efectivo esperado en cajón: <strong>${money(expected)}</strong>
    · Diferencia: <strong class="${diffClass}">${money(diff)}</strong>`;
}

async function paintSessions() {
  let sessions = [];
  try {
    const response = await api.get('/api/cash/sessions');
    sessions = response.data;
  } catch (error) {
    console.error(error);
  }

  const tbody = document.querySelector('#cash-sessions-table tbody');
  const empty = document.getElementById('cash-sessions-empty');
  empty.hidden = sessions.length > 0;

  tbody.innerHTML = sessions.map((session) => {
    const diff = Number(session.cash_diff);
    const diffClass = diff === 0 ? '' : diff > 0 ? 'diff-positive' : 'diff-negative';
    return `
      <tr>
        <td class="cell-main">${formatDate(session.business_date)}</td>
        <td class="num">${session.ticket_count}</td>
        <td class="num">${money(session.total_sales)}</td>
        <td class="num">${money(session.total_base)}</td>
        <td class="num">${money(session.total_vat)}</td>
        <td class="num">${money(session.counted_cash)}</td>
        <td class="num"><span class="${diffClass}">${money(diff)}</span></td>
        <td class="cell-notes">${escapeHtml(session.notes || '—')}</td>
        <td class="actions">
          <div class="row-actions">
            <button class="link-btn" data-ticket="${session.business_date}">Ver / Imprimir ticket</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  tbody.querySelectorAll('[data-ticket]').forEach((button) => {
    button.addEventListener('click', () => openCashTicket(button.dataset.ticket));
  });
}
