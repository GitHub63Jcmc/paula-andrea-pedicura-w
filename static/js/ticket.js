import { api } from './api.js';
import {
  capitalize, escapeHtml, formatDate, formatDateLong, formatDateTime, formatTime,
  money, openModal, parseYmd, PAYMENT_LABELS, toast,
} from './utils.js';

const SHOP_FALLBACK = 'Paula Andrea Nails & Spa';

function shopData(sale) {
  const settings = sale.settings || {};
  return {
    name: settings.salon_name || SHOP_FALLBACK,
    nif: settings.salon_nif || '',
    address: settings.salon_address || '',
    phone: settings.salon_phone || '',
    email: settings.salon_email || '',
    footer: settings.ticket_footer || 'Gracias por confiar en Paula Andrea Nails & Spa',
  };
}

function paymentText(sale) {
  const payments = sale.payments || [];
  if (!payments.length) return '';
  return payments.map((payment) => `${PAYMENT_LABELS[payment.method] || payment.method}: ${money(payment.amount)}`).join(' · ');
}

function discountLabel(sale) {
  if (sale.discount_type === 'percent') return `Descuento (${Number(sale.discount_value)} %)`;
  if (sale.discount_type === 'amount') return 'Descuento';
  return 'Descuento';
}

function sheet80(sale) {
  const shop = shopData(sale);
  const lines = (sale.items || []).map((item) => `
    <tr>
      <td>${item.qty}</td>
      <td>${escapeHtml(item.description)}</td>
      <td class="r">${money(item.line_total)}</td>
    </tr>`).join('');
  const vat = (sale.vat_breakdown || []).map((row) => `
    <div class="row tiny"><span>Base ${Number(row.rate)}%</span><span>${money(row.base)}</span></div>
    <div class="row tiny"><span>IVA ${Number(row.rate)}% (cuota)</span><span>${money(row.vat)}</span></div>`).join('');
  const isCancelled = sale.status === 'anulada';

  return `
  <div class="sheet sheet-80">
    <h3>${escapeHtml(shop.name)}</h3>
    ${shop.nif ? `<div class="shop-sub">NIF: ${escapeHtml(shop.nif)}</div>` : ''}
    ${shop.address ? `<div class="shop-sub">${escapeHtml(shop.address)}</div>` : ''}
    ${shop.phone ? `<div class="shop-sub">Tel. ${escapeHtml(shop.phone)}</div>` : ''}
    <div class="dash"></div>
    <div class="row"><span>${escapeHtml(sale.ticket_number)}</span><span>${formatDateTime(sale.created_at).replace(' · ', ' ')}</span></div>
    <div class="row"><span>Cliente:</span><span>${escapeHtml(sale.client_name || 'Cliente de paso')}</span></div>
    ${isCancelled ? '<div class="center" style="font-weight:700;margin:6px 0">*** TICKET ANULADO ***</div>' : ''}
    <div class="dash"></div>
    <table>
      <thead><tr><th style="width:26px">Cant</th><th>Descripción</th><th class="r" style="width:58px">Importe</th></tr></thead>
      <tbody>${lines}</tbody>
    </table>
    <div class="dash"></div>
    <div class="row"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>
    ${Number(sale.discount_amount) > 0 ? `<div class="row"><span>${discountLabel(sale)}</span><span>-${money(sale.discount_amount)}</span></div>` : ''}
    <div class="row"><span>Base imponible</span><span>${money(sale.base_total)}</span></div>
    ${vat}
    <div class="solid"></div>
    <div class="row total"><span>TOTAL</span><span>${money(sale.total)}</span></div>
    <div class="dash"></div>
    <div class="row"><span>Pago</span><span>${escapeHtml(paymentText(sale))}</span></div>
    ${Number(sale.change_due) > 0 ? `<div class="row"><span>Entregado</span><span>${money(sale.cash_received)}</span></div>
    <div class="row"><span>Cambio</span><span>${money(sale.change_due)}</span></div>` : ''}
    <div class="thanks">${escapeHtml(shop.footer)}</div>
    <div class="center tiny" style="margin-top:6px">${sale.status === 'anulada' ? 'ANULADO' : 'Ticket simplificado · IVA incluido'}</div>
  </div>`;
}

function sheetA4(sale) {
  const shop = shopData(sale);
  const lines = (sale.items || []).map((item) => `
    <tr>
      <td>${escapeHtml(item.description)}</td>
      <td class="r">${item.qty}</td>
      <td class="r">${money(item.unit_price)}</td>
      <td class="r">${Number(item.vat_rate)} %</td>
      <td class="r">${money(item.line_total)}</td>
    </tr>`).join('');
  const vat = (sale.vat_breakdown || []).map((row) => `
    <div class="row"><span>Base al ${Number(row.rate)} %</span><span>${money(row.base)}</span></div>
    <div class="row"><span>Cuota IVA ${Number(row.rate)} %</span><span>${money(row.vat)}</span></div>`).join('');

  return `
  <div class="sheet sheet-a4">
    <div class="invoice-head">
      <div>
        <h3>${escapeHtml(shop.name)}</h3>
        ${shop.address ? `<div>${escapeHtml(shop.address)}</div>` : ''}
        ${shop.phone ? `<div>Tel. ${escapeHtml(shop.phone)}</div>` : ''}
        ${shop.email ? `<div>${escapeHtml(shop.email)}</div>` : ''}
        ${shop.nif ? `<div>NIF: ${escapeHtml(shop.nif)}</div>` : ''}
      </div>
      <div class="invoice-meta">
        <strong style="font-size:16px">FACTURA SIMPLIFICADA</strong><br>
        ${escapeHtml(sale.ticket_number)}<br>
        ${formatDateTime(sale.created_at)}
        ${sale.status === 'anulada' ? '<br><strong>ANULADA</strong>' : ''}
      </div>
    </div>
    <div class="invoice-client">
      <strong>Cliente:</strong> ${escapeHtml(sale.client_name || 'Cliente de paso')}
    </div>
    <table>
      <thead>
        <tr><th>Descripción</th><th class="r">Cant.</th><th class="r">PVP</th><th class="r">IVA</th><th class="r">Importe</th></tr>
      </thead>
      <tbody>${lines}</tbody>
    </table>
    <div class="totals">
      <div class="row"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>
      ${Number(sale.discount_amount) > 0 ? `<div class="row"><span>${discountLabel(sale)}</span><span>-${money(sale.discount_amount)}</span></div>` : ''}
      <div class="row"><span>Base imponible</span><span>${money(sale.base_total)}</span></div>
      ${vat}
      <div class="row total"><span>TOTAL</span><span>${money(sale.total)}</span></div>
    </div>
    <div class="solid"></div>
    <div class="row"><span>Forma de pago</span><span>${escapeHtml(paymentText(sale))}</span></div>
    ${Number(sale.change_due) > 0 ? `<div class="row"><span>Efectivo entregado / cambio</span><span>${money(sale.cash_received)} / ${money(sale.change_due)}</span></div>` : ''}
    <div class="thanks">${escapeHtml(shop.footer)} · ${formatDate(sale.created_at)}</div>
  </div>`;
}

function printMarkup(markup, format) {
  const root = document.getElementById('print-root');
  root.innerHTML = markup;

  document.getElementById('print-page-style')?.remove();
  const style = document.createElement('style');
  style.id = 'print-page-style';
  style.textContent = format === 'a4'
    ? '@page { size: A4; margin: 12mm; }'
    : '@page { size: 80mm auto; margin: 4mm; }';
  document.head.appendChild(style);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('afterprint', cleanup);
    root.innerHTML = '';
    document.getElementById('print-page-style')?.remove();
  };

  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 2500);
  }, 80);
}

function cashShopData(data) {
  const settings = data.settings || {};
  return {
    name: settings.salon_name || SHOP_FALLBACK,
    nif: settings.salon_nif || '',
    address: settings.salon_address || '',
    phone: settings.salon_phone || '',
    email: settings.salon_email || '',
    footer: settings.ticket_footer || 'Gracias por confiar en Paula Andrea Nails & Spa',
  };
}

function cashSaleConcepts(sale) {
  const items = sale.items || [];
  if (!items.length) return '—';
  return items
    .map((item) => (item.qty > 1 ? `${item.description} x${item.qty}` : item.description))
    .join(', ');
}

function cashSalePayments(sale) {
  const payments = sale.payments || [];
  if (!payments.length) return '—';
  return payments
    .map((payment) => PAYMENT_LABELS[payment.method] || payment.method)
    .join(' + ');
}

function cashDateLabel(data) {
  return capitalize(formatDateLong(parseYmd(data.business_date)));
}

function cashCashState(data) {
  const summary = data.summary || {};
  const session = data.session || null;
  const payments = summary.payments || {};
  const opening = Number(session?.opening_float || 0);
  const expected = session
    ? Number(session.expected_cash)
    : Number(payments.efectivo || 0) + opening;
  return {
    opening,
    expected,
    counted: session ? Number(session.counted_cash) : null,
    diff: session ? Number(session.cash_diff) : null,
  };
}

function cashVatRows(data, tiny = false) {
  const summary = data.summary || {};
  const rows = summary.vat_breakdown || [];
  const cls = tiny ? ' tiny' : '';
  if (!rows.length) {
    return `<div class="row${cls}"><span>IVA total</span><span>${money(summary.total_vat)}</span></div>`;
  }
  return rows.map((row) => `
    <div class="row${cls}"><span>Base al ${Number(row.rate)} %</span><span>${money(row.base)}</span></div>
    <div class="row${cls}"><span>Cuota IVA ${Number(row.rate)} %</span><span>${money(row.vat)}</span></div>`).join('');
}

function sheetCash80(data) {
  const shop = cashShopData(data);
  const summary = data.summary || {};
  const session = data.session;
  const payments = summary.payments || {};
  const sales = data.sales || [];
  const cancelled = data.cancelled || [];
  const cash = cashCashState(data);
  const diffText = cash.diff === null ? '—' : money(cash.diff);
  const diffClass = cash.diff === null || cash.diff === 0 ? '' : cash.diff > 0 ? 'diff-positive' : 'diff-negative';

  const saleRows = sales.length ? sales.map((sale) => `
    <tr>
      <td>
        <strong>${escapeHtml(sale.ticket_number)}</strong> · ${formatTime(sale.created_at)}
        <div>${escapeHtml(sale.client_name || 'Cliente general')}</div>
        <div class="tiny">${escapeHtml(cashSaleConcepts(sale))}</div>
        <div class="tiny">${escapeHtml(cashSalePayments(sale))}</div>
      </td>
      <td class="r">${money(sale.total)}</td>
    </tr>`).join('') : '<tr><td colspan="2" class="center tiny">Sin cobros este día.</td></tr>';

  const cancelledRows = cancelled.length ? cancelled.map((sale) => `
    <tr>
      <td>
        <strong>${escapeHtml(sale.ticket_number)}</strong> · ${formatTime(sale.created_at)}
        <div class="tiny">${escapeHtml(sale.client_name || 'Cliente general')}</div>
      </td>
      <td class="r">${money(sale.total)}</td>
    </tr>`).join('') : '';

  const topRows = (summary.top_services || []).length ? summary.top_services.map((item) => `
    <div class="row tiny"><span>${escapeHtml(item.description)} (${item.qty} uds)</span><span>${money(item.total)}</span></div>`).join('') : '';

  return `
  <div class="sheet sheet-80">
    <h3>${escapeHtml(shop.name)}</h3>
    ${shop.nif ? `<div class="shop-sub">NIF: ${escapeHtml(shop.nif)}</div>` : ''}
    ${shop.address ? `<div class="shop-sub">${escapeHtml(shop.address)}</div>` : ''}
    ${shop.phone ? `<div class="shop-sub">Tel. ${escapeHtml(shop.phone)}</div>` : ''}
    <div class="dash"></div>
    <div class="center" style="font-weight:700;letter-spacing:1px;font-size:12px">CIERRE DE CAJA</div>
    <div class="center tiny">${escapeHtml(cashDateLabel(data))}</div>
    <div class="row tiny" style="margin-top:6px"><span>Emitido</span><span>${formatDateTime(data.generated_at)}</span></div>
    ${session?.closed_at ? `<div class="row tiny"><span>Cierre guardado</span><span>${formatDateTime(session.closed_at)}</span></div>` : ''}
    ${session?.notes ? `<div class="dash"></div><div class="tiny"><strong>Observaciones:</strong><br>${escapeHtml(session.notes)}</div>` : ''}
    <div class="dash"></div>
    <div class="row"><span><strong>COBROS DEL DÍA</strong></span><span>${summary.ticket_count}</span></div>
    <table>
      <thead><tr><th>Ticket · cliente · conceptos</th><th class="r" style="width:58px">Importe</th></tr></thead>
      <tbody>${saleRows}</tbody>
    </table>
    ${cancelled.length ? `
    <div class="dash"></div>
    <div class="center" style="font-weight:700;font-size:11px">TICKETS ANULADOS (no suman)</div>
    <table>
      <thead><tr><th>Ticket</th><th class="r" style="width:58px">Importe</th></tr></thead>
      <tbody>${cancelledRows}</tbody>
    </table>
    <div class="row tiny"><span>Total anulado</span><span>${money(summary.cancelled_total)}</span></div>` : ''}
    <div class="dash"></div>
    <div class="row"><span><strong>RESUMEN FISCAL</strong></span><span></span></div>
    <div class="row"><span>Nº de cobros</span><span>${summary.ticket_count}</span></div>
    <div class="row"><span>Base imponible</span><span>${money(summary.total_base)}</span></div>
    ${cashVatRows(data, true)}
    <div class="row total"><span>TOTAL FACTURADO</span><span>${money(summary.total_sales)}</span></div>
    <div class="dash"></div>
    <div class="row"><span><strong>MÉTODOS DE PAGO</strong></span><span></span></div>
    <div class="row"><span>Efectivo</span><span>${money(payments.efectivo)}</span></div>
    <div class="row"><span>Tarjeta</span><span>${money(payments.tarjeta)}</span></div>
    <div class="row"><span>Bizum</span><span>${money(payments.bizum)}</span></div>
    <div class="dash"></div>
    <div class="row"><span><strong>ARQUEO DE CAJA</strong></span><span></span></div>
    <div class="row tiny"><span>Fondo inicial</span><span>${money(cash.opening)}</span></div>
    <div class="row"><span>Efectivo esperado</span><span>${money(cash.expected)}</span></div>
    <div class="row"><span>Efectivo contado</span><span>${cash.counted === null ? '—' : money(cash.counted)}</span></div>
    <div class="row"><span><strong>Diferencia de caja</strong></span><span class="${diffClass}"><strong>${diffText}</strong></span></div>
    ${topRows ? `
    <div class="dash"></div>
    <div class="row"><span><strong>SERVICIOS MÁS REALIZADOS</strong></span><span></span></div>
    ${topRows}` : ''}
    <div class="dash"></div>
    <div class="thanks">${escapeHtml(shop.footer)}</div>
    <div class="center tiny" style="margin-top:6px">Cierre de caja · generado el ${formatDateTime(data.generated_at)}</div>
  </div>`;
}

function sheetCashA4(data) {
  const shop = cashShopData(data);
  const summary = data.summary || {};
  const session = data.session;
  const payments = summary.payments || {};
  const sales = data.sales || [];
  const cancelled = data.cancelled || [];
  const cash = cashCashState(data);
  const diffText = cash.diff === null ? '—' : money(cash.diff);
  const diffClass = cash.diff === null || cash.diff === 0 ? '' : cash.diff > 0 ? 'diff-positive' : 'diff-negative';

  const saleRows = sales.length ? sales.map((sale) => `
    <tr>
      <td>${escapeHtml(sale.ticket_number)}</td>
      <td>${formatTime(sale.created_at)}</td>
      <td>${escapeHtml(sale.client_name || 'Cliente general')}</td>
      <td>${escapeHtml(cashSaleConcepts(sale))}</td>
      <td>${escapeHtml(cashSalePayments(sale))}</td>
      <td class="r">${money(sale.total)}</td>
    </tr>`).join('') : '<tr><td colspan="6" class="center tiny">Sin cobros este día.</td></tr>';

  const cancelledRows = cancelled.length ? cancelled.map((sale) => `
    <tr>
      <td>${escapeHtml(sale.ticket_number)}</td>
      <td>${formatTime(sale.created_at)}</td>
      <td>${escapeHtml(sale.client_name || 'Cliente general')}</td>
      <td>${escapeHtml(cashSaleConcepts(sale))}</td>
      <td>${escapeHtml(cashSalePayments(sale))}</td>
      <td class="r">${money(sale.total)}</td>
    </tr>`).join('') : '';

  const topRows = (summary.top_services || []).length ? summary.top_services.map((item) => `
    <div class="row"><span>${escapeHtml(item.description)} (${item.qty} uds)</span><span>${money(item.total)}</span></div>`).join('') : '<div class="row"><span>Sin datos</span><span></span></div>';

  return `
  <div class="sheet sheet-a4">
    <div class="invoice-head">
      <div>
        <h3>${escapeHtml(shop.name)}</h3>
        ${shop.address ? `<div>${escapeHtml(shop.address)}</div>` : ''}
        ${shop.phone ? `<div>Tel. ${escapeHtml(shop.phone)}</div>` : ''}
        ${shop.email ? `<div>${escapeHtml(shop.email)}</div>` : ''}
        ${shop.nif ? `<div>NIF: ${escapeHtml(shop.nif)}</div>` : ''}
      </div>
      <div class="invoice-meta">
        <strong style="font-size:16px">CIERRE DE CAJA</strong><br>
        ${escapeHtml(cashDateLabel(data))}<br>
        Emitido: ${formatDateTime(data.generated_at)}
        ${session?.closed_at ? `<br>Guardado: ${formatDateTime(session.closed_at)}` : ''}
      </div>
    </div>
    <div class="invoice-client">
      <strong>Fecha del cierre:</strong> ${escapeHtml(cashDateLabel(data))}<br>
      <strong>Observaciones:</strong> ${session?.notes ? escapeHtml(session.notes) : '—'}
    </div>
    <div style="margin-top:20px;font-weight:700;letter-spacing:.5px">COBROS DEL DÍA · ${summary.ticket_count} ticket(s)</div>
    <table>
      <colgroup>
        <col style="width:78px"><col style="width:42px"><col style="width:90px"><col><col style="width:74px"><col style="width:72px">
      </colgroup>
      <thead>
        <tr><th>Ticket</th><th>Hora</th><th>Cliente</th><th>Conceptos</th><th>Pago</th><th class="r">Importe</th></tr>
      </thead>
      <tbody>${saleRows}</tbody>
    </table>
    ${cancelled.length ? `
    <div style="margin-top:20px;font-weight:700;letter-spacing:.5px">TICKETS ANULADOS · ${summary.cancelled_count} (no suman al total)</div>
    <table>
      <colgroup>
        <col style="width:78px"><col style="width:42px"><col style="width:90px"><col><col style="width:74px"><col style="width:72px">
      </colgroup>
      <thead>
        <tr><th>Ticket</th><th>Hora</th><th>Cliente</th><th>Conceptos</th><th>Pago</th><th class="r">Importe</th></tr>
      </thead>
      <tbody>${cancelledRows}</tbody>
    </table>
    <div class="row"><span>Total anulado</span><span>${money(summary.cancelled_total)}</span></div>` : ''}
    <div class="totals">
      <div class="row"><span>Nº de cobros</span><span>${summary.ticket_count}</span></div>
      <div class="row"><span>Base imponible</span><span>${money(summary.total_base)}</span></div>
      ${cashVatRows(data)}
      <div class="row total"><span>TOTAL FACTURADO</span><span>${money(summary.total_sales)}</span></div>
    </div>
    <div class="solid"></div>
    <div class="row"><span><strong>Desglose por método de pago</strong></span><span></span></div>
    <div class="row"><span>Efectivo</span><span>${money(payments.efectivo)}</span></div>
    <div class="row"><span>Tarjeta</span><span>${money(payments.tarjeta)}</span></div>
    <div class="row"><span>Bizum</span><span>${money(payments.bizum)}</span></div>
    <div class="solid"></div>
    <div class="row"><span><strong>Arqueo de caja</strong></span><span></span></div>
    <div class="row"><span>Fondo inicial</span><span>${money(cash.opening)}</span></div>
    <div class="row"><span>Efectivo esperado en cajón</span><span>${money(cash.expected)}</span></div>
    <div class="row"><span>Efectivo contado real</span><span>${cash.counted === null ? '—' : money(cash.counted)}</span></div>
    <div class="row total"><span>Diferencia de caja</span><span class="${diffClass}">${diffText}</span></div>
    <div class="solid"></div>
    <div class="row"><span><strong>Servicios más realizados</strong></span><span></span></div>
    ${topRows}
    <div class="thanks">${escapeHtml(shop.footer)} · ${capitalize(formatDateLong(parseYmd(data.business_date)))}</div>
  </div>`;
}

export function showCashTicket(data) {
  let format = '80';
  const body = `
    <div class="ticket-tabs seg" id="cash-ticket-tabs">
      <button type="button" data-format="80" class="active">Ticket 80 mm</button>
      <button type="button" data-format="a4">Cierre A4</button>
    </div>
    <div class="ticket-preview" id="cash-ticket-preview">${sheetCash80(data)}</div>`;

  openModal({
    title: `Cierre de caja · ${formatDate(data.business_date)}`,
    body,
    wide: true,
    footer: `
      <span class="spacer"></span>
      <button class="btn btn-ghost" type="button" data-close>Cerrar</button>
      <button class="btn btn-primary" type="button" id="cash-ticket-print">Imprimir</button>`,
    onMount(el, close) {
      const tabs = [...el.querySelectorAll('#cash-ticket-tabs button')];
      tabs.forEach((button) => {
        button.addEventListener('click', () => {
          tabs.forEach((tab) => tab.classList.remove('active'));
          button.classList.add('active');
          format = button.dataset.format;
          el.querySelector('#cash-ticket-preview').innerHTML = format === 'a4'
            ? sheetCashA4(data)
            : sheetCash80(data);
        });
      });
      el.querySelector('#cash-ticket-print').addEventListener('click', async () => {
        try {
          await api.post(`/api/cash/ticket-file?date=${encodeURIComponent(data.business_date)}`);
        } catch (error) {
          toast(error.message, 'error');
        }
        close();
        printMarkup(
          format === 'a4' ? sheetCashA4(data) : sheetCash80(data),
          format
        );
      });
    },
  });
}

export function showTicket(sale) {
  let format = '80';
  const body = `
    <div class="ticket-tabs seg" id="ticket-tabs">
      <button type="button" data-format="80" class="active">Ticket 80 mm</button>
      <button type="button" data-format="a4">Factura A4</button>
    </div>
    <div class="ticket-preview" id="ticket-preview">${sheet80(sale)}</div>`;

  openModal({
    title: `Ticket ${sale.ticket_number}`,
    body,
    wide: true,
    footer: `
      <span class="spacer"></span>
      <button class="btn btn-ghost" type="button" data-close>Cerrar</button>
      <button class="btn btn-primary" type="button" id="ticket-print">Imprimir</button>`,
    onMount(el, close) {
      const tabs = [...el.querySelectorAll('#ticket-tabs button')];
      tabs.forEach((button) => {
        button.addEventListener('click', () => {
          tabs.forEach((tab) => tab.classList.remove('active'));
          button.classList.add('active');
          format = button.dataset.format;
          el.querySelector('#ticket-preview').innerHTML = format === 'a4' ? sheetA4(sale) : sheet80(sale);
        });
      });
      const printButton = el.querySelector('#ticket-print');
      printButton.addEventListener('click', async () => {
        try {
          await api.post(`/api/sales/${sale.id}/ticket-file`);
        } catch (error) {
          toast(error.message, 'error');
        }
        close();
        printMarkup(format === 'a4' ? sheetA4(sale) : sheet80(sale), format);
      });
    },
  });
}
