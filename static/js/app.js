import { loadCatalog, loadClients, loadSettings } from './state.js';
import { navigate, onNavigate } from './router.js';
import { initAgenda, renderAgenda } from './agenda.js';
import { initTpv, renderTpv } from './tpv.js';
import { initClients, renderClients } from './clients.js';
import { initServices, renderServices } from './services.js';
import { initIdeasAdmin, renderIdeasAdmin } from './ideas-admin.js';
import { initInventory, renderInventory } from './inventory.js';
import { initSales, renderSales } from './sales.js';
import { initCash, renderCash } from './cash.js';
import { initSettings, renderSettings } from './settings.js';
import { capitalize, formatDateLong, pad, toast } from './utils.js';

const renderers = {
  agenda: renderAgenda,
  tpv: renderTpv,
  clients: renderClients,
  services: renderServices,
  ideas: renderIdeasAdmin,
  inventory: renderInventory,
  sales: renderSales,
  cash: renderCash,
  settings: renderSettings,
};

function startClock() {
  const timeElement = document.querySelector('#clock .clock-time');
  const dateElement = document.querySelector('#clock .clock-date');
  const tick = () => {
    const now = new Date();
    timeElement.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    dateElement.textContent = capitalize(formatDateLong(now));
  };
  tick();
  setInterval(tick, 30000);
}

async function boot() {
  try {
    await Promise.all([loadCatalog(), loadClients(true), loadSettings()]);
  } catch (error) {
    const banner = document.getElementById('boot-error');
    banner.hidden = false;
    document.getElementById('boot-error-text').textContent = error.message;
    return;
  }

  initAgenda();
  initTpv();
  initClients();
  initServices();
  initIdeasAdmin();
  initInventory();
  initSales();
  initCash();
  initSettings();

  document.querySelectorAll('.nav-item').forEach((button) => {
    button.addEventListener('click', () => navigate(button.dataset.view));
  });

  onNavigate(async (view) => {
    const renderer = renderers[view];
    if (!renderer) return;
    try {
      await renderer();
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo cargar la vista.', 'error');
    }
  });

  startClock();
  navigate('agenda');
}

boot();
