import { api } from './api.js';
import { state, loadCatalog, loadClients, refreshClients } from './state.js';
import { navigate } from './router.js';
import { openClientForm } from './clients.js';
import { showTicket } from './ticket.js';
import {
  confirmDialog, escapeHtml, money, openModal, toast,
} from './utils.js';

const cart = {
  items: [],
  clientId: '',
  appointmentId: null,
  discountType: 'none',
  discountValue: 0,
};

let bound = false;
let activeCategory = 'all';
let searchTerm = '';
let uidCounter = 0;

const nextUid = () => { uidCounter += 1; return uidCounter; };

export function initTpv() {
  if (bound) return;
  bound = true;

  document.getElementById('tpv-search').addEventListener('input', (event) => {
    searchTerm = event.target.value.trim().toLowerCase();
    renderCatalog();
  });

  document.getElementById('tpv-categories').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-slug]');
    if (!chip) return;
    activeCategory = chip.dataset.slug;
    paintCategories();
    renderCatalog();
  });

  document.getElementById('tpv-grid').addEventListener('click', (event) => {
    const card = event.target.closest('[data-service-id]');
    if (!card) return;
    const service = state.services.find((item) => item.id === Number(card.dataset.serviceId));
    if (service) addService(service);
  });

  document.getElementById('tpv-client').addEventListener('change', (event) => {
    cart.clientId = event.target.value;
    renderTicket();
  });

  document.getElementById('tpv-client-quick').addEventListener('click', () => {
    openClientForm(null, (client) => {
      cart.clientId = String(client.id);
      renderTicket();
      toast(`Cliente ${client.name} seleccionado.`);
    });
  });

  document.getElementById('tpv-clear').addEventListener('click', async () => {
    if (!cart.items.length && !cart.appointmentId) return;
    const confirmed = await confirmDialog(
      '¿Vaciar todos los conceptos del ticket actual?',
      { title: 'Vaciar ticket', confirmText: 'Vaciar' }
    );
    if (!confirmed) return;
    resetCart();
    toast('Ticket vaciado.');
  });

  document.getElementById('tpv-discount-type').addEventListener('change', (event) => {
    cart.discountType = event.target.value;
    if (cart.discountType === 'none') cart.discountValue = 0;
    syncDiscountControls();
    renderTicket();
  });

  document.getElementById('tpv-discount-value').addEventListener('input', (event) => {
    const max = cart.discountType === 'percent' ? 100 : Infinity;
    cart.discountValue = Math.min(max, Math.max(0, Number(event.target.value) || 0));
    renderTicket();
  });

  document.getElementById('tpv-add-custom').addEventListener('click', () => openCustomItemForm());

  document.getElementById('tpv-charge').addEventListener('click', () => openPaymentModal());

  document.getElementById('tpv-lines').addEventListener('click', (event) => {
    const line = event.target.closest('.ticket-line');
    if (!line) return;
    const uid = Number(line.dataset.uid);
    const item = cart.items.find((entry) => entry.uid === uid);
    if (!item) return;
    if (event.target.closest('[data-inc]')) {
      item.qty = Math.min(99, item.qty + 1);
      renderTicket();
    } else if (event.target.closest('[data-dec]')) {
      item.qty -= 1;
      if (item.qty <= 0) cart.items = cart.items.filter((entry) => entry.uid !== uid);
      renderTicket();
    } else if (event.target.closest('[data-remove]')) {
      cart.items = cart.items.filter((entry) => entry.uid !== uid);
      renderTicket();
    }
  });

  document.addEventListener('catalog:updated', async () => {
    try {
      await loadCatalog(true);
      syncCartWithCatalog();
      paintCategories();
      renderCatalog();
      renderTicket();
    } catch (error) {
      console.error(error);
    }
  });

  document.addEventListener('clients:updated', async () => {
    try {
      await refreshClients();
      renderTicket();
    } catch (error) {
      console.error(error);
    }
  });
}

export async function renderTpv() {
  await Promise.all([loadCatalog(), loadClients()]);
  paintCategories();
  renderCatalog();
  syncDiscountControls();
  renderTicket();
}

function paintCategories() {
  const container = document.getElementById('tpv-categories');
  const chips = [{ slug: 'all', name: 'Todas' }, ...state.categories];
  container.innerHTML = chips.map((category) => `
    <button type="button" class="chip ${activeCategory === category.slug ? 'active' : ''}" data-slug="${category.slug}">
      ${escapeHtml(category.name)}
    </button>`).join('');
}

function visibleServices() {
  return state.services.filter((service) => {
    if (service.active !== 1) return false;
    if (activeCategory !== 'all' && service.category_slug !== activeCategory) return false;
    if (!searchTerm) return true;
    return `${service.name} ${service.description || ''}`.toLowerCase().includes(searchTerm);
  });
}

function renderCatalog() {
  const grid = document.getElementById('tpv-grid');
  const services = visibleServices();
  document.getElementById('tpv-empty').hidden = services.length > 0;

  grid.innerHTML = services.map((service) => `
    <button type="button" class="product" data-service-id="${service.id}">
      <div class="product-top">
        <span class="product-cat">${escapeHtml(service.category_name)}</span>
      </div>
      <div class="product-name">${escapeHtml(service.name)}</div>
      <div class="product-meta">
        <span class="product-duration">${service.duration_minutes} min</span>
        <span class="product-price">${money(service.price)}</span>
      </div>
    </button>`).join('');
}

function renderClientSelect() {
  const select = document.getElementById('tpv-client');
  const options = ['<option value="">Cliente de paso</option>'];
  state.clients.forEach((client) => {
    options.push(`<option value="${client.id}">${escapeHtml(client.name)}${client.phone ? ` · ${escapeHtml(client.phone)}` : ''}</option>`);
  });
  select.innerHTML = options.join('');
  if (cart.clientId && !state.clients.some((client) => String(client.id) === String(cart.clientId))) {
    cart.clientId = '';
  }
  select.value = cart.clientId || '';
}

function syncDiscountControls() {
  document.getElementById('tpv-discount-type').value = cart.discountType;
  const valueInput = document.getElementById('tpv-discount-value');
  valueInput.value = cart.discountType === 'none' ? 0 : (cart.discountValue || 0);
  valueInput.disabled = cart.discountType === 'none';
  valueInput.max = cart.discountType === 'percent' ? '100' : '';
}

function computeTotals() {
  const prepared = cart.items.map((item) => {
    const unitCents = Math.round(Number(item.unit_price) * 100);
    return { ...item, unitCents, grossCents: unitCents * item.qty };
  });
  const subtotalCents = prepared.reduce((total, item) => total + item.grossCents, 0);

  let discountCents = 0;
  if (cart.discountType === 'percent') {
    const percent = Math.min(100, Math.max(0, Number(cart.discountValue) || 0));
    discountCents = Math.round((subtotalCents * percent) / 100);
  } else if (cart.discountType === 'amount') {
    discountCents = Math.min(subtotalCents, Math.round((Number(cart.discountValue) || 0) * 100));
  }
  const totalCents = subtotalCents - discountCents;

  const breakdown = {};
  let allocated = 0;
  prepared.forEach((item, index) => {
    let share;
    if (index === prepared.length - 1) {
      share = discountCents - allocated;
    } else {
      share = subtotalCents ? Math.round((discountCents * item.grossCents) / subtotalCents) : 0;
      allocated += share;
    }
    const net = item.grossCents - share;
    const rate = Number(item.vat_rate);
    const base = Math.round((net * 100) / (100 + rate));
    const vat = net - base;
    const key = String(rate);
    breakdown[key] ||= { rate, base: 0, vat: 0, total: 0 };
    breakdown[key].base += base;
    breakdown[key].vat += vat;
    breakdown[key].total += net;
  });

  const baseCents = Object.values(breakdown).reduce((total, entry) => total + entry.base, 0);
  return {
    subtotal: subtotalCents / 100,
    discount: discountCents / 100,
    base: baseCents / 100,
    vat: (totalCents - baseCents) / 100,
    total: totalCents / 100,
    breakdown: Object.values(breakdown)
      .sort((a, b) => a.rate - b.rate)
      .map((entry) => ({
        rate: entry.rate,
        base: entry.base / 100,
        vat: entry.vat / 100,
        total: entry.total / 100,
      })),
  };
}

function renderTicket() {
  renderClientSelect();

  const badge = document.getElementById('tpv-appointment-badge');
  if (cart.appointmentId) {
    badge.hidden = false;
    badge.textContent = `Cita #${cart.appointmentId}`;
  } else {
    badge.hidden = true;
  }

  const units = cart.items.reduce((total, item) => total + item.qty, 0);
  document.getElementById('tpv-ticket-meta').textContent = units
    ? `${units} ${units === 1 ? 'concepto' : 'conceptos'}`
    : '';

  const lines = document.getElementById('tpv-lines');
  if (!cart.items.length) {
    lines.innerHTML = '<div class="ticket-empty">Añade servicios desde el catálogo para comenzar el ticket.</div>';
  } else {
    lines.innerHTML = cart.items.map((item) => `
      <div class="ticket-line" data-uid="${item.uid}">
        <div>
          <div class="line-name">${escapeHtml(item.description)}</div>
          <div class="line-sub">${money(item.unit_price)} × ${item.qty} · IVA ${Number(item.vat_rate)} %</div>
        </div>
        <div class="line-end">${money(Number(item.unit_price) * item.qty)}</div>
        <div class="line-controls">
          <button type="button" class="qty-btn" data-dec aria-label="Quitar una unidad">−</button>
          <span class="qty-value">${item.qty}</span>
          <button type="button" class="qty-btn" data-inc aria-label="Añadir una unidad">+</button>
          <button type="button" class="line-remove" data-remove>Quitar</button>
        </div>
      </div>`).join('');
  }

  const totals = computeTotals();
  document.getElementById('tpv-totals').innerHTML = `
    <div class="total-row"><span>Subtotal</span><span>${money(totals.subtotal)}</span></div>
    ${totals.discount > 0 ? `<div class="total-row discount"><span>Descuento</span><span>-${money(totals.discount)}</span></div>` : ''}
    <div class="total-row"><span>Base imponible</span><span>${money(totals.base)}</span></div>
    ${totals.breakdown.map((entry) => `
      <div class="vat-group">
        <div class="vat-line"><span>IVA ${entry.rate} % (cuota)</span><span>${money(entry.vat)}</span></div>
      </div>`).join('')}
    <div class="total-row grand"><span>Total</span><span>${money(totals.total)}</span></div>`;

  document.getElementById('tpv-charge').disabled = cart.items.length === 0;
}

function resetCart() {
  cart.items = [];
  cart.appointmentId = null;
  cart.clientId = '';
  cart.discountType = 'none';
  cart.discountValue = 0;
  syncDiscountControls();
  renderTicket();
}

function addService(service) {
  const existing = cart.items.find((item) => item.service_id === service.id);
  if (existing) existing.qty = Math.min(99, existing.qty + 1);
  else {
    cart.items.push({
      uid: nextUid(),
      service_id: service.id,
      description: service.name,
      unit_price: Number(service.price),
      vat_rate: Number(service.vat_rate),
      qty: 1,
    });
  }
  renderTicket();
}

function syncCartWithCatalog() {
  cart.items.forEach((item) => {
    if (!item.service_id) return;
    const service = state.services.find((entry) => entry.id === item.service_id);
    if (service) {
      item.description = service.name;
      item.unit_price = Number(service.price);
      item.vat_rate = Number(service.vat_rate);
    }
  });
}

function openCustomItemForm() {
  const body = `
    <form id="custom-form" class="form-grid">
      <label class="span-2">Descripción
        <input name="description" type="text" maxlength="200" required placeholder="Ej. Propina, producto, servicio especial…">
      </label>
      <label>Precio PVP (IVA incluido, €)
        <input name="unit_price" type="number" min="0" max="10000" step="0.01" required value="0.00">
      </label>
      <label>Cantidad
        <input name="qty" type="number" min="1" max="99" step="1" required value="1">
      </label>
      <label class="span-2">Tipo de IVA
        <select name="vat_rate">
          <option value="21">21 %</option><option value="10">10 %</option>
          <option value="4">4 %</option><option value="0">0 %</option>
        </select>
      </label>
    </form>`;

  openModal({
    title: 'Añadir concepto libre',
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="custom-add">Añadir al ticket</button>`,
    onMount(el, close) {
      el.querySelector('#custom-add').addEventListener('click', () => {
        const form = el.querySelector('#custom-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        cart.items.push({
          uid: nextUid(),
          service_id: null,
          description: String(data.get('description')).trim(),
          unit_price: Number(data.get('unit_price')),
          vat_rate: Number(data.get('vat_rate')),
          qty: Number(data.get('qty')),
        });
        close();
        renderTicket();
        toast('Concepto añadido al ticket.');
      });
    },
  });
}

function openPaymentModal() {
  if (!cart.items.length) return;
  const totals = computeTotals();
  let method = 'efectivo';
  let cashReceived = totals.total;
  const mixed = { efectivo: totals.total, tarjeta: 0, bizum: 0 };

  const body = `
    <div class="pay-total">
      <small>Total a cobrar</small>
      <strong>${money(totals.total)}</strong>
    </div>
    <div class="pay-methods" id="pay-methods">
      <button type="button" class="pay-method active" data-method="efectivo"><span class="pay-ico">€</span>Efectivo</button>
      <button type="button" class="pay-method" data-method="tarjeta"><span class="pay-ico">▦</span>Tarjeta</button>
      <button type="button" class="pay-method" data-method="bizum"><span class="pay-ico">B</span>Bizum</button>
      <button type="button" class="pay-method" data-method="mixto"><span class="pay-ico">⇄</span>Mixto</button>
    </div>
    <div id="pay-area"></div>`;

  openModal({
    title: 'Cobrar ticket',
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="pay-confirm">Confirmar cobro</button>`,
    onMount(el, close) {
      const area = el.querySelector('#pay-area');
      const confirmButton = el.querySelector('#pay-confirm');

      const setEnabled = (enabled) => { confirmButton.disabled = !enabled; };

      const renderArea = () => {
        el.querySelectorAll('.pay-method').forEach((button) => {
          button.classList.toggle('active', button.dataset.method === method);
        });

        if (method === 'efectivo') {
          const quickValues = [...new Set([totals.total, 20, 50, 100])]
            .filter((value) => value >= totals.total - 0.001 && value > 0)
            .sort((a, b) => a - b);

          area.innerHTML = `
            <label class="pay-field">Efectivo entregado (€)
              <input id="pay-cash" type="number" min="0" step="0.01" value="${cashReceived.toFixed(2)}">
            </label>
            <div class="quick-cash">
              ${quickValues.map((value) => `<button type="button" data-cash="${value}">${value === totals.total ? 'Exacto' : money(value)}</button>`).join('')}
            </div>
            <div class="change-box" style="margin-top:16px">
              <span>Cambio a devolver</span>
              <strong id="pay-change">${money(Math.max(0, cashReceived - totals.total))}</strong>
            </div>`;

          const cashInput = area.querySelector('#pay-cash');
          const update = () => {
            cashReceived = Number(cashInput.value) || 0;
            area.querySelector('#pay-change').textContent = money(Math.max(0, cashReceived - totals.total));
            setEnabled(cashReceived + 0.001 >= totals.total);
          };
          cashInput.addEventListener('input', update);
          area.querySelectorAll('[data-cash]').forEach((button) => {
            button.addEventListener('click', () => {
              cashReceived = Number(button.dataset.cash);
              cashInput.value = cashReceived.toFixed(2);
              update();
            });
          });
          update();
          setTimeout(() => { cashInput.focus(); cashInput.select(); }, 30);
        } else if (method === 'mixto') {
          area.innerHTML = `
            <div class="mixed-rows">
              <div class="mixed-row"><span>Efectivo</span><input data-mixed="efectivo" type="number" min="0" step="0.01" value="${mixed.efectivo.toFixed(2)}"></div>
              <div class="mixed-row"><span>Tarjeta</span><input data-mixed="tarjeta" type="number" min="0" step="0.01" value="${mixed.tarjeta.toFixed(2)}"></div>
              <div class="mixed-row"><span>Bizum</span><input data-mixed="bizum" type="number" min="0" step="0.01" value="${mixed.bizum.toFixed(2)}"></div>
            </div>
            <div class="mixed-summary">
              <span>Asignado: <strong id="mixed-sum">0,00 €</strong></span>
              <span id="mixed-status"></span>
            </div>`;

          const inputs = [...area.querySelectorAll('[data-mixed]')];
          const update = () => {
            inputs.forEach((input) => {
              mixed[input.dataset.mixed] = Math.max(0, Number(input.value) || 0);
            });
            const sum = mixed.efectivo + mixed.tarjeta + mixed.bizum;
            const diff = Math.round((totals.total - sum) * 100) / 100;
            area.querySelector('#mixed-sum').textContent = money(sum);
            const status = area.querySelector('#mixed-status');
            if (Math.abs(diff) <= 0.05) {
              status.innerHTML = '<span class="ok">Importe completo</span>';
            } else if (diff > 0) {
              status.innerHTML = `<span class="bad">Faltan ${money(diff)}</span>`;
            } else {
              status.innerHTML = `<span class="bad">Excede ${money(-diff)}</span>`;
            }
            setEnabled(Math.abs(diff) <= 0.05 && sum > 0);
          };
          inputs.forEach((input) => input.addEventListener('input', update));
          update();
        } else {
          const label = method === 'tarjeta' ? 'tarjeta' : 'Bizum';
          area.innerHTML = `
            <p class="hint" style="text-align:center;padding:18px 0">
              Se cobrarán <strong>${money(totals.total)}</strong> por ${label}.
            </p>`;
          setEnabled(true);
        }
      };

      el.querySelectorAll('.pay-method').forEach((button) => {
        button.addEventListener('click', () => {
          method = button.dataset.method;
          renderArea();
        });
      });

      renderArea();

      confirmButton.addEventListener('click', async () => {
        confirmButton.disabled = true;
        try {
          let payments;
          let cashForApi;
          if (method === 'mixto') {
            payments = Object.entries(mixed)
              .filter(([, amount]) => amount > 0)
              .map(([name, amount]) => ({ method: name, amount: Math.round(amount * 100) / 100 }));
            cashForApi = mixed.efectivo > 0 ? Math.round(mixed.efectivo * 100) / 100 : undefined;
          } else {
            payments = [{ method, amount: totals.total }];
            cashForApi = method === 'efectivo' ? Math.round(cashReceived * 100) / 100 : undefined;
          }

          const payload = {
            client_id: cart.clientId ? Number(cart.clientId) : null,
            appointment_id: cart.appointmentId || null,
            items: cart.items.map((item) => (item.service_id
              ? { service_id: item.service_id, qty: item.qty }
              : {
                description: item.description,
                qty: item.qty,
                unit_price: item.unit_price,
                vat_rate: item.vat_rate,
              })),
            discount_type: cart.discountType,
            discount_value: cart.discountType === 'none' ? 0 : Number(cart.discountValue) || 0,
            payments,
          };
          if (cashForApi !== undefined) payload.cash_received = cashForApi;

          const response = await api.post('/api/sales', payload);
          close();
          resetCart();
          showTicket(response.data);
          const savedFile = response.data.ticket_file;
          toast(savedFile
            ? `Cobrado ${money(response.data.total)} · ${response.data.ticket_number} · PDF: ${savedFile.filename}`
            : `Cobrado ${money(response.data.total)} · ${response.data.ticket_number}`);
          if (response.data.inventory_warnings?.length) {
            toast(`Inventario: ${response.data.inventory_warnings.join(' ')}`, 'info', 6500);
          }
          document.dispatchEvent(new CustomEvent('sale:created', { detail: response.data }));
        } catch (error) {
          toast(error.message, 'error');
          confirmButton.disabled = false;
        }
      });
    },
  });
}

export async function openAppointmentInTpv(appointment) {
  try {
    await Promise.all([loadCatalog(), loadClients(true)]);
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  cart.items = (appointment.services || []).map((service) => ({
    uid: nextUid(),
    service_id: service.service_id,
    description: service.name,
    unit_price: Number(service.price),
    vat_rate: Number(service.vat_rate),
    qty: Number(service.qty) || 1,
  }));
  cart.clientId = appointment.client_id ? String(appointment.client_id) : '';
  cart.appointmentId = appointment.id;
  cart.discountType = 'none';
  cart.discountValue = 0;

  navigate('tpv');
  syncDiscountControls();
  renderTicket();
  toast(`Cita #${appointment.id} enviada al TPV.`);
}
