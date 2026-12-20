import { api } from './api.js';
import { state, loadCatalog, refreshServices } from './state.js';
import {
  escapeHtml, money, openModal, toast, confirmDialog, debounce,
} from './utils.js';
import { openServiceConsumptionForm } from './inventory.js';

let bound = false;
let searchTerm = '';
let categorySlug = 'all';

export function initServices() {
  if (bound) return;
  bound = true;

  document.getElementById('service-new').addEventListener('click', () => openServiceForm());
  document.getElementById('service-category-filter').addEventListener('change', (event) => {
    categorySlug = event.target.value;
    renderServices();
  });
  document.getElementById('service-search').addEventListener('input', debounce((event) => {
    searchTerm = event.target.value.trim().toLowerCase();
    renderServices();
  }, 180));
}

function renderCategoryFilter() {
  const select = document.getElementById('service-category-filter');
  const current = select.value || 'all';
  select.innerHTML = '<option value="all">Todas las categorías</option>' + state.categories
    .map((category) => `<option value="${escapeHtml(category.slug)}">${escapeHtml(category.name)}</option>`)
    .join('');
  select.value = current;
}

export async function renderServices() {
  await loadCatalog();
  if (!state.categories.length) return;
  renderCategoryFilter();

  const visible = state.services.filter((service) => {
    const matchesCategory = categorySlug === 'all' || service.category_slug === categorySlug;
    const haystack = `${service.name} ${service.description || ''}`.toLowerCase();
    const matchesSearch = !searchTerm || haystack.includes(searchTerm);
    return matchesCategory && matchesSearch;
  });

  const tbody = document.querySelector('#services-table tbody');
  const empty = document.getElementById('services-empty');
  empty.hidden = visible.length > 0;

  tbody.innerHTML = visible.map((service) => `
    <tr>
      <td>
        <div class="cell-main">${escapeHtml(service.name)}</div>
        ${service.description ? `<div class="cell-sub">${escapeHtml(service.description)}</div>` : ''}
      </td>
      <td>${escapeHtml(service.category_name)}</td>
      <td class="num">${service.duration_minutes} min</td>
      <td class="num">${Number(service.vat_rate)} %</td>
      <td class="num"><strong>${money(service.price)}</strong></td>
      <td>${service.active
        ? '<span class="badge badge-green">Activo</span>'
        : '<span class="badge badge-gray">Inactivo</span>'}</td>
      <td class="actions">
        <div class="row-actions">
          <button class="link-btn" data-edit="${service.id}">Editar</button>
          <button class="link-btn" data-consumption="${service.id}">Insumos</button>
          <button class="link-btn" data-toggle="${service.id}">${service.active ? 'Desactivar' : 'Activar'}</button>
          <button class="link-btn danger" data-delete="${service.id}">Eliminar</button>
        </div>
      </td>
    </tr>`).join('');

  tbody.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const service = state.services.find((item) => item.id === Number(button.dataset.edit));
      if (service) openServiceForm(service);
    });
  });
  tbody.querySelectorAll('[data-consumption]').forEach((button) => {
    button.addEventListener('click', () => {
      const service = state.services.find((item) => item.id === Number(button.dataset.consumption));
      if (service) openServiceConsumptionForm(service);
    });
  });
  tbody.querySelectorAll('[data-toggle]').forEach((button) => {
    button.addEventListener('click', () => toggleService(Number(button.dataset.toggle)));
  });
  tbody.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', () => deleteService(Number(button.dataset.delete)));
  });
}

export function openServiceForm(service = null) {
  const isEdit = Boolean(service);
  const categoryOptions = state.categories
    .map((category) => `<option value="${category.id}" ${Number(service?.category_id) === category.id ? 'selected' : ''}>${escapeHtml(category.name)}</option>`)
    .join('');
  const vatOptions = [21, 10, 4, 0]
    .map((rate) => `<option value="${rate}" ${Number(service?.vat_rate ?? 21) === rate ? 'selected' : ''}>${rate} %</option>`)
    .join('');

  const body = `
    <form id="service-form" class="form-grid">
      <label class="span-2">Nombre del servicio
        <input name="name" type="text" maxlength="150" required value="${escapeHtml(service?.name || '')}" placeholder="Ej. Manicura semipermanente">
      </label>
      <label>Categoría
        <select name="category_id" required>${categoryOptions}</select>
      </label>
      <label>IVA aplicado
        <select name="vat_rate" required>${vatOptions}</select>
      </label>
      <label>Precio PVP (IVA incluido, €)
        <input name="price" type="number" min="0" max="10000" step="0.01" required value="${Number(service?.price ?? 0).toFixed(2)}">
      </label>
      <label>Duración (minutos)
        <input name="duration_minutes" type="number" min="5" max="600" step="5" required value="${service?.duration_minutes ?? 30}">
      </label>
      <label class="span-2">Descripción
        <textarea name="description" rows="2" maxlength="400" placeholder="Detalle del servicio…">${escapeHtml(service?.description || '')}</textarea>
      </label>
      <label class="span-2" style="flex-direction:row;align-items:center;gap:10px">
        <input name="active" type="checkbox" style="width:16px;height:16px" ${service?.active === 0 ? '' : 'checked'}>
        Servicio activo (visible en agenda y TPV)
      </label>
    </form>`;

  openModal({
    title: isEdit ? 'Editar servicio' : 'Nuevo servicio',
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="service-save">Guardar servicio</button>`,
    onMount(el, close) {
      el.querySelector('#service-save').addEventListener('click', async () => {
        const form = el.querySelector('#service-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const payload = {
          name: String(data.get('name') || '').trim(),
          category_id: Number(data.get('category_id')),
          vat_rate: Number(data.get('vat_rate')),
          price: Number(data.get('price')),
          duration_minutes: Number(data.get('duration_minutes')),
          description: String(data.get('description') || '').trim(),
          active: data.get('active') === 'on',
        };
        const button = el.querySelector('#service-save');
        button.disabled = true;
        try {
          if (isEdit) await api.put(`/api/services/${service.id}`, payload);
          else await api.post('/api/services', payload);
          await refreshServices();
          close();
          await renderServices();
          document.dispatchEvent(new CustomEvent('catalog:updated'));
          toast(isEdit ? 'Servicio actualizado.' : 'Servicio creado.');
        } catch (error) {
          toast(error.message, 'error');
          button.disabled = false;
        }
      });
    },
  });
}

async function toggleService(id) {
  try {
    await api.patch(`/api/services/${id}/toggle`);
    await refreshServices();
    await renderServices();
    document.dispatchEvent(new CustomEvent('catalog:updated'));
    toast('Estado del servicio actualizado.');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function deleteService(id) {
  const service = state.services.find((item) => item.id === id);
  const confirmed = await confirmDialog(
    `¿Eliminar «${service?.name || 'servicio'}» del catálogo? Si tiene historial, se desactivará.`,
    { title: 'Eliminar servicio', confirmText: 'Eliminar', danger: true }
  );
  if (!confirmed) return;
  try {
    const response = await api.del(`/api/services/${id}`);
    await refreshServices();
    await renderServices();
    document.dispatchEvent(new CustomEvent('catalog:updated'));
    toast(response.message || 'Servicio eliminado.');
  } catch (error) {
    toast(error.message, 'error');
  }
}
