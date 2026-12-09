/**
 * Catálogo de distribuidores reales en México, importador CSV de lista propia
 * y conector para APIs de distribuidores (Syscom México / Mercado Libre MX).
 *
 * Precios expresados en MXN (antes de IVA 16%) de referencia de mercado mexicano.
 */

export const VERIFIED_VENDORS = [
  {
    id: 'solamart',
    name: 'SolaMart México',
    tier: 'Mayoreo / Integrador',
    badge: 'Mejor precio',
    website: 'https://solamart.com.mx',
    searchBase: 'https://solamart.com.mx/?s=',
    updatedAt: 'Referencia 2026',
    panels: {
      'compact-450': { model: 'Longi / JA Solar 450W Mono', price: 2150, query: 'panel solar 450w' },
      'perc-550': { model: 'JA Solar / Risen 550W PERC', price: 2680, query: 'panel solar 550w' },
      'topcon-585': { model: 'Longi Hi-MO 6 / N-Type 585W', price: 2790, query: 'panel solar 585w' },
      'bifacial-620': { model: 'Longi Hi-MO 7 Bifacial 620W', price: 3150, query: 'panel solar 620w' },
    },
    inverters: {
      3: { model: 'Growatt MIN 3000TL-X 3kW Wi-Fi', price: 8900, query: 'inversor growatt 3kw' },
      5: { model: 'Growatt MIN 5000TL-X2 5kW Wi-Fi', price: 10400, query: 'inversor growatt 5kw' },
      6: { model: 'Growatt MIN 6000TL-X2 6kW Wi-Fi', price: 12800, query: 'inversor growatt 6kw' },
      8: { model: 'Solis 1P8K-4G 8kW Wi-Fi', price: 17900, query: 'inversor solis 8kw' },
      10: { model: 'Growatt MIN 10000TL-X 10kW', price: 21500, query: 'inversor growatt 10kw' },
      15: { model: 'Solis 3P15K-4G 15kW Trifásico', price: 32500, query: 'inversor solis 15kw' },
      20: { model: 'Solis 3P20K-4G 20kW Trifásico', price: 39800, query: 'inversor solis 20kw' },
      30: { model: 'Huawei SUN2000-30KTL 30kW', price: 54000, query: 'inversor 30kw' },
      micro2000: { model: 'Hoymiles HMS-2000-4T (4 paneles)', price: 5650, query: 'hoymiles 2000' },
      micro1000: { model: 'Hoymiles HMS-1000-2T (2 paneles)', price: 3850, query: 'hoymiles 1000' },
    },
  },
  {
    id: 'orum',
    name: 'Orum Energía / Inntecsol',
    tier: 'Distribuidor Nacional',
    badge: 'Envío nacional',
    website: 'https://orumenergia.com.mx',
    searchBase: 'https://orumenergia.com.mx/?s=',
    updatedAt: 'Referencia 2026',
    panels: {
      'compact-450': { model: 'JA Solar 450W Half-Cell', price: 2450, query: 'panel 450w' },
      'perc-550': { model: 'JA Solar 550W Mono-PERC', price: 3150, query: 'panel 550w' },
      'topcon-585': { model: 'Jinko Tiger Neo 585W N-Type', price: 3290, query: 'panel 585w' },
      'bifacial-620': { model: 'Canadian BiHiKu 620W Bifacial', price: 3650, query: 'panel 620w' },
    },
    inverters: {
      3: { model: 'Growatt MIN 3000TL-X 3kW', price: 9800, query: 'inversor 3kw' },
      5: { model: 'Growatt MIN 5000TL-X2 5kW', price: 11600, query: 'inversor 5kw' },
      6: { model: 'Growatt MIN 6000TL-X2 6kW', price: 13900, query: 'inversor 6kw' },
      8: { model: 'Solis 8kW On-Grid Wi-Fi', price: 19400, query: 'inversor 8kw' },
      10: { model: 'Growatt / Solis 10kW On-Grid', price: 23500, query: 'inversor 10kw' },
      15: { model: 'Solis 15kW Trifásico', price: 35900, query: 'inversor 15kw' },
      20: { model: 'Solis 20kW Trifásico', price: 43500, query: 'inversor 20kw' },
      30: { model: 'Solis / Huawei 30kW Trifásico', price: 59000, query: 'inversor 30kw' },
      micro2000: { model: 'Hoymiles HMS-2000-4T 2000W', price: 6200, query: 'microinversor hoymiles 2000' },
      micro1000: { model: 'Hoymiles HMS-1000-2T 1000W', price: 4200, query: 'microinversor hoymiles 1000' },
    },
  },
  {
    id: 'conermex',
    name: 'Conermex / SolarPowerAmerica',
    tier: 'Especialista FV',
    badge: 'Soporte técnico',
    website: 'https://conermex.com.mx',
    searchBase: 'https://conermex.com.mx/?s=',
    updatedAt: 'Referencia 2026',
    panels: {
      'compact-450': { model: 'Amerisolar / JA 450W Mono', price: 2650, query: 'panel solar 450w' },
      'perc-550': { model: 'JA Solar 550W PERC Tier 1', price: 3280, query: 'panel solar 550w' },
      'topcon-585': { model: 'OSDA / Amerisolar 585W N-Type', price: 3450, query: 'panel solar 585w' },
      'bifacial-620': { model: 'Bifacial N-Type 620W Doble Vidrio', price: 3890, query: 'panel solar 620w' },
    },
    inverters: {
      3: { model: 'Solis / Fronius 3kW Interconexión', price: 11200, query: 'inversor 3kw' },
      5: { model: 'Fronius Primo / Solis 5kW', price: 13900, query: 'inversor 5kw' },
      6: { model: 'Fronius Primo / Solis 6kW', price: 16400, query: 'inversor 6kw' },
      8: { model: 'Fronius Primo 8.2kW Wi-Fi', price: 22900, query: 'inversor 8kw' },
      10: { model: 'Solis / Fronius 10kW', price: 26800, query: 'inversor 10kw' },
      15: { model: 'Fronius Symo / Solis 15kW', price: 39500, query: 'inversor 15kw' },
      20: { model: 'Fronius Symo / Solis 20kW', price: 47800, query: 'inversor 20kw' },
      30: { model: 'Solis / Huawei 30kW', price: 63500, query: 'inversor 30kw' },
      micro2000: { model: 'Hoymiles HMS-2000-4T 2000W', price: 6500, query: 'hoymiles 2000' },
      micro1000: { model: 'Hoymiles HMS-1000-2T 1000W', price: 4450, query: 'hoymiles 1000' },
    },
  },
  {
    id: 'mercadolibre',
    name: 'Mercado Libre México',
    tier: 'Menudeo / Compra directa',
    badge: 'Envío directo',
    website: 'https://www.mercadolibre.com.mx',
    searchBase: 'https://listado.mercadolibre.com.mx/',
    updatedAt: 'Referencia 2026',
    panels: {
      'compact-450': { model: 'Panel Solar 450W Monocristalino', price: 2950, query: 'panel-solar-450w' },
      'perc-550': { model: 'Panel Solar 550W JA Solar / Longi', price: 3690, query: 'panel-solar-550w' },
      'topcon-585': { model: 'Panel Solar 585W N-Type TOPCon', price: 3850, query: 'panel-solar-585w' },
      'bifacial-620': { model: 'Panel Solar 620W Bifacial N-Type', price: 4250, query: 'panel-solar-620w-bifacial' },
    },
    inverters: {
      3: { model: 'Inversor Growatt 3kW Interconexión', price: 11800, query: 'inversor-growatt-3kw-interconexion' },
      5: { model: 'Inversor Growatt MIN 5000TL-X2 5kW', price: 13200, query: 'inversor-growatt-5kw-interconexion' },
      6: { model: 'Inversor Growatt 6kW On-Grid', price: 15800, query: 'inversor-growatt-6kw' },
      8: { model: 'Inversor Solis / Growatt 8kW', price: 21500, query: 'inversor-solar-8kw-interconexion' },
      10: { model: 'Inversor Growatt / Solis 10kW', price: 26500, query: 'inversor-solar-10kw-interconexion' },
      15: { model: 'Inversor Trifásico 15kW On-Grid', price: 39900, query: 'inversor-solar-15kw' },
      20: { model: 'Inversor Trifásico 20kW On-Grid', price: 48500, query: 'inversor-solar-20kw' },
      30: { model: 'Inversor Trifásico 30kW On-Grid', price: 66000, query: 'inversor-solar-30kw' },
      micro2000: { model: 'Microinversor Hoymiles HMS-2000-4T', price: 7500, query: 'microinversor-hoymiles-2000w' },
      micro1000: { model: 'Microinversor Hoymiles HMS-1000-2T', price: 4950, query: 'microinversor-hoymiles-1000w' },
    },
  },
];

const CUSTOM_STORAGE_KEY = 'solarcfe_custom_vendor_v1';

/**
 * Devuelve la lista de proveedores (incluyendo la lista CSV personalizada si existe).
 */
export function getAllVendors() {
  const custom = loadCustomVendor();
  return custom ? [custom, ...VERIFIED_VENDORS] : [...VERIFIED_VENDORS];
}

export function getVendorById(vendorId) {
  return getAllVendors().find((v) => v.id === vendorId) || VERIFIED_VENDORS[0];
}

/**
 * Obtiene el precio y modelo de un panel en el proveedor seleccionado (con margen opcional).
 */
export function getVendorPanelOffer(vendorId, panelId, marginPercent = 0) {
  const vendor = getVendorById(vendorId);
  const entry = vendor.panels?.[panelId] || VERIFIED_VENDORS[0].panels[panelId];
  const factor = 1 + (Math.max(0, Number(marginPercent) || 0) / 100);
  const finalPrice = Math.round(entry.price * factor);
  const url = entry.url || (vendor.searchBase ? vendor.searchBase + encodeURIComponent(entry.query || entry.model) : vendor.website);

  return {
    vendorId: vendor.id,
    vendorName: vendor.name,
    model: entry.model,
    basePrice: entry.price,
    price: finalPrice,
    url,
  };
}

/**
 * Obtiene el precio y modelo del inversor en el proveedor seleccionado (con margen opcional).
 */
export function getVendorInverterOffer(vendorId, inverter, marginPercent = 0) {
  const vendor = getVendorById(vendorId);
  const key =
    inverter.type === 'micro'
      ? inverter.capacityKw <= 1.0
        ? 'micro1000'
        : 'micro2000'
      : inverter.capacityKw;

  const entry = vendor.inverters?.[key] || VERIFIED_VENDORS[0].inverters[key] || {
    model: inverter.name,
    price: inverter.unitPriceMxn,
    query: inverter.name,
  };

  const factor = 1 + (Math.max(0, Number(marginPercent) || 0) / 100);
  const unitPrice = Math.round(entry.price * factor);
  const url = entry.url || (vendor.searchBase ? vendor.searchBase + encodeURIComponent(entry.query || entry.model) : vendor.website);

  return {
    vendorId: vendor.id,
    vendorName: vendor.name,
    model: entry.model,
    basePrice: entry.price,
    unitPrice,
    totalPrice: unitPrice * inverter.quantity,
    url,
  };
}

/* =========================================================
   LISTA PROPIA EN CSV (LOCALSTORAGE)
   ========================================================= */
export function loadCustomVendor() {
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveCustomVendor(vendorObj) {
  localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(vendorObj));
}

export function clearCustomVendor() {
  localStorage.removeItem(CUSTOM_STORAGE_KEY);
}

/**
 * Genera el contenido de una plantilla CSV lista para abrir en Excel.
 */
export function generateCsvTemplate() {
  const rows = [
    ['tipo', 'codigo', 'modelo', 'precio_mxn_sin_iva', 'url'],
    ['panel', 'compact-450', 'Mi Panel 450W Tier 1', '2200', 'https://tu-proveedor.mx/450w'],
    ['panel', 'perc-550', 'Mi Panel 550W PERC', '2650', 'https://tu-proveedor.mx/550w'],
    ['panel', 'topcon-585', 'Mi Panel 585W N-Type TOPCon', '2850', 'https://tu-proveedor.mx/585w'],
    ['panel', 'bifacial-620', 'Mi Panel 620W Bifacial', '3190', 'https://tu-proveedor.mx/620w'],
    ['inversor', '3', 'Inversor 3kW Wi-Fi', '8800', 'https://tu-proveedor.mx/inv-3kw'],
    ['inversor', '5', 'Inversor 5kW Wi-Fi', '10200', 'https://tu-proveedor.mx/inv-5kw'],
    ['inversor', '6', 'Inversor 6kW Wi-Fi', '12500', 'https://tu-proveedor.mx/inv-6kw'],
    ['inversor', '8', 'Inversor 8kW Wi-Fi', '17500', 'https://tu-proveedor.mx/inv-8kw'],
    ['inversor', '10', 'Inversor 10kW Wi-Fi', '21000', 'https://tu-proveedor.mx/inv-10kw'],
    ['inversor', 'micro2000', 'Microinversor 2000W 4-en-1', '5600', 'https://tu-proveedor.mx/micro-2000'],
    ['inversor', 'micro1000', 'Microinversor 1000W 2-en-1', '3800', 'https://tu-proveedor.mx/micro-1000'],
  ];
  return rows.map((r) => r.join(',')).join('\n');
}

/**
 * Parsea un archivo CSV subido por el usuario y construye un proveedor personalizado.
 */
export function parseVendorCsv(csvText, vendorName = 'Mi Lista de Precios') {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('El CSV debe tener encabezado y al menos un producto.');
  }

  // Clonar base de SolaMart para que los códigos no incluidos tengan respaldo
  const base = JSON.parse(JSON.stringify(VERIFIED_VENDORS[0]));
  const custom = {
    id: 'custom-csv',
    name: vendorName,
    tier: 'Lista propia (CSV)',
    badge: 'Personalizado',
    website: '',
    searchBase: '',
    updatedAt: new Date().toLocaleDateString('es-MX'),
    panels: base.panels,
    inverters: base.inverters,
  };

  let count = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 4) continue;
    const [tipo, codigo, modelo, precioStr, url = ''] = cols;
    const price = parseFloat(precioStr.replace(/[$,\s]/g, ''));
    if (!price || price <= 0) continue;

    if (tipo.toLowerCase() === 'panel' && custom.panels[codigo]) {
      custom.panels[codigo] = { model: modelo, price: Math.round(price), url };
      count++;
    } else if (tipo.toLowerCase() === 'inversor') {
      const invKey = isNaN(Number(codigo)) ? codigo : Number(codigo);
      custom.inverters[invKey] = { model: modelo, price: Math.round(price), url };
      count++;
    }
  }

  if (count === 0) {
    throw new Error('No se reconocieron códigos válidos. Descarga la plantilla CSV para ver el formato exacto.');
  }

  saveCustomVendor(custom);
  return { vendor: custom, importedCount: count };
}

/* =========================================================
   APIs EN VIVO VÍA BACKEND LOCAL (server.py)
   ========================================================= */
export async function searchSyscomLive({ clientId, clientSecret, query }) {
  const res = await fetch('/api/syscom/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret, query }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error consultando Syscom API');
  return data;
}
