// app/lib/api.js
// Client-side fetch helper used by all page components

// next/link and useRouter automatically prepend basePath, but fetch() does not.
// NEXT_PUBLIC_BASE_PATH is set in next.config.mjs env{} so it stays in sync.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

async function apiFetch(path, options = {}) {
  if (path.includes('/undefined') || path.includes('/null')) {
    return Promise.reject(new Error('Invalid or missing ID parameter'));
  }

  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Farmers
  getFarmers: (params = {}) => apiFetch('/api/farmers?' + new URLSearchParams(params)),
  getFarmer: (id) => id ? apiFetch(`/api/farmers/${id}`) : Promise.reject(new Error('Farmer ID required')),
  createFarmer: (data) => apiFetch('/api/farmers', { method: 'POST', body: data }),
  updateFarmer: (id, data) => id ? apiFetch(`/api/farmers/${id}`, { method: 'PUT', body: data }) : Promise.reject(new Error('Farmer ID required')),

  // FPOs
  getFpos: () => apiFetch('/api/fpos'),
  getFpo: (id) => id ? apiFetch(`/api/fpos/${id}`) : Promise.reject(new Error('FPO ID required')),
  createFpo: (data) => apiFetch('/api/fpos', { method: 'POST', body: data }),
  deleteFpo: (id) => id ? apiFetch(`/api/fpos/${id}`, { method: 'DELETE' }) : Promise.reject(new Error('FPO ID required')),

  // Crops & Seasons
  getCrops: () => apiFetch('/api/crops'),
  getSeasons: () => apiFetch('/api/seasons'),

  // Farmer Crop Seasons
  getFarmerCropSeasons: (farmerId) => farmerId ? apiFetch(`/api/farmer-crop-seasons?farmer_id=${farmerId}`) : Promise.reject(new Error('Farmer ID required')),
  createFarmerCropSeason: (data) => apiFetch('/api/farmer-crop-seasons', { method: 'POST', body: data }),
  deleteFarmerCropSeason: (id) => id ? apiFetch(`/api/farmer-crop-seasons/${id}`, { method: 'DELETE' }) : Promise.reject(new Error('Crop Season ID required')),

  // Farms
  getFarms: (farmerId) => farmerId ? apiFetch(`/api/farms?farmer_id=${farmerId}`) : Promise.reject(new Error('Farmer ID required')),
  getFarm: (id) => id ? apiFetch(`/api/farms/${id}`) : Promise.reject(new Error('Farm ID required')),
  createFarm: (data) => apiFetch('/api/farms', { method: 'POST', body: data }),
  updateFarmGeometry: (id, data) => id ? apiFetch(`/api/farms/${id}`, { method: 'PATCH', body: data }) : Promise.reject(new Error('Farm ID required')),
  deleteFarm: (id) => id ? apiFetch(`/api/farms/${id}`, { method: 'DELETE' }) : Promise.reject(new Error('Farm ID required')),

  // Produce
  getProduce: (params = {}) => apiFetch('/api/produce?' + new URLSearchParams(params)),
  getProduceRecords: (params = {}) => apiFetch('/api/produce?' + new URLSearchParams(params)),
  createProduce: (data) => apiFetch('/api/produce', { method: 'POST', body: data }),

  // Agro Waste
  getAgroWaste: (params = {}) => apiFetch('/api/agro-waste?' + new URLSearchParams(params)),
  createAgroWaste: (data) => apiFetch('/api/agro-waste', { method: 'POST', body: data }),

  // Advisories
  getAdvisories: () => apiFetch('/api/advisories'),
  createAdvisory: (data) => apiFetch('/api/advisories', { method: 'POST', body: data }),

  // Education
  getEducation: () => apiFetch('/api/education'),
  createEducation: (data) => apiFetch('/api/education', { method: 'POST', body: data }),

  // Schemes
  getSchemes: () => apiFetch('/api/schemes'),
  getGovtSchemes: () => apiFetch('/api/schemes'),
  createScheme: (data) => apiFetch('/api/schemes', { method: 'POST', body: data }),

  // Broadcasts
  getBroadcasts: () => apiFetch('/api/broadcasts'),
  createBroadcast: (data) => apiFetch('/api/broadcasts', { method: 'POST', body: data }),

  // Support Tickets
  getTickets: () => apiFetch('/api/support-tickets'),
  createTicket: (data) => apiFetch('/api/support-tickets', { method: 'POST', body: data }),
  getTicketAnswers: (id) => id ? apiFetch(`/api/support-tickets/${id}/answers`) : Promise.reject(new Error('Ticket ID required')),
  createAnswer: (id, data) => id ? apiFetch(`/api/support-tickets/${id}/answers`, { method: 'POST', body: data }) : Promise.reject(new Error('Ticket ID required')),
  resolveTicket: (id) => id ? apiFetch(`/api/support-tickets/${id}/resolve`, { method: 'POST' }) : Promise.reject(new Error('Ticket ID required')),

  // POP Library
  getPopLibrary: () => apiFetch('/api/pop-library'),
  createPop: (data) => apiFetch('/api/pop-library', { method: 'POST', body: data }),
  deletePop: (id) => id ? apiFetch(`/api/pop-library/${id}`, { method: 'DELETE' }) : Promise.reject(new Error('POP ID required')),

  // Directories
  getStorage: () => apiFetch('/api/directories/storage'),
  getEquipment: () => apiFetch('/api/directories/equipment'),
  getSoilLabs: () => apiFetch('/api/directories/soil-labs'),

  // Weather & AI
  getWeather: (farmerId) => farmerId ? apiFetch(`/api/weather/${farmerId}`) : Promise.reject(new Error('Farmer ID required')),
  getAiRecommendations: (farmerId) => farmerId ? apiFetch(`/api/ai-recommendations/${farmerId}`) : Promise.reject(new Error('Farmer ID required')),
  getLandRecords: (farmerId) => farmerId ? apiFetch(`/api/land-records/${farmerId}`) : Promise.reject(new Error('Farmer ID required')),

  // Dashboard stats
  getDashboardStats: () => apiFetch('/api/dashboard/stats'),
};
