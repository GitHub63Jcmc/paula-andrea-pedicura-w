import { api } from './api.js';

export const state = {
  services: [],
  categories: [],
  clients: [],
  settings: {},
};

export async function loadCatalog(force = false) {
  if (!force && state.services.length) return;
  const [services, categories] = await Promise.all([
    api.get('/api/services?active=all'),
    api.get('/api/categories'),
  ]);
  state.services = services.data;
  state.categories = categories.data;
}

export async function refreshServices() {
  const services = await api.get('/api/services?active=all');
  state.services = services.data;
}

export async function loadClients(force = false) {
  if (!force && state.clients.length) return;
  const response = await api.get('/api/clients');
  state.clients = response.data;
}

export async function refreshClients() {
  const response = await api.get('/api/clients');
  state.clients = response.data;
}

export async function loadSettings(force = false) {
  if (!force && Object.keys(state.settings).length) return;
  const response = await api.get('/api/settings');
  state.settings = response.data;
}

export function activeServices() {
  return state.services.filter((service) => service.active === 1);
}

export function serviceById(id) {
  return state.services.find((service) => service.id === Number(id)) || null;
}

export function clientById(id) {
  return state.clients.find((client) => client.id === Number(id)) || null;
}

export function categoryById(id) {
  return state.categories.find((category) => category.id === Number(id)) || null;
}
