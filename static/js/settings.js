import { api } from './api.js';
import { state, loadSettings } from './state.js';
import { toast } from './utils.js';

const KEYS = [
  'salon_name', 'salon_nif', 'salon_address', 'salon_phone',
  'salon_email', 'ticket_footer', 'opening_time', 'closing_time',
];

let bound = false;

export function initSettings() {
  if (bound) return;
  bound = true;
  document.getElementById('settings-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {};
    KEYS.forEach((key) => {
      const input = document.getElementById(`setting-${key}`);
      if (input) payload[key] = input.value.trim();
    });
    const button = event.target.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const response = await api.put('/api/settings', payload);
      state.settings = response.data;
      toast('Ajustes guardados.');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
}

export async function renderSettings() {
  await loadSettings(true);
  KEYS.forEach((key) => {
    const input = document.getElementById(`setting-${key}`);
    if (!input) return;
    input.value = state.settings[key] ?? '';
  });
  const salonName = document.getElementById('setting-salon_name');
  if (!salonName.value) salonName.value = 'Paula Andrea Nails & Spa';
}
