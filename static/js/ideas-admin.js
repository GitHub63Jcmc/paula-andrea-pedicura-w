import { api } from './api.js';
import { state, loadCatalog } from './state.js';
import {
  escapeHtml, openModal, toast, confirmDialog, debounce,
} from './utils.js';

const CATEGORIES = [
  { value: 'manicura', label: 'Manicura' },
  { value: 'pedicura', label: 'Pedicura' },
  { value: 'semipermanente', label: 'Semipermanente' },
  { value: 'esculpidas', label: 'Esculpidas' },
  { value: 'packs', label: 'Packs' },
  { value: 'otros', label: 'Otros' },
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

let bound = false;
let ideas = [];
let searchTerm = '';
let categoryFilter = 'all';

function categoryLabel(value) {
  const found = CATEGORIES.find((item) => item.value === value);
  return found ? found.label : (value || 'Otros');
}

export function initIdeasAdmin() {
  if (bound) return;
  bound = true;

  document.getElementById('ideas-new').addEventListener('click', () => openIdeaForm());
  document.getElementById('ideas-category-filter').addEventListener('change', (event) => {
    categoryFilter = event.target.value;
    renderIdeasTable();
  });
  document.getElementById('ideas-search').addEventListener('input', debounce((event) => {
    searchTerm = event.target.value.trim().toLowerCase();
    renderIdeasTable();
  }, 180));
}

function renderIdeasTable() {
  const tbody = document.querySelector('#ideas-table tbody');
  const empty = document.getElementById('ideas-empty');
  const visible = ideas.filter((idea) => {
    const matchesCategory = categoryFilter === 'all' || idea.category === categoryFilter;
    const haystack = [
      idea.title,
      idea.description || '',
      idea.service_name || '',
      categoryLabel(idea.category),
    ].join(' ').toLowerCase();
    const matchesSearch = !searchTerm || haystack.includes(searchTerm);
    return matchesCategory && matchesSearch;
  });

  empty.hidden = visible.length > 0;
  tbody.innerHTML = visible.map((idea) => {
    const thumb = idea.image_url
      ? `<img src="${escapeHtml(idea.image_url)}" alt="${escapeHtml(idea.title)}" loading="lazy">`
      : '<span class="idea-thumb-placeholder">Sin foto</span>';
    const description = idea.description
      ? `<div class="cell-sub idea-desc">${escapeHtml(idea.description)}</div>`
      : '';
    return `<tr>
      <td><div class="idea-thumb">${thumb}</div></td>
      <td>
        <div class="cell-main">${escapeHtml(idea.title)}</div>
        <div class="cell-sub">${escapeHtml(categoryLabel(idea.category))}</div>
        ${description}
      </td>
      <td>${idea.service_name ? escapeHtml(idea.service_name) : '<span class="muted">—</span>'}</td>
      <td class="num">${Number(idea.sort_order) || 0}</td>
      <td>${idea.is_active
        ? '<span class="badge badge-green">Visible</span>'
        : '<span class="badge badge-gray">Oculta</span>'}</td>
      <td class="actions">
        <div class="row-actions">
          <button class="link-btn" data-edit="${idea.id}">Editar</button>
          <button class="link-btn" data-toggle="${idea.id}">${idea.is_active ? 'Ocultar' : 'Mostrar'}</button>
          <button class="link-btn danger" data-delete="${idea.id}">Eliminar</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const idea = ideas.find((item) => item.id === Number(button.dataset.edit));
      if (idea) openIdeaForm(idea);
    });
  });
  tbody.querySelectorAll('[data-toggle]').forEach((button) => {
    button.addEventListener('click', () => toggleIdea(Number(button.dataset.toggle)));
  });
  tbody.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', () => deleteIdea(Number(button.dataset.delete)));
  });
}

export async function renderIdeasAdmin() {
  await loadCatalog();
  const response = await api.get('/api/ideas/manage');
  ideas = Array.isArray(response.data) ? response.data : [];
  renderIdeasTable();
}

export async function openIdeaForm(idea = null) {
  await loadCatalog();
  const isEdit = Boolean(idea);
  const categoryOptions = CATEGORIES.map((category) => (
    `<option value="${category.value}" ${idea?.category === category.value ? 'selected' : ''}>${escapeHtml(category.label)}</option>`
  )).join('');
  const serviceOptions = state.services.map((service) => (
    `<option value="${service.id}" ${Number(idea?.service_id) === Number(service.id) ? 'selected' : ''}>${escapeHtml(service.name)}</option>`
  )).join('');
  const currentImage = isEdit && idea.image_url
    ? `<div class="idea-form-current">
        <img src="${escapeHtml(idea.image_url)}" alt="${escapeHtml(idea.title)}">
        <span>Imagen actual. Selecciona otra para reemplazarla.</span>
      </div>`
    : '';

  const body = `
    <form id="idea-form" class="form-grid" enctype="multipart/form-data">
      <label class="span-2">Título de la idea
        <input name="title" type="text" maxlength="150" required value="${escapeHtml(idea?.title || '')}" placeholder="Ej. Manicura francesa con brillo">
      </label>
      <label>Categoría
        <select name="category" required>${categoryOptions}</select>
      </label>
      <label>Orden en la galería
        <input name="sort_order" type="number" min="0" max="100000" step="1" required value="${Number(idea?.sort_order) || 0}">
      </label>
      <label class="span-2">Servicio relacionado (opcional)
        <select name="service_id">
          <option value="">Sin servicio relacionado</option>
          ${serviceOptions}
        </select>
      </label>
      <label class="span-2">Descripción
        <textarea name="description" rows="3" maxlength="800" placeholder="Detalles del diseño, colores, técnica…">${escapeHtml(idea?.description || '')}</textarea>
      </label>
      <div class="span-2">
        ${currentImage}
        <label>Imagen ${isEdit ? '(opcional, reemplaza la actual)' : ''}
          <input name="image" id="idea-image-input" type="file" accept="image/jpeg,image/png,image/webp" ${isEdit ? '' : 'required'}>
          <span class="hint-inline">JPG, PNG o WebP · máximo 5 MB.</span>
        </label>
        <div class="idea-image-preview" id="idea-image-preview" hidden>
          <img alt="Previsualización de la nueva imagen">
        </div>
      </div>
      <label class="span-2" style="flex-direction:row;align-items:center;gap:10px">
        <input name="is_active" type="checkbox" style="width:16px;height:16px" ${!idea || idea.is_active ? 'checked' : ''}>
        Visible en la galería pública
      </label>
    </form>`;

  let previewUrl = null;
  const revokePreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
  };

  openModal({
    title: isEdit ? 'Editar idea' : 'Nueva idea',
    body,
    footer: `
      <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary" type="button" id="idea-save">Guardar idea</button>`,
    onClose: revokePreview,
    onMount(el, close) {
      const fileInput = el.querySelector('#idea-image-input');
      const preview = el.querySelector('#idea-image-preview');
      const previewImg = preview.querySelector('img');
      fileInput.addEventListener('change', () => {
        revokePreview();
        const file = fileInput.files && fileInput.files[0];
        if (!file) {
          preview.hidden = true;
          previewImg.removeAttribute('src');
          return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
          toast('La imagen no puede superar 5 MB.', 'error');
          fileInput.value = '';
          preview.hidden = true;
          previewImg.removeAttribute('src');
          return;
        }
        previewUrl = URL.createObjectURL(file);
        previewImg.src = previewUrl;
        preview.hidden = false;
      });

      el.querySelector('#idea-save').addEventListener('click', async () => {
        const form = el.querySelector('#idea-form');
        if (!form.reportValidity()) return;
        const button = el.querySelector('#idea-save');
        const data = new FormData(form);
        data.set('is_active', form.querySelector('[name="is_active"]').checked ? '1' : '0');
        if (!fileInput.files || !fileInput.files.length) {
          data.delete('image');
        } else if (fileInput.files[0].size > MAX_IMAGE_BYTES) {
          toast('La imagen no puede superar 5 MB.', 'error');
          return;
        }
        button.disabled = true;
        try {
          if (isEdit) await api.put(`/api/ideas/manage/${idea.id}`, data);
          else await api.post('/api/ideas/manage', data);
          await renderIdeasAdmin();
          close();
          toast(isEdit ? 'Idea actualizada.' : 'Idea creada.');
        } catch (error) {
          toast(error.message, 'error');
          button.disabled = false;
        }
      });
    },
  });
}

async function toggleIdea(id) {
  try {
    await api.patch(`/api/ideas/manage/${id}/toggle`);
    await renderIdeasAdmin();
    toast('Visibilidad de la idea actualizada.');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function deleteIdea(id) {
  const idea = ideas.find((item) => item.id === id);
  const confirmed = await confirmDialog(
    `¿Eliminar la idea «${idea?.title || ''}»? También se borrará su imagen.`,
    { title: 'Eliminar idea', confirmText: 'Eliminar', danger: true }
  );
  if (!confirmed) return;
  try {
    await api.del(`/api/ideas/manage/${id}`);
    await renderIdeasAdmin();
    toast('Idea eliminada.');
  } catch (error) {
    toast(error.message, 'error');
  }
}
