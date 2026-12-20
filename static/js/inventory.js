import { api } from './api.js';
import { state, loadCatalog } from './state.js';
import {
  addDays, capitalize, debounce, escapeHtml, formatDate, formatDateLong,
  formatDateTime, monthName, openModal, parseYmd, toast, todayYmd, ymd,
} from './utils.js';

const STATUS_META = {
  ok: { label: 'OK', className: 'badge-green' },
  bajo_minimo: { label: 'Bajo mínimo', className: 'badge-amber' },
  sin_stock: { label: 'Sin stock', className: 'badge-danger' },
};

const PERIODICITY_LABELS = {
  diario: 'Diario',
  semanal: 'Semanal',
  mensual: 'Mensual',
};

const MOVEMENT_LABELS = {
  entrada: 'Entrada',
  salida_consumo: 'Salida',
  ajuste: 'Ajuste',
  recuento: 'Recuento',
};

const MOVEMENT_BADGES = {
  entrada: 'badge-green',
  salida_consumo: 'badge-rose',
  ajuste: 'badge-blue',
  recuento: 'badge-gray',
};

const SOURCE_LABELS = {
  manual: 'Manual',
  venta: 'Venta TPV',
  anulacion_venta: 'Anulación venta',
};

const UNIT_OPTIONS = ['bote', 'unidad', 'caja', 'pack', 'ml', 'par', 'rollo', 'kg', 'set'];

const filters = {
  category: 'all',
  periodicity: 'all',
  status: 'all',
  q: '',
};

let bound = false;
let inventoryCategories = [];
let products = [];
let summary = null;
let summaryPeriod = 'day';
let summaryDate = todayYmd();
let selectedServiceId = '';

function formatQty(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 }).format(number);
}

function statusBadge(status) {
  const meta = STATUS_META[status] || { label: status, className: 'badge-gray' };
  return `<span class="badge ${meta.className}">${escapeHtml(meta.label)}</span>`;
}

function setAlertBadge(count) {
  const badge = document.getElementById('inventory-alert-count');
  if (!badge) return;
  const total = Number(count) || 0;
  badge.hidden = total <= 0;
  badge.textContent = total > 99 ? '99+' : String(total);
}

export function initInventory() {
  if (bound) return;
  bound = true;

  const search = document.getElementById('inventory-search');
  search.addEventListener('input', debounce((event) => {
    filters.q = event.target.value.trim();
    loadProducts();
  }, 220));

  document.getElementById('inventory-category-filter').addEventListener('change', (event) => {
    filters.category = event.target.value;
    loadProducts();
  });
  document.getElementById('inventory-periodicity-filter').addEventListener('change', (event) => {
    filters.periodicity = event.target.value;
    loadProducts();
  });
  document.getElementById('inventory-status-filter').addEventListener('change', (event) => {
    filters.status = event.target.value;
    loadProducts();
  });

  document.getElementById('inventory-new').addEventListener('click', () => openProductForm());
  document.getElementById('inventory-history').addEventListener('click', () => openGlobalHistory());

  document.getElementById('inventory-period-toggle').addEventListener('click', (event) => {
    const button = event.target.closest('[data-period]');
    if (!button) return;
    summaryPeriod = button.dataset.period;
    paintPeriodToggle();
    loadSummary();
  });

  const summaryDateInput = document.getElementById('inventory-summary-date');
  summaryDateInput.value = summaryDate;
  summaryDateInput.addEventListener('change', (event) => {
    summaryDate = event.target.value || todayYmd();
    loadSummary();
  });

  document.getElementById('inventory-service-select').addEventListener('change', (event) => {
    selectedServiceId = event.target.value;
    loadConsumptionPreview();
  });

  document.getElementById('inventory-configure-consumption').addEventListener('click', () => {
    const service = state.services.find((item) => String(item.id) === String(selectedServiceId));
    if (!service) {
      toast('Selecciona un servicio para configurar sus insumos.', 'info');
      return;
    }
    openServiceConsumptionForm(service);
  });

  document.addEventListener('sale:created', () => {
    refreshInventoryAlerts();
    loadProducts();
    loadSummary();
  });

  document.addEventListener('inventory:updated', () => {
    refreshInventoryAlerts();
    loadProducts();
    loadSummary();
  });

  document.addEventListener('catalog:updated', () => {
    populateServiceSelect();
    loadConsumptionPreview();
  });

  refreshInventoryAlerts().catch((error) => console.error(error));
}

export async function renderInventory() {
  await loadCatalog();
  populateServiceSelect();
  paintPeriodToggle();
  await Promise.all([
    loadInventoryCategories(),
    loadProducts(),
    loadSummary(),
    refreshInventoryAlerts(),
  ]);
  if (!selectedServiceId && state.services.length) {
    selectedServiceId = String(state.services[0].id);
    const select = document.getElementById('inventory-service-select');
    select.value = selectedServiceId;
  }
  await loadConsumptionPreview();
}

function paintPeriodToggle() {
  document.querySelectorAll('#inventory-period-toggle [data-period]').forEach((button) => {
    button.classList.toggle('active', button.dataset.period === summaryPeriod);
  });
}

async function refreshInventoryAlerts() {
  const response = await api.get('/api/inventory/alerts');
  setAlertBadge(response.data.stats.alerts);
}

async function loadInventoryCategories() {
  const response = await api.get('/api/inventory/categories');
  inventoryCategories = response.data;
  paintCategoryFilter();
}

function paintCategoryFilter() {
  const select = document.getElementById('inventory-category-filter');
  const current = filters.category;
  select.innerHTML = '<option value="all">Todas las categorías</option>' + inventoryCategories
    .map((category) => `<option value="${escapeHtml(category.slug)}">${escapeHtml(category.name)}</option>`)
    .join('');
  select.value = inventoryCategories.some((category) => category.slug === current)
    ? current : 'all';
  filters.category = select.value;
}

async function loadProducts() {
  const params = new URLSearchParams();
  if (filters.category !== 'all') params.set('category', filters.category);
  if (filters.periodicity !== 'all') params.set('periodicity', filters.periodicity);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.q) params.set('q', filters.q);

  try {
    const response = await api.get(`/api/inventory/products?${params.toString()}`);
    products = response.data;
    paintProducts();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function paintProducts() {
  const tbody = document.querySelector('#inventory-table tbody');
  const empty = document.getElementById('inventory-empty');
  empty.hidden = products.length > 0;

  tbody.innerHTML = products.map((product) => {
    const secondLine = [product.brand, product.reference].filter(Boolean).join(' · ');
    return `
      <tr>
        <td>
          <div class="cell-main">${escapeHtml(product.name)}</div>
          ${secondLine ? `<div class="cell-sub">${escapeHtml(secondLine)}</div>` : ''}
          ${product.notes ? `<div class="cell-sub">${escapeHtml(product.notes)}</div>` : ''}
        </td>
        <td>${escapeHtml(product.category_name)}</td>
        <td class="num">
          <span class="stock-qty ${Number(product.stock) <= 0 ? 'stock-empty' : ''}">${formatQty(product.stock)}</span>
          <span class="stock-unit">${escapeHtml(product.unit)}</span>
        </td>
        <td class="num">${formatQty(product.stock_minimo)} <span class="stock-unit">${escapeHtml(product.unit)}</span></td>
        <td><span class="badge badge-gray">${escapeHtml(PERIODICITY_LABELS[product.control_periodicity] || product.control_periodicity)}</span></td>
        <td>${statusBadge(product.status)}</td>
        <td class="actions">
          <div class="row-actions">
            <button class="link-btn" data-move="${product.id}">Movimiento</button>
            <button class="link-btn" data-history="${product.id}">Historial</button>
            <button class="link-btn" data-edit="${product.id}">Editar</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  tbody.querySelectorAll('[data-move]').forEach((button) => {
    button.addEventListener('click', () => {
      const product = products.find((item) => item.id === Number(button.dataset.move));
      if (product) openMovementForm(product);
    });
  });
  tbody.querySelectorAll('[data-history]').forEach((button) => {
    button.addEventListener('click', () => {
      const product = products.find((item) => item.id === Number(button.dataset.history));
      if (product) openHistory(product);
    });
  });
  tbody.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const product = products.find((item) => item.id === Number(button.dataset.edit));
      if (product) openProductForm(product);
    });
  });
}

async function loadSummary() {
  try {
    const params = new URLSearchParams({ period: summaryPeriod, date: summaryDate });
    const response = await api.get(`/api/inventory/summary?${params.toString()}`);
    summary = response.data;
    paintSummary();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function periodRangeLabel(data) {
  const start = parseYmd(data.start);
  const end = addDays(parseYmd(data.end_exclusive), -1);
  if (data.period === 'day') return capitalize(formatDateLong(start));
  if (data.period === 'week') {
    return `Semana del ${formatDate(data.start)} al ${formatDate(ymd(end))}`;
  }
  return `${capitalize(monthName(start))} ${start.getFullYear()}`;
}

function paintSummary() {
  if (!summary) return;
  const stats = summary.stats || {};
  setAlertBadge(stats.alerts || 0);

  document.getElementById('inventory-stats').innerHTML = `
    <div class="stat accent"><span class="stat-label">Productos activos</span><span class="stat-value">${stats.products || 0}</span></div>
    <div class="stat"><span class="stat-label">Stock OK</span><span class="stat-value">${stats.ok || 0}</span></div>
    <div class="stat"><span class="stat-label">Bajo mínimo</span><span class="stat-value">${stats.low || 0}</span></div>
    <div class="stat"><span class="stat-label">Sin stock</span><span class="stat-value">${stats.out || 0}</span></div>`;

  document.getElementById('inventory-summary-period-label').textContent = periodRangeLabel(summary);

  const consumed = summary.consumed || [];
  const totals = Object.fromEntries(
    (summary.movement_totals || []).map((row) => [row.movement_type, row])
  );
  const movementCount = Object.values(totals)
    .reduce((total, row) => total + Number(row.count || 0), 0);

  const consumedRows = consumed.slice(0, 8).map((row) => `
    <div class="summary-line">
      <div>
        <strong>${escapeHtml(row.name)}</strong>
        <div class="cell-sub">
          ${row.brand ? `${escapeHtml(row.brand)} · ` : ''}
          Ventas ${formatQty(row.from_sales)} · Manual ${formatQty(row.manual)}
          · ${row.movements} mov.
        </div>
      </div>
      <span class="summary-qty">${formatQty(row.quantity)} ${escapeHtml(row.unit)}</span>
    </div>`).join('');

  document.getElementById('inventory-summary-body').innerHTML = `
    <div class="summary-meta">
      ${movementCount} movimientos ·
      ${totals.salida_consumo ? Number(totals.salida_consumo.count) : 0} salidas ·
      ${totals.entrada ? Number(totals.entrada.count) : 0} entradas ·
      ${totals.recuento ? Number(totals.recuento.count) : 0} recuentos
    </div>
    ${consumed.length
      ? `<div class="summary-list">${consumedRows}</div>
         ${consumed.length > 8 ? `<p class="hint-inline">Se muestran los 8 productos con más consumo del periodo.</p>` : ''}`
      : '<div class="summary-empty">Sin consumos registrados en este periodo.</div>'}`;

  const restock = summary.restock || [];
  const badge = document.getElementById('inventory-restock-badge');
  badge.hidden = restock.length === 0;
  badge.textContent = String(restock.length);

  document.getElementById('inventory-restock').innerHTML = restock.length
    ? `<div class="summary-list">${restock.slice(0, 10).map((row) => `
        <div class="summary-line">
          <div>
            <strong>${escapeHtml(row.name)}</strong>
            <div class="cell-sub">
              ${escapeHtml(row.category_name)} · stock ${formatQty(row.stock)} /
              mínimo ${formatQty(row.stock_minimo)} ${escapeHtml(row.unit)}
            </div>
          </div>
          <span class="badge badge-amber">Pedir ${formatQty(row.suggested)} ${escapeHtml(row.unit)}</span>
        </div>`).join('')}</div>
        ${restock.length > 10 ? `<p class="hint-inline">Hay ${restock.length - 10} productos más por reponer.</p>` : ''}`
    : '<div class="summary-empty">Todo el stock está por encima del mínimo.</div>';

  const banner = document.getElementById('inventory-alert-banner');
  if (stats.alerts > 0) {
    const names = restock.slice(0, 3).map((row) => row.name).join(' · ');
    banner.hidden = false;
    banner.innerHTML = `
      <span class="alert-icon">!</span>
      <div>
        <strong>${stats.alerts} ${stats.alerts === 1 ? 'producto necesita' : 'productos necesitan'} reposición</strong>
        <span>${escapeHtml(names)}${restock.length > 3 ? '…' : ''}</span>
      </div>`;
  } else {
    banner.hidden = true;
  }
}

function populateServiceSelect() {
  const select = document.getElementById('inventory-service-select');
  if (!select) return;
  const current = selectedServiceId || select.value;
  select.innerHTML = state.services.length
    ? state.services.map((service) => `
        <option value="${service.id}">
          ${escapeHtml(service.name)}${service.active === 0 ? ' (inactivo)' : ''}
        </option>`).join('')
    : '<option value="">Sin servicios</option>';

  if (current && state.services.some((service) => String(service.id) === String(current))) {
    select.value = current;
    selectedServiceId = String(current);
  } else if (state.services.length) {
    selectedServiceId = String(state.services[0].id);
    select.value = selectedServiceId;
  } else {
    selectedServiceId = '';
  }
}

async function loadConsumptionPreview() {
  const container = document.getElementById('inventory-consumption-preview');
  if (!container) return;
  if (!selectedServiceId) {
    container.innerHTML = '<span class="hint-inline">Selecciona un servicio para ver su consumo estimado.</span>';
    return;
  }
  try {
    const response = await api.get(`/api/inventory/services/${selectedServiceId}/consumption`);
    const items = response.data.items || [];
    if (!items.length) {
      container.innerHTML = '<span class="hint-inline">Sin insumos configurados. Al cobrar este servicio no se descontará stock.</span>';
      return;
    }
    container.innerHTML = `
      <div class="consumption-chips">
        ${items.slice(0, 10).map((item) => `
          <span class="badge badge-gray">
            ${escapeHtml(item.product_name)} · ${formatQty(item.quantity)} ${escapeHtml(item.unit)}
          </span>`).join('')}
        ${items.length > 10 ? `<span class="badge badge-gold">+${items.length - 10} más</span>` : ''}
      </div>`;
  } catch (error) {
    container.innerHTML = `<span class="hint-inline">${escapeHtml(error.message)}</span>`;
  }
}

function openProductForm(product = null) {
  const isEdit = Boolean(product);
  const categoryOptions = inventoryCategories
    .map((category) => `<option value="${category.id}" ${Number(product?.category_id) === category.id ? 'selected' : ''}>${escapeHtml(category.name)}</option>`)
    .join('');
  const unitOptions = UNIT_OPTIONS
    .map((unit) => `<option value="${unit}" ${(product?.unit || 'bote') === unit ? 'selected' : ''}>${unit}</option>`)
    .join('');
  const periodicityOptions = Object.entries(PERIODICITY_LABELS)
    .map(([value, label]) => `<option value="${value}" ${(product?.control_periodicity || 'semanal') === value ? 'selected' : ''}>${label}</option>`)
    .join('');

  const body = `
    <form id="product-form" class="form-grid">
      <label class="span-2">Nombre del producto
        <input name="name" type="text" maxlength="160" required value="${escapeHtml(product?.name || '')}" placeholder="Ej. Base rubber Semilac">
      </label>
      <label>Categoría
        <select name="category_id" required>${categoryOptions}</select>
      </label>
      <label>Unidad de control
        <select name="unit" required>${unitOptions}</select>
      </label>
      <label>Marca / referencia
        <input name="brand" type="text" maxlength="100" value="${escapeHtml(product?.brand || '')}" placeholder="Ej. Semilac">
      </label>
      <label>Referencia comercial
        <input name="reference" type="text" maxlength="100" value="${escapeHtml(product?.reference || '')}" placeholder="Ej. Rubber Base 7 ml">
      </label>
      ${isEdit ? `
        <div class="form-note span-2">
          Stock actual: <strong>${formatQty(product.stock)} ${escapeHtml(product.unit)}</strong>.
          Los cambios de stock se registran con «Movimiento».
        </div>` : `
        <label>Stock inicial
          <input name="stock" type="number" min="0" step="0.001" value="0">
        </label>`}
      <label>Stock mínimo
        <input name="stock_minimo" type="number" min="0" step="0.001" required value="${Number(product?.stock_minimo ?? 0)}">
      </label>
      <label>Periodicidad de control
        <select name="control_periodicity" required>${periodicityOptions}</select>
      </label>
      <label class="span-2">Notas
        <textarea name="notes" rows="2" maxlength="500" placeholder="Proveedor, ubicación, observaciones…">${escapeHtml(product?.notes || '')}</textarea>
      </label>
      <label class="span-2" style="flex-direction:row;align-items:center;gap:10px">
        <input name="active" type="checkbox" style="width:16px;height:16px" ${product?.active === 0 ? '' : 'checked'}>
        Producto activo
      </label>
    </form>`;

  openModal({
    title: isEdit ? 'Editar producto' : 'Nuevo producto de inventario',
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="product-save">Guardar producto</button>`,
    onMount(el, close) {
      el.querySelector('#product-save').addEventListener('click', async () => {
        const form = el.querySelector('#product-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const payload = {
          name: String(data.get('name') || '').trim(),
          category_id: Number(data.get('category_id')),
          unit: String(data.get('unit')),
          brand: String(data.get('brand') || '').trim(),
          reference: String(data.get('reference') || '').trim(),
          stock_minimo: Number(data.get('stock_minimo')) || 0,
          control_periodicity: String(data.get('control_periodicity')),
          notes: String(data.get('notes') || '').trim(),
          active: data.get('active') === 'on',
        };
        if (!isEdit) payload.stock = Number(data.get('stock')) || 0;

        const button = el.querySelector('#product-save');
        button.disabled = true;
        try {
          if (isEdit) await api.put(`/api/inventory/products/${product.id}`, payload);
          else await api.post('/api/inventory/products', payload);
          close();
          await Promise.all([
            loadInventoryCategories(),
            loadProducts(),
            loadSummary(),
            refreshInventoryAlerts(),
          ]);
          toast(isEdit ? 'Producto actualizado.' : 'Producto creado.');
        } catch (error) {
          toast(error.message, 'error');
          button.disabled = false;
        }
      });
    },
  });
}

function openMovementForm(product) {
  const body = `
    <form id="movement-form" class="form-grid">
      <div class="form-note span-2">
        <strong>${escapeHtml(product.name)}</strong><br>
        Stock actual: <strong>${formatQty(product.stock)} ${escapeHtml(product.unit)}</strong>
        · mínimo ${formatQty(product.stock_minimo)} ${escapeHtml(product.unit)}
      </div>
      <label class="span-2">Tipo de movimiento
        <select name="movement_type" id="movement-type">
          <option value="entrada">Entrada de compra</option>
          <option value="salida_consumo">Salida manual de consumo</option>
          <option value="ajuste">Ajuste / merma</option>
          <option value="recuento">Recuento de stock</option>
        </select>
      </label>
      <div class="span-2" id="movement-fields"></div>
      <label class="span-2">Motivo / referencia
        <input name="reason" type="text" maxlength="200" placeholder="Ej. Compra a proveedor, rotura, recuento semanal…">
      </label>
      <label class="span-2">Observaciones
        <textarea name="notes" rows="2" maxlength="500" placeholder="Detalle opcional del movimiento"></textarea>
      </label>
    </form>`;

  openModal({
    title: 'Registrar movimiento',
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="movement-save">Registrar movimiento</button>`,
    onMount(el, close) {
      const typeSelect = el.querySelector('#movement-type');
      const fields = el.querySelector('#movement-fields');

      const renderFields = () => {
        const type = typeSelect.value;
        if (type === 'recuento') {
          fields.innerHTML = `
            <label>Stock contado (${escapeHtml(product.unit)})
              <input name="target_stock" type="number" min="0" step="0.001" required value="${Number(product.stock)}">
            </label>
            <p class="hint-inline">Introduce el stock real que hay ahora en el salón.</p>`;
        } else if (type === 'ajuste') {
          fields.innerHTML = `
            <label>Cantidad del ajuste (${escapeHtml(product.unit)})
              <input name="quantity" type="number" step="0.001" required value="0">
            </label>
            <p class="hint-inline">Usa cifras positivas para sumar stock y negativas para mermar.</p>`;
        } else {
          const label = type === 'entrada' ? 'Cantidad a añadir' : 'Cantidad consumida';
          fields.innerHTML = `
            <label>${label} (${escapeHtml(product.unit)})
              <input name="quantity" type="number" min="0.001" step="0.001" required value="1">
            </label>`;
        }
      };
      typeSelect.addEventListener('change', renderFields);
      renderFields();

      el.querySelector('#movement-save').addEventListener('click', async () => {
        const form = el.querySelector('#movement-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const type = String(data.get('movement_type'));
        const payload = {
          product_id: product.id,
          movement_type: type,
          reason: String(data.get('reason') || '').trim(),
          notes: String(data.get('notes') || '').trim(),
        };
        if (type === 'recuento') payload.target_stock = Number(data.get('target_stock'));
        else payload.quantity = Number(data.get('quantity'));

        const button = el.querySelector('#movement-save');
        button.disabled = true;
        try {
          const response = await api.post('/api/inventory/movements', payload);
          close();
          await Promise.all([loadProducts(), loadSummary(), refreshInventoryAlerts()]);
          const delta = Number(response.data.delta);
          const sign = delta > 0 ? '+' : '';
          toast(`Stock actualizado: ${sign}${formatQty(delta)} ${product.unit} · queda ${formatQty(response.data.resulting_stock)} ${product.unit}.`);
        } catch (error) {
          toast(error.message, 'error');
          button.disabled = false;
        }
      });
    },
  });
}

async function openGlobalHistory() {
  let movements = [];
  try {
    const response = await api.get('/api/inventory/movements?limit=200');
    movements = response.data;
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  const body = movements.length
    ? `<div class="table-wrap history-table">
        <table class="table">
          <thead>
            <tr>
              <th>Fecha</th><th>Producto</th><th>Tipo</th><th class="num">Cantidad</th>
              <th class="num">Stock</th><th>Origen</th><th>Motivo</th>
            </tr>
          </thead>
          <tbody>
            ${movements.map((movement) => {
              const quantity = Number(movement.quantity);
              const sign = quantity > 0 ? '+' : '';
              return `
                <tr>
                  <td>${formatDateTime(movement.created_at)}</td>
                  <td>
                    <div class="cell-main">${escapeHtml(movement.product_name)}</div>
                    <div class="cell-sub">${escapeHtml(movement.category_name)}</div>
                  </td>
                  <td><span class="badge ${MOVEMENT_BADGES[movement.movement_type] || 'badge-gray'}">${escapeHtml(MOVEMENT_LABELS[movement.movement_type] || movement.movement_type)}</span></td>
                  <td class="num ${quantity > 0 ? 'diff-positive' : quantity < 0 ? 'diff-negative' : ''}">${sign}${formatQty(quantity)} ${escapeHtml(movement.unit)}</td>
                  <td class="num">${formatQty(movement.previous_stock)} → <strong>${formatQty(movement.resulting_stock)}</strong></td>
                  <td>${escapeHtml(SOURCE_LABELS[movement.source] || movement.source)}${movement.ticket_number ? `<div class="cell-sub">${escapeHtml(movement.ticket_number)}</div>` : ''}</td>
                  <td class="cell-notes">${escapeHtml(movement.reason || '—')}${movement.notes ? `<div class="cell-sub">${escapeHtml(movement.notes)}</div>` : ''}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`
    : '<div class="summary-empty">Todavía no hay movimientos de inventario.</div>';

  openModal({
    title: 'Historial general de movimientos',
    body,
    wide: true,
    footer: '<button class="btn btn-ghost" type="button" data-close>Cerrar</button>',
  });
}

async function openHistory(product) {
  let movements = [];
  try {
    const response = await api.get(`/api/inventory/products/${product.id}/movements?limit=120`);
    movements = response.data;
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  const body = movements.length
    ? `<div class="table-wrap history-table">
        <table class="table">
          <thead>
            <tr>
              <th>Fecha</th><th>Tipo</th><th class="num">Cantidad</th>
              <th class="num">Stock</th><th>Origen</th><th>Motivo</th>
            </tr>
          </thead>
          <tbody>
            ${movements.map((movement) => {
              const quantity = Number(movement.quantity);
              const sign = quantity > 0 ? '+' : '';
              return `
                <tr>
                  <td>${formatDateTime(movement.created_at)}</td>
                  <td><span class="badge ${MOVEMENT_BADGES[movement.movement_type] || 'badge-gray'}">${escapeHtml(MOVEMENT_LABELS[movement.movement_type] || movement.movement_type)}</span></td>
                  <td class="num ${quantity > 0 ? 'diff-positive' : quantity < 0 ? 'diff-negative' : ''}">${sign}${formatQty(quantity)} ${escapeHtml(movement.unit)}</td>
                  <td class="num">${formatQty(movement.previous_stock)} → <strong>${formatQty(movement.resulting_stock)}</strong></td>
                  <td>${escapeHtml(SOURCE_LABELS[movement.source] || movement.source)}${movement.ticket_number ? `<div class="cell-sub">${escapeHtml(movement.ticket_number)}</div>` : ''}</td>
                  <td class="cell-notes">${escapeHtml(movement.reason || '—')}${movement.notes ? `<div class="cell-sub">${escapeHtml(movement.notes)}</div>` : ''}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`
    : '<div class="summary-empty">Todavía no hay movimientos para este producto.</div>';

  openModal({
    title: `Historial · ${product.name}`,
    body,
    wide: true,
    footer: '<button class="btn btn-ghost" type="button" data-close>Cerrar</button>',
  });
}

export async function openServiceConsumptionForm(service) {
  let allProducts;
  let currentItems;
  try {
    const [productsResponse, consumptionResponse] = await Promise.all([
      api.get('/api/inventory/products?include_inactive=1'),
      api.get(`/api/inventory/services/${service.id}/consumption`),
    ]);
    allProducts = productsResponse.data;
    currentItems = consumptionResponse.data.items || [];
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  if (!inventoryCategories.length) {
    try {
      await loadInventoryCategories();
    } catch (error) {
      console.error(error);
    }
  }

  const currentMap = new Map(currentItems.map((item) => [item.product_id, item.quantity]));
  const groups = new Map();
  allProducts.forEach((product) => {
    const key = product.category_name || 'Sin categoría';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(product);
  });

  const listHtml = [...groups.entries()].map(([categoryName, items]) => `
    <div class="consumption-group">
      <div class="consumption-group-title">${escapeHtml(categoryName)}</div>
      ${items.map((product) => {
        const selected = currentMap.has(product.id);
        const quantity = selected ? Number(currentMap.get(product.id)) : 1;
        return `
          <label class="consumption-row" data-search="${escapeHtml(`${product.name} ${product.brand || ''} ${product.reference || ''}`.toLowerCase())}">
            <input class="consumption-check" type="checkbox" data-product="${product.id}" ${selected ? 'checked' : ''}>
            <span class="consumption-name">
              <strong>${escapeHtml(product.name)}</strong>
              <small>${escapeHtml([product.brand, product.unit, product.active === 0 ? 'inactivo' : ''].filter(Boolean).join(' · '))}</small>
            </span>
            <input class="consumption-qty" type="number" min="0.001" step="0.001"
                   value="${quantity}" data-qty="${product.id}" ${selected ? '' : 'disabled'}>
          </label>`;
      }).join('')}
    </div>`).join('');

  const body = `
    <div class="form-note">
      Servicio: <strong>${escapeHtml(service.name)}</strong>.
      Al cobrar este servicio en el TPV se descontarán las cantidades marcadas.
    </div>
    <input type="search" id="consumption-search" class="search consumption-search"
           placeholder="Buscar producto o marca…" autocomplete="off">
    <div class="consumption-list" id="consumption-list">
      ${listHtml || '<div class="summary-empty">No hay productos activos en el inventario.</div>'}
    </div>`;

  openModal({
    title: 'Consumo estimado por servicio',
    wide: true,
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="consumption-save">Guardar consumo</button>`,
    onMount(el, close) {
      el.querySelectorAll('.consumption-row').forEach((row) => {
        const check = row.querySelector('.consumption-check');
        const quantity = row.querySelector('.consumption-qty');
        check.addEventListener('change', () => {
          quantity.disabled = !check.checked;
          if (check.checked && (!quantity.value || Number(quantity.value) <= 0)) {
            quantity.value = '1';
          }
        });
      });

      const search = el.querySelector('#consumption-search');
      search.addEventListener('input', () => {
        const term = search.value.trim().toLowerCase();
        el.querySelectorAll('.consumption-row').forEach((row) => {
          row.hidden = term && !row.dataset.search.includes(term);
        });
        el.querySelectorAll('.consumption-group').forEach((group) => {
          const visible = [...group.querySelectorAll('.consumption-row')]
            .some((row) => !row.hidden);
          group.hidden = !visible;
        });
      });

      el.querySelector('#consumption-save').addEventListener('click', async () => {
        const items = [];
        const checks = [...el.querySelectorAll('.consumption-check:checked')];
        for (const check of checks) {
          const productId = Number(check.dataset.product);
          const input = el.querySelector(`[data-qty="${productId}"]`);
          const quantity = Number(input.value);
          if (!quantity || quantity <= 0) {
            toast('Cada insumo marcado debe tener una cantidad mayor que cero.', 'error');
            input.focus();
            return;
          }
          items.push({ product_id: productId, quantity });
        }

        const button = el.querySelector('#consumption-save');
        button.disabled = true;
        try {
          await api.put(`/api/inventory/services/${service.id}/consumption`, { items });
          close();
          toast(items.length
            ? `Consumo de «${service.name}» actualizado (${items.length} insumos).`
            : `Consumo de «${service.name}» vaciado.`);
          await loadConsumptionPreview();
        } catch (error) {
          toast(error.message, 'error');
          button.disabled = false;
        }
      });
    },
  });
}
