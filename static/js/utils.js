/* Utilidades de fecha local, formato, UI y modales.
   Regla estricta: nunca se usa toISOString() ni new Date("YYYY-MM-DD"). */

const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DAY_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const STATUS = {
  pendiente: { label: 'Pendiente', className: 'badge-amber' },
  confirmada: { label: 'Confirmada', className: 'badge-green' },
  en_curso: { label: 'En curso', className: 'badge-blue' },
  completada: { label: 'Completada', className: 'badge-gold' },
  cancelada: { label: 'Cancelada', className: 'badge-danger' },
  no_presentada: { label: 'No presentada', className: 'badge-gray' },
};

export const PAYMENT_LABELS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', bizum: 'Bizum' };

export const pad = (value) => String(value).padStart(2, '0');

export function ymd(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseYmd(value) {
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function todayYmd() {
  return ymd(new Date());
}

export function addDays(date, amount) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + amount);
  return copy;
}

export function startOfWeek(date) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - offset);
  return copy;
}

export function timeToMinutes(value) {
  const [hours, minutes] = String(value).split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(minutes) {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function parseLocalDateTime(value) {
  const text = String(value).replace('T', ' ');
  const [datePart, timePart = '00:00:00'] = text.split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hours, minutes, seconds] = timePart.split(':').map(Number);
  return new Date(year, month - 1, day, hours || 0, minutes || 0, seconds || 0);
}

export function datetimeLocalValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function parseLocalInput(value) {
  if (!value) return null;
  const [datePart, timePart = '00:00'] = String(value).split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hours, minutes] = timePart.split(':').map(Number);
  return new Date(year, month - 1, day, hours || 0, minutes || 0);
}

export function formatTime(value) {
  if (!value) return '';
  const time = String(value).replace('T', ' ').split(' ')[1] || String(value);
  return time.slice(0, 5);
}

export function formatDate(value) {
  if (!value) return '—';
  const date = typeof value === 'string' ? parseLocalDateTime(value.length <= 10 ? `${value} 00:00:00` : value) : value;
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  return `${formatDate(value)} · ${formatTime(value)}`;
}

export function formatDateLong(date) {
  return `${DAY_NAMES[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

export function weekdayShort(date) {
  return DAY_SHORT[date.getDay()];
}

export function monthName(date) {
  return MONTHS[date.getMonth()];
}

export function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

export function money(value) {
  const number = Number(value) || 0;
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(number);
}

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

export function truncate(text, max = 60) {
  const value = String(text || '');
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function whatsappUrl(phone, message = '') {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '#';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 9 && digits.startsWith('0')) digits = `34${digits.slice(1)}`;
  else if (digits.length === 9) digits = `34${digits}`;
  const suffix = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${suffix}`;
}

export function statusBadge(status) {
  const meta = STATUS[status] || { label: status, className: 'badge-gray' };
  return `<span class="badge ${meta.className}">${escapeHtml(meta.label)}</span>`;
}

/* ---------------- Toasts ---------------- */
export function toast(message, type = 'success', timeout = 3800) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.textContent = message;
  root.appendChild(node);
  setTimeout(() => {
    node.style.transition = 'opacity .2s ease, transform .2s ease';
    node.style.opacity = '0';
    node.style.transform = 'translateY(8px)';
    setTimeout(() => node.remove(), 220);
  }, timeout);
}

/* ---------------- Modales ---------------- */
export function openModal({ title, body, footer = '', wide = false, onMount = null, onClose = null }) {
  const root = document.getElementById('modal-root');
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <header class="modal-head">
        <h2>${escapeHtml(title)}</h2>
        <button class="modal-close" type="button" data-close aria-label="Cerrar">✕</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;

  const close = () => {
    if (!overlay.isConnected) return;
    overlay.remove();
    if (!document.querySelector('.modal-overlay')) document.body.style.overflow = '';
    if (typeof onClose === 'function') onClose();
  };
  overlay._close = close;

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay || event.target.closest('[data-close]')) close();
  });

  root.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  const element = overlay.querySelector('.modal');
  if (typeof onMount === 'function') onMount(element, close);
  setTimeout(() => {
    const target = element.querySelector('input:not([type="hidden"]), select, textarea, button');
    if (target) target.focus({ preventScroll: true });
  }, 40);
  return { el: element, close, overlay };
}

export function confirmDialog(message, {
  title = 'Confirmar acción',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      close();
    };
    const { close } = openModal({
      title,
      body: `<p style="font-size:13.5px;line-height:1.55;color:var(--ink-soft)">${escapeHtml(message)}</p>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-cancel>${escapeHtml(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm>${escapeHtml(confirmText)}</button>`,
      onMount(el) {
        el.querySelector('[data-confirm]').addEventListener('click', () => finish(true));
        el.querySelector('[data-cancel]').addEventListener('click', () => finish(false));
      },
      onClose() {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      },
    });
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const overlays = document.querySelectorAll('.modal-overlay');
  if (!overlays.length) return;
  const top = overlays[overlays.length - 1];
  if (typeof top._close === 'function') top._close();
  else top.remove();
  if (!document.querySelector('.modal-overlay')) document.body.style.overflow = '';
});
