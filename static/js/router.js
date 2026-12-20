const listeners = new Set();
let current = null;

const TITLES = {
  agenda: 'Agenda',
  tpv: 'TPV',
  clients: 'Clientes',
  services: 'Servicios',
  ideas: 'Ideas',
  inventory: 'Inventario',
  sales: 'Ventas',
  cash: 'Caja',
  settings: 'Ajustes',
};

export function navigate(view) {
  if (!view) return;
  const changed = current !== view;
  current = view;

  document.querySelectorAll('.view').forEach((section) => {
    section.classList.toggle('active', section.id === `view-${view}`);
  });
  document.querySelectorAll('.nav-item').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  document.title = `${TITLES[view] || 'Gestión'} · Paula Andrea Nails & Spa`;
  window.scrollTo({ top: 0, behavior: 'smooth' });

  listeners.forEach((listener) => {
    try {
      listener(view, changed);
    } catch (error) {
      console.error(error);
    }
  });
}

export function onNavigate(listener) {
  listeners.add(listener);
}

export function currentView() {
  return current;
}
