import { api } from './api.js';
import { escapeHtml } from './utils.js';

const CATEGORY_LABELS = {
  manicura: 'Manicura',
  pedicura: 'Pedicura',
  semipermanente: 'Semipermanente',
  esculpidas: 'Esculpidas',
  packs: 'Packs',
  otros: 'Otros',
};

const FILTERS = [
  { value: 'todas', label: 'Todas' },
  { value: 'manicura', label: 'Manicura' },
  { value: 'pedicura', label: 'Pedicura' },
  { value: 'semipermanente', label: 'Semipermanente' },
  { value: 'esculpidas', label: 'Esculpidas' },
  { value: 'packs', label: 'Packs' },
  { value: 'otros', label: 'Otros' },
];

const state = {
  ideas: [],
  filter: 'todas',
};

const els = {
  filters: document.getElementById('ideas-filters'),
  gallery: document.getElementById('ideas-gallery'),
  modalRoot: document.getElementById('idea-modal-root'),
};

function categoryLabel(value) {
  return CATEGORY_LABELS[value] || value || 'Otros';
}

function formatPrice(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return '';
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(number);
}

function renderFilters() {
  els.filters.innerHTML = FILTERS.map((filter) => (
    `<button type="button" class="idea-filter ${filter.value === state.filter ? 'active' : ''}" data-category="${filter.value}" aria-pressed="${filter.value === state.filter}">${escapeHtml(filter.label)}</button>`
  )).join('');
}

function renderGallery() {
  const ideas = state.ideas.filter((idea) => (
    state.filter === 'todas' || idea.category === state.filter
  ));

  if (!ideas.length) {
    els.gallery.innerHTML = '<p class="ideas-empty">Todavía no hay ideas publicadas en esta categoría. Vuelve pronto o reserva tu cita para inspiraciones personalizadas.</p>';
    return;
  }

  els.gallery.innerHTML = ideas.map((idea) => {
    const media = idea.image_url
      ? `<img src="${escapeHtml(idea.image_url)}" alt="${escapeHtml(idea.title)}" loading="lazy">`
      : '<span class="idea-card-placeholder">Sin foto</span>';
    const description = idea.description
      ? `<span class="idea-card-desc">${escapeHtml(idea.description)}</span>`
      : '';
    return `<button type="button" class="idea-card" data-id="${Number(idea.id)}" aria-label="Ver detalle de ${escapeHtml(idea.title)}">
      <span class="idea-card-media">${media}</span>
      <span class="idea-card-body">
        <span class="idea-card-cat">${escapeHtml(categoryLabel(idea.category))}</span>
        <span class="idea-card-title">${escapeHtml(idea.title)}</span>
        ${description}
        <span class="idea-card-meta">
          <span>${idea.service_name ? escapeHtml(idea.service_name) : 'Idea de inspiración'}</span>
          <span>Ampliar →</span>
        </span>
      </span>
    </button>`;
  }).join('');
}

function bookingUrl(idea) {
  const params = new URLSearchParams();
  params.set('idea_title', idea.title || 'Idea de galería');
  if (idea.service_id) params.set('service_id', String(idea.service_id));
  return `/reservar?${params.toString()}`;
}

function closeModal(overlay, onKeydown) {
  if (overlay && overlay.isConnected) overlay.remove();
  document.removeEventListener('keydown', onKeydown);
  document.body.style.overflow = '';
}

function openIdeaModal(idea) {
  els.modalRoot.innerHTML = '';
  const overlay = document.createElement('div');
  overlay.className = 'idea-modal-overlay';
  const media = idea.image_url
    ? `<img src="${escapeHtml(idea.image_url)}" alt="${escapeHtml(idea.title)}">`
    : '<span class="idea-card-placeholder">Sin foto</span>';
  const description = idea.description
    ? escapeHtml(idea.description)
    : 'Trabajo realizado en Paula Andrea Nails &amp; Spa.';
  const servicePrice = formatPrice(idea.service_price);
  const serviceBlock = idea.service_name
    ? `<p class="idea-modal-service">Servicio relacionado: <strong>${escapeHtml(idea.service_name)}</strong>${servicePrice ? ` · ${escapeHtml(servicePrice)}` : ''}</p>`
    : '';

  overlay.innerHTML = `
    <div class="idea-modal" role="dialog" aria-modal="true" aria-labelledby="idea-modal-title">
      <button type="button" class="idea-modal-close" data-close aria-label="Cerrar">✕</button>
      <div class="idea-modal-media">${media}</div>
      <div class="idea-modal-content">
        <span class="idea-modal-cat">${escapeHtml(categoryLabel(idea.category))}</span>
        <h2 id="idea-modal-title">${escapeHtml(idea.title)}</h2>
        <p class="idea-modal-desc">${description}</p>
        ${serviceBlock}
        <div class="idea-modal-actions">
          <a class="btn btn-primary btn-block" href="${escapeHtml(bookingUrl(idea))}">Reservar con esta idea</a>
          <p class="idea-modal-note">Te llevaremos a la reserva con esta idea como referencia.</p>
        </div>
      </div>
    </div>`;

  const onKeydown = (event) => {
    if (event.key === 'Escape') closeModal(overlay, onKeydown);
  };

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay || event.target.closest('[data-close]')) {
      closeModal(overlay, onKeydown);
    }
  });
  document.addEventListener('keydown', onKeydown);
  els.modalRoot.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  const closeButton = overlay.querySelector('.idea-modal-close');
  if (closeButton) closeButton.focus({ preventScroll: true });
}

async function init() {
  renderFilters();
  els.filters.addEventListener('click', (event) => {
    const button = event.target.closest('.idea-filter');
    if (!button) return;
    state.filter = button.dataset.category || 'todas';
    renderFilters();
    renderGallery();
  });

  els.gallery.addEventListener('click', (event) => {
    const card = event.target.closest('.idea-card');
    if (!card) return;
    const idea = state.ideas.find((item) => item.id === Number(card.dataset.id));
    if (idea) openIdeaModal(idea);
  });

  try {
    const response = await api.get('/api/ideas');
    state.ideas = Array.isArray(response.data) ? response.data : [];
    renderGallery();
  } catch (error) {
    els.gallery.innerHTML = `<p class="ideas-empty">${escapeHtml(error.message || 'No se pudieron cargar las ideas.')}</p>`;
  }
}

init();
