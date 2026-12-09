/**
 * Controlador principal de SolarCFE (diseño Bento + ventanas flotantes).
 */

import { CFE_TARIFFS, DEMO_BILLS, MEXICAN_STATES, PANEL_CATALOG } from './cfeData.js';
import {
  buildDefaultQuoteItems,
  calculateQuoteTotals,
  calculateSolarSystem,
} from './solarEngine.js';
import { processBillFile } from './billParser.js';
import {
  clearCustomVendor,
  generateCsvTemplate,
  getAllVendors,
  getVendorById,
  getVendorInverterOffer,
  getVendorPanelOffer,
  loadCustomVendor,
  parseVendorCsv,
  searchSyscomLive,
} from './vendors.js';

const state = {
  kwhPeriod: 1210,
  billingCycle: 'bimestral',
  tariff: 'DAC',
  currentBillMxn: 8950,
  stateId: 'CMX',
  roofType: 'losa',
  targetMode: 'minimum',
  selectedPanelId: null,
  inverterType: 'string',
  vendorId: 'solamart',
  marginPercent: 0,
  labor: {
    enabled: true,
    perPanel: 550,
    electrical: 4500,
    engineering: 3000,
    logistics: 0,
  },
  discountPercent: 0,
  quoteItems: [],
  quoteCustomized: false,
  lastCalc: null,
  lastQuoteTotals: null,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const fmtMoney = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-MX');
const fmtNum = (n) => Math.round(Number(n) || 0).toLocaleString('es-MX');
const fmtShortMoney = (v) =>
  v >= 1000000 ? `$${(v / 1000000).toFixed(1)}M` : `$${Math.round(v / 1000)}k`;

function showToast(msg) {
  const toast = $('#toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2800);
}

/* =========================================================
   GESTIÓN DE VENTANAS FLOTANTES Y POPOVER
   ========================================================= */
function openModal(id) {
  closeAllModals();
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}

function closeAllModals() {
  $$('.modal-backdrop.open').forEach((m) => {
    m.classList.remove('open');
    m.setAttribute('aria-hidden', 'true');
  });
  document.body.classList.remove('modal-open');
}

function initFloatingWindows() {
  // Triggers con data-open-modal
  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open-modal]');
    if (opener) {
      openModal(opener.dataset.openModal);
      return;
    }

    if (e.target.closest('[data-close-modal]')) {
      closeAllModals();
      return;
    }

    // Cerrar al hacer clic en el fondo oscuro
    if (e.target.classList.contains('modal-backdrop')) {
      closeAllModals();
      return;
    }

    // Cerrar popover al hacer clic fuera
    const popover = $('#info-popover');
    if (
      popover &&
      !popover.classList.contains('hidden') &&
      !e.target.closest('#info-popover') &&
      !e.target.closest('#btn-info-popover')
    ) {
      popover.classList.add('hidden');
      $('#btn-info-popover')?.setAttribute('aria-expanded', 'false');
    }
  });

  // Tecla Escape cierra ventanas y popover
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals();
      $('#info-popover')?.classList.add('hidden');
      $('#btn-info-popover')?.setAttribute('aria-expanded', 'false');
    }
  });

  // Popover de información CFE
  $('#btn-info-popover')?.addEventListener('click', () => {
    const pop = $('#info-popover');
    const isHidden = pop.classList.toggle('hidden');
    $('#btn-info-popover').setAttribute('aria-expanded', String(!isHidden));
  });

  $('#close-popover')?.addEventListener('click', () => {
    $('#info-popover').classList.add('hidden');
    $('#btn-info-popover')?.setAttribute('aria-expanded', 'false');
  });

  // Tabs de gráficas
  $$('.chart-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.chart-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const view = tab.dataset.chartView;
      $('#chart-panel-bill').classList.toggle('hidden', view !== 'bill');
      $('#chart-panel-25y').classList.toggle('hidden', view !== '25y');
      $('#chart-title').textContent =
        view === 'bill' ? 'Recibo: Antes vs Después' : 'Ahorro acumulado a 25 años';
    });
  });

  // Tabs de Proveedores
  $$('.v-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.v-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.vendorTab;
      $$('.vtab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `vtab-${target}`));
    });
  });
}

/* =========================================================
   CONTROLES Y FORMULARIO
   ========================================================= */
function initControls() {
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  // Estados
  const stateSelect = $('#input-state');
  const sortedStates = [...MEXICAN_STATES].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  stateSelect.innerHTML = sortedStates
    .map((s) => `<option value="${s.id}" ${s.id === state.stateId ? 'selected' : ''}>${s.name} (${s.hsp} HSP)</option>`)
    .join('');

  // Botones de ejemplo (tanto en barra inferior como en modal de subida)
  const renderDemoButtons = (container) => {
    if (!container) return;
    container.innerHTML = DEMO_BILLS.map(
      (d, idx) =>
        `<button type="button" class="demo-btn ${idx === 0 ? 'active' : ''}" data-demo-id="${d.id}">${d.label}</button>`
    ).join('');

    container.addEventListener('click', (e) => {
      const btn = e.target.closest('.demo-btn');
      if (!btn) return;
      const demo = DEMO_BILLS.find((d) => d.id === btn.dataset.demoId);
      if (!demo) return;

      $$('.demo-btn').forEach((b) =>
        b.classList.toggle('active', b.dataset.demoId === demo.id)
      );
      applyBillData(demo.data);
      closeAllModals();
      showToast(`Ejemplo cargado: ${demo.label}`);
    });
  };

  renderDemoButtons($('#demo-buttons'));
  renderDemoButtons($('#modal-demo-buttons'));

  // Inputs del modal de datos
  $('#input-kwh').addEventListener('input', (e) => {
    state.kwhPeriod = Math.max(50, Number(e.target.value) || 0);
    state.quoteCustomized = false;
    recalculateAndRender();
  });

  $('#input-cycle').addEventListener('change', (e) => {
    state.billingCycle = e.target.value;
    state.quoteCustomized = false;
    recalculateAndRender();
  });

  $('#input-tariff').addEventListener('change', (e) => {
    state.tariff = e.target.value;
    state.selectedPanelId = null;
    state.quoteCustomized = false;
    recalculateAndRender();
  });

  $('#input-bill-mxn').addEventListener('input', (e) => {
    state.currentBillMxn = Math.max(0, Number(e.target.value) || 0);
    recalculateAndRender();
  });

  $('#input-state').addEventListener('change', (e) => {
    state.stateId = e.target.value;
    state.selectedPanelId = null;
    state.quoteCustomized = false;
    recalculateAndRender();
  });

  $('#input-roof').addEventListener('change', (e) => {
    state.roofType = e.target.value;
    state.selectedPanelId = null;
    state.quoteCustomized = false;
    recalculateAndRender();
  });

  $('#btn-apply-history').addEventListener('click', () => {
    const values = $$('#history-inputs input')
      .map((inp) => Number(inp.value))
      .filter((v) => v > 0);
    if (!values.length) {
      showToast('Ingresa al menos un consumo.');
      return;
    }
    const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
    state.kwhPeriod = avg;
    $('#input-kwh').value = avg;
    state.quoteCustomized = false;
    recalculateAndRender();
    showToast(`Promedio: ${avg} kWh`);
  });

  // Objetivo: solo obligatorio vs 100%
  $$('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.targetMode = btn.dataset.targetMode;
      state.quoteCustomized = false;
      recalculateAndRender();
    });
  });

  // Inversor
  $('#select-inverter-type').addEventListener('change', (e) => {
    state.inverterType = e.target.value;
    state.quoteCustomized = false;
    recalculateAndRender();
  });

  // Cotización
  $('#q-discount').addEventListener('input', (e) => {
    state.discountPercent = Math.max(0, Math.min(50, Number(e.target.value) || 0));
    renderQuoteTotalsAndCharts();
  });

  $('#btn-add-item').addEventListener('click', () => {
    state.quoteCustomized = true;
    state.quoteItems.push({
      id: 'custom-' + Date.now(),
      concept: 'Concepto adicional',
      unit: 'servicio',
      qty: 1,
      unitPrice: 2500,
    });
    renderQuoteTable();
    renderQuoteTotalsAndCharts();
  });

  $('#btn-reset-quote').addEventListener('click', () => {
    state.quoteCustomized = false;
    state.discountPercent = 0;
    $('#q-discount').value = 0;
    recalculateAndRender();
    showToast('Precios restaurados');
  });

  const handlePrint = () => {
    syncPrintHeader();
    window.print();
  };
  $('#btn-print-quote').addEventListener('click', handlePrint);
  $('#btn-quick-pdf').addEventListener('click', handlePrint);

  $('#btn-whatsapp').addEventListener('click', copyWhatsAppSummary);
  $('#btn-quick-wa').addEventListener('click', copyWhatsAppSummary);

  initVendorControls();
  initLaborControls();
  initUploadZone();
}

const LABOR_STORAGE_KEY = 'ecowatt_labor_v1';
const LABOR_PRESETS = {
  standard: { perPanel: 550, electrical: 4500, engineering: 3000, logistics: 0 },
  complex: { perPanel: 700, electrical: 5500, engineering: 3500, logistics: 1800 },
  scale: { perPanel: 380, electrical: 4000, engineering: 2500, logistics: 0 },
};

function initLaborControls() {
  try {
    const saved = JSON.parse(localStorage.getItem(LABOR_STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      state.labor = { ...state.labor, ...saved };
    }
  } catch {
    // ignore storage errors
  }

  const syncLaborInputs = () => {
    if ($('#labor-enabled')) $('#labor-enabled').checked = !!state.labor.enabled;
    if ($('#labor-per-panel')) $('#labor-per-panel').value = state.labor.perPanel;
    if ($('#labor-electrical')) $('#labor-electrical').value = state.labor.electrical;
    if ($('#labor-engineering')) $('#labor-engineering').value = state.labor.engineering;
    if ($('#labor-logistics')) $('#labor-logistics').value = state.labor.logistics;
  };
  syncLaborInputs();

  const saveAndRecalc = () => {
    try {
      localStorage.setItem(LABOR_STORAGE_KEY, JSON.stringify(state.labor));
    } catch {
      // ignore
    }
    state.quoteCustomized = false;
    recalculateAndRender();
  };

  $('#labor-enabled')?.addEventListener('change', (e) => {
    state.labor.enabled = e.target.checked;
    saveAndRecalc();
  });

  const bindNum = (sel, key) => {
    $(sel)?.addEventListener('input', (e) => {
      state.labor[key] = Math.max(0, Number(e.target.value) || 0);
      $$('#labor-presets .demo-btn').forEach((b) => b.classList.remove('active'));
      saveAndRecalc();
    });
  };

  bindNum('#labor-per-panel', 'perPanel');
  bindNum('#labor-electrical', 'electrical');
  bindNum('#labor-engineering', 'engineering');
  bindNum('#labor-logistics', 'logistics');

  $('#labor-presets')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-labor-preset]');
    if (!btn) return;
    const preset = LABOR_PRESETS[btn.dataset.laborPreset];
    if (!preset) return;
    $$('#labor-presets .demo-btn').forEach((b) => b.classList.toggle('active', b === btn));
    state.labor = { ...state.labor, enabled: true, ...preset };
    syncLaborInputs();
    saveAndRecalc();
    showToast(`Tarifa aplicada: ${btn.textContent}`);
  });
}

function initVendorControls() {
  // Margen comercial (%)
  $('#input-margin')?.addEventListener('input', (e) => {
    state.marginPercent = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    state.quoteCustomized = false;
    recalculateAndRender();
  });

  // Descargar plantilla CSV
  $('#btn-download-csv')?.addEventListener('click', () => {
    const csv = generateCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla_precios_solar.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Plantilla CSV descargada');
  });

  // Subir CSV
  $('#csv-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const statusBox = $('#csv-status');
    try {
      const text = await file.text();
      const name = $('#csv-vendor-name').value.trim() || 'Mi Lista de Precios';
      const { vendor, importedCount } = parseVendorCsv(text, name);
      state.vendorId = vendor.id;
      state.quoteCustomized = false;
      statusBox.className = 'parse-result ok';
      statusBox.textContent = `¡Listo! Se importaron ${importedCount} precios de "${vendor.name}".`;
      $('#btn-clear-csv').classList.remove('hidden');
      recalculateAndRender();
      showToast(`Lista CSV aplicada (${importedCount} equipos)`);
    } catch (err) {
      statusBox.className = 'parse-result err';
      statusBox.textContent = err.message;
    }
    e.target.value = '';
  });

  if (loadCustomVendor()) {
    $('#btn-clear-csv')?.classList.remove('hidden');
  }

  $('#btn-clear-csv')?.addEventListener('click', () => {
    clearCustomVendor();
    if (state.vendorId === 'custom-csv') state.vendorId = 'solamart';
    state.quoteCustomized = false;
    $('#btn-clear-csv').classList.add('hidden');
    $('#csv-status').classList.add('hidden');
    recalculateAndRender();
    showToast('Lista CSV eliminada');
  });

  // API Syscom
  $('#btn-syscom-search')?.addEventListener('click', async () => {
    const clientId = $('#syscom-id').value.trim();
    const clientSecret = $('#syscom-secret').value.trim();
    const query = $('#syscom-query').value.trim() || 'panel solar';
    const box = $('#api-results');
    box.classList.remove('hidden');
    box.innerHTML = `<div class="parse-result warn">Consultando Syscom México API...</div>`;

    try {
      const data = await searchSyscomLive({ clientId, clientSecret, query });
      renderLiveApiResults(data);
    } catch (err) {
      box.innerHTML = `<div class="parse-result err">${escapeHtml(err.message)}</div>`;
    }
  });
}

function renderLiveApiResults(data) {
  const box = $('#api-results');
  const items = data.items || [];
  if (!items.length) {
    box.innerHTML = `<div class="parse-result warn">Sin resultados en ${escapeHtml(data.source)}.</div>`;
    return;
  }

  box.innerHTML = items
    .map(
      (it, idx) => `
      <div class="api-item" data-api-idx="${idx}">
        <div>
          <div class="api-item-title">${escapeHtml(it.title)}</div>
          <div class="vendor-tier">${escapeHtml(data.source)}${it.stock != null ? ` · Stock: ${it.stock}` : ''}</div>
        </div>
        <div class="api-item-actions">
          <strong>${fmtMoney(it.priceMxn)}</strong>
          <button type="button" class="pill-btn pill-outline pill-xs" data-apply-live="panel" data-idx="${idx}">Usar en Panel</button>
          <button type="button" class="pill-btn pill-outline pill-xs" data-apply-live="inverter" data-idx="${idx}">Usar en Inversor</button>
          ${it.url ? `<a class="vendor-link" href="${escapeHtml(it.url)}" target="_blank" rel="noopener">↗</a>` : ''}
        </div>
      </div>
    `
    )
    .join('');

  box.querySelectorAll('[data-apply-live]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = items[Number(btn.dataset.idx)];
      const target = btn.dataset.applyLive;
      const rowId = target === 'panel' ? 'panels' : 'inverter';
      const row = state.quoteItems.find((r) => r.id === rowId);
      if (row && item) {
        state.quoteCustomized = true;
        row.concept = `${item.title} (${data.source})`;
        row.unitPrice = item.priceMxn;
        row.url = item.url || '';
        renderQuoteTable();
        renderQuoteTotalsAndCharts();
        showToast(`Precio aplicado a ${target === 'panel' ? 'Paneles' : 'Inversor'}`);
      }
    });
  });
}

function initUploadZone() {
  const dropzone = $('#dropzone');
  const fileInput = $('#file-input');

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleUploadedFile(file);
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleUploadedFile(file);
    fileInput.value = '';
  });
}

async function handleUploadedFile(file) {
  const progressBox = $('#parse-progress');
  const progressBar = $('#parse-bar');
  const statusText = $('#parse-status-text');
  const percentText = $('#parse-percent');
  const resultBox = $('#parse-result');

  progressBox.classList.remove('hidden');
  resultBox.classList.add('hidden');

  try {
    const res = await processBillFile(file, (pct, label) => {
      progressBar.style.width = `${pct}%`;
      percentText.textContent = `${pct}%`;
      statusText.textContent = label;
    });

    progressBox.classList.add('hidden');
    resultBox.classList.remove('hidden', 'ok', 'warn', 'err');

    if (res.detectedFields.length > 0) {
      applyBillData(res.data);
      resultBox.classList.add(res.confidence === 'alta' ? 'ok' : 'warn');
      resultBox.innerHTML = `<strong>Listo (${res.fileType}):</strong> ${res.detectedFields.join(' · ')}`;
      showToast('Recibo CFE analizado');
      setTimeout(() => closeAllModals(), 900);
    } else {
      resultBox.classList.add('warn');
      resultBox.innerHTML = `<strong>No se detectaron campos CFE.</strong> Ajusta tus datos en "Datos CFE".`;
    }
  } catch (err) {
    progressBox.classList.add('hidden');
    resultBox.classList.remove('hidden', 'ok', 'warn', 'err');
    resultBox.classList.add('err');
    resultBox.innerHTML = `<strong>Error:</strong> ${err.message}`;
  }
}

function applyBillData(data) {
  if (data.kwhPeriod) {
    state.kwhPeriod = data.kwhPeriod;
    $('#input-kwh').value = data.kwhPeriod;
  }
  if (data.billingCycle) {
    state.billingCycle = data.billingCycle;
    $('#input-cycle').value = data.billingCycle;
  }
  if (data.tariff && CFE_TARIFFS[data.tariff]) {
    state.tariff = data.tariff;
    $('#input-tariff').value = data.tariff;
  }
  if (typeof data.currentBillMxn === 'number') {
    state.currentBillMxn = data.currentBillMxn;
    $('#input-bill-mxn').value = data.currentBillMxn;
  }
  if (data.stateId) {
    state.stateId = data.stateId;
    $('#input-state').value = data.stateId;
  }
  if (data.roofType) {
    state.roofType = data.roofType;
    $('#input-roof').value = data.roofType;
  }
  if (data.clientName) $('#q-client-name').value = data.clientName;
  if (data.serviceNumber) $('#q-service-number').value = data.serviceNumber;
  if (Array.isArray(data.historyKwh)) {
    $$('#history-inputs input').forEach((inp, idx) => {
      inp.value = data.historyKwh[idx] || '';
    });
  }

  state.selectedPanelId = null;
  state.quoteCustomized = false;
  recalculateAndRender();
}

/* =========================================================
   CÁLCULO Y RENDERIZADO
   ========================================================= */
function recalculateAndRender() {
  const calc = calculateSolarSystem({
    kwhPeriod: state.kwhPeriod,
    billingCycle: state.billingCycle,
    tariff: state.tariff,
    stateId: state.stateId,
    roofType: state.roofType,
    currentBillMxn: state.currentBillMxn,
    selectedPanelId: state.selectedPanelId,
    inverterType: state.inverterType,
    targetMode: state.targetMode,
  });

  state.lastCalc = calc;

  if (!state.quoteCustomized) {
    state.quoteItems = buildDefaultQuoteItems(
      calc,
      { vendorId: state.vendorId, marginPercent: state.marginPercent },
      state.labor
    );
  }

  // Actualizar resumen de Mano de obra
  const laborPanelsSub = calc.panelCount * (Number(state.labor.perPanel) || 0);
  const laborFixedSub =
    (Number(state.labor.electrical) || 0) +
    (Number(state.labor.engineering) || 0) +
    (Number(state.labor.logistics) || 0);
  const laborTotal = state.labor.enabled ? laborPanelsSub + laborFixedSub : 0;

  if ($('#labor-panel-count')) $('#labor-panel-count').textContent = calc.panelCount;
  if ($('#labor-panels-subtotal')) $('#labor-panels-subtotal').textContent = fmtMoney(laborPanelsSub);
  if ($('#labor-fixed-subtotal')) $('#labor-fixed-subtotal').textContent = fmtMoney(laborFixedSub);
  if ($('#labor-total-preview')) {
    $('#labor-total-preview').textContent = state.labor.enabled
      ? `${fmtMoney(laborTotal)} MXN`
      : '$0 MXN (desactivada)';
  }
  if ($('#kpi-inv-sub')) {
    $('#kpi-inv-sub').textContent = state.labor.enabled
      ? 'Equipos + mano de obra'
      : 'Solo equipos';
  }
  if ($('#quote-labor-status')) {
    $('#quote-labor-status').innerHTML = state.labor.enabled
      ? `<strong>Mano de obra incluida:</strong> ${fmtMoney(laborTotal)} + IVA`
      : `<strong>Mano de obra:</strong> Excluida ($0)`;
  }

  const activeVendor = getVendorById(state.vendorId);
  const vendorBtn = $('#btn-active-vendor');
  if (vendorBtn) {
    vendorBtn.textContent = `${activeVendor.name.split(' ')[0]} ▾`;
  }

  const periodShort = calc.billingCycle === 'mensual' ? 'mes' : 'bim';
  const periodLong = calc.billingCycle === 'mensual' ? 'por mes' : 'por bimestre';

  // Barra de contexto compacta
  $('#ctx-kwh').textContent = `${fmtNum(calc.kwhPeriod)} kWh`;
  $('#ctx-tariff').textContent = `Tarifa ${state.tariff}`;
  $('#ctx-state').textContent = `${calc.state.name} · ${calc.state.hsp} HSP`;
  $('#ctx-bill').textContent = `${fmtMoney(calc.actualBillMxn)} / ${periodShort}`;
  $('#state-hsp-hint').textContent = `${calc.state.name} · ${calc.state.hsp} HSP · ${fmtNum(calc.kwhAnnual)} kWh/año`;

  // Popover de información CFE
  $('#popover-tariff-title').textContent = calc.exitsDac
    ? 'Sales de Tarifa DAC 🎉'
    : CFE_TARIFFS[state.tariff].name;
  $('#popover-tariff-body').textContent = calc.exitsDac
    ? `Al generar ${fmtNum(calc.periodGenerationKwh)} kWh/${periodShort}, sales de tarifa DAC (sin subsidio) y pagas solo el mínimo doméstico (~${fmtMoney(calc.mandatory.minCostMxn)}/${periodShort}).`
    : calc.mandatory.detail;

  // 4 KPIs
  $('#kpi-panels').textContent = `${calc.panelCount} paneles`;
  $('#kpi-kwp').textContent = `${calc.installedKwp} kWp`;
  $('#kpi-panel-name').textContent = calc.panel.name;

  $('#kpi-new-bill').textContent = fmtMoney(calc.newBillMxn);
  $('#kpi-period-sub').textContent = periodLong;
  $('#kpi-dac-badge').textContent = calc.exitsDac ? 'Sale de DAC' : 'Solo obligatorio';

  $('#kpi-annual-savings').textContent = fmtMoney(calc.annualSavingsMxn);
  $('#kpi-savings-pct').textContent = `Ahorra ${calc.savingsPercent}%`;

  // Tarjeta Sistema Seleccionado
  const isRec = calc.panel.id === calc.recommendation.panelId;
  $('#sys-rec-badge').textContent = isRec ? '★ Recomendado' : calc.panel.badge;
  $('#sys-panel-title').textContent = `${calc.panelCount}× ${calc.panel.name}`;
  $('#spec-gen').textContent = `${fmtNum(calc.periodGenerationKwh)} kWh/${periodShort}`;
  $('#spec-area').textContent = `${calc.roofAreaM2} m²`;
  $('#spec-inv').textContent =
    calc.inverter.type === 'micro'
      ? `${calc.inverter.quantity}× Microinversor`
      : `Central ${calc.inverter.capacityKw} kW`;
  $('#spec-co2').textContent = `${calc.co2TonsPerYear} t/año`;
  $('#spec-coverage').textContent = `${calc.coveragePercent}%`;
  $('#spec-coverage-bar').style.width = `${calc.coveragePercent}%`;

  // Paneles y Proveedores en modales
  renderPanelCards(calc);
  renderVendorCards(calc);

  // Cotización en modal
  $('#q-client-location').value = `${calc.state.name} · Tarifa ${state.tariff}`;
  $('#q-warranty-power').textContent = calc.panel.warrantyPower;
  $('#quote-system-summary').innerHTML = `
    <div><span>Sistema</span><strong>${calc.panelCount}× ${calc.panel.watts}W (${calc.installedKwp} kWp)</strong></div>
    <div><span>Generación</span><strong>${fmtNum(calc.periodGenerationKwh)} kWh/${periodShort}</strong></div>
    <div><span>Nuevo CFE</span><strong>~${fmtMoney(calc.newBillMxn)}/${periodShort}</strong></div>
    <div><span>Ahorro anual</span><strong>${fmtMoney(calc.annualSavingsMxn)}</strong></div>
  `;

  renderQuoteTable();
  renderQuoteTotalsAndCharts();
}

function renderPanelCards(currentCalc) {
  const recId = currentCalc.recommendation.panelId;
  $('#recommendation-reason').textContent = currentCalc.recommendation.reason;

  const container = $('#panel-cards');
  container.innerHTML = PANEL_CATALOG.map((p) => {
    const sim = calculateSolarSystem({
      kwhPeriod: state.kwhPeriod,
      billingCycle: state.billingCycle,
      tariff: state.tariff,
      stateId: state.stateId,
      roofType: state.roofType,
      currentBillMxn: state.currentBillMxn,
      selectedPanelId: p.id,
      inverterType: state.inverterType,
      targetMode: state.targetMode,
    });

    const isSelected = currentCalc.panel.id === p.id;
    const isRec = p.id === recId;
    const vendorOffer = getVendorPanelOffer(state.vendorId, p.id, state.marginPercent);

    return `
      <div class="panel-card ${isSelected ? 'selected' : ''}" data-panel-id="${p.id}" role="button" tabindex="0">
        <div class="panel-badges">
          <span class="badge">${p.badge}</span>
          ${isRec ? '<span class="badge badge-rec">★ Ideal</span>' : ''}
        </div>
        <h4>${p.name}</h4>
        <span class="panel-tech">${p.efficiency}% ef. · ${p.warrantyPower} años</span>
        <div class="panel-metrics">
          <div><span>Paneles</span><strong>${sim.panelCount}</strong></div>
          <div><span>Potencia</span><strong>${sim.installedKwp} kWp</strong></div>
          <div><span>Techo</span><strong>${sim.roofAreaM2} m²</strong></div>
          <div><span>Unitario</span><strong>${fmtMoney(vendorOffer.price)}</strong></div>
        </div>
        <ul class="panel-pros">
          ${p.pros.slice(0, 2).map((pro) => `<li>${pro}</li>`).join('')}
        </ul>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.panel-card').forEach((card) => {
    const selectThis = () => {
      state.selectedPanelId = card.dataset.panelId;
      state.quoteCustomized = false;
      recalculateAndRender();
    };
    card.addEventListener('click', selectThis);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectThis();
      }
    });
  });
}

function renderVendorCards(calc) {
  const container = $('#vendor-cards');
  if (!container) return;

  const vendors = getAllVendors();
  container.innerHTML = vendors
    .map((v) => {
      const pOffer = getVendorPanelOffer(v.id, calc.panel.id, state.marginPercent);
      const iOffer = getVendorInverterOffer(v.id, calc.inverter, state.marginPercent);
      const equipTotal = pOffer.price * calc.panelCount + iOffer.totalPrice;
      const isSelected = v.id === state.vendorId;

      return `
        <div class="vendor-card ${isSelected ? 'selected' : ''}" data-vendor-id="${v.id}" role="button" tabindex="0">
          <div class="vendor-head">
            <div>
              <h4>${escapeHtml(v.name)}</h4>
              <span class="vendor-tier">${escapeHtml(v.tier)} · ${escapeHtml(v.updatedAt)}</span>
            </div>
            <span class="badge ${isSelected ? 'badge-rec' : ''}">${isSelected ? 'Activo' : escapeHtml(v.badge)}</span>
          </div>
          <div class="vendor-prices">
            <div>
              <span>Panel (${calc.panel.watts}W)</span>
              <strong>${fmtMoney(pOffer.price)} c/u</strong>
            </div>
            <div>
              <span>Inversor</span>
              <strong>${fmtMoney(iOffer.unitPrice)}</strong>
            </div>
          </div>
          <div class="vendor-foot">
            <span>Equipos: <strong>${fmtMoney(equipTotal)}</strong> + IVA</span>
            ${
              pOffer.url
                ? `<a class="vendor-link" href="${escapeHtml(pOffer.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Ver tienda ↗</a>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.vendor-card').forEach((card) => {
    const pick = () => {
      state.vendorId = card.dataset.vendorId;
      state.quoteCustomized = false;
      recalculateAndRender();
      showToast(`Proveedor activo: ${getVendorById(state.vendorId).name}`);
    };
    card.addEventListener('click', pick);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick();
      }
    });
  });
}

function renderQuoteTable() {
  const tbody = $('#quote-tbody');
  tbody.innerHTML = state.quoteItems
    .map((item, idx) => {
      const lineTotal = (Number(item.qty) || 0) * (Number(item.unitPrice) || 0);
      const linkHtml = item.url
        ? `<a class="quote-link no-print" href="${escapeHtml(item.url)}" target="_blank" rel="noopener" title="Ver en tienda">↗</a>`
        : '';
      return `
        <tr data-idx="${idx}">
          <td><div style="display:flex;align-items:center"><input type="text" data-field="concept" value="${escapeHtml(item.concept)}" title="${escapeHtml(item.concept)}" />${linkHtml}</div></td>
          <td class="num"><input type="number" min="1" step="1" data-field="qty" value="${item.qty}" /></td>
          <td><input type="text" data-field="unit" value="${escapeHtml(item.unit)}" /></td>
          <td class="num"><input type="number" min="0" step="50" data-field="unitPrice" value="${item.unitPrice}" /></td>
          <td class="num"><strong>${fmtMoney(lineTotal)}</strong></td>
          <td class="no-print"><button type="button" class="btn-del-row" title="Eliminar">×</button></td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('input').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const tr = e.target.closest('tr');
      const idx = Number(tr.dataset.idx);
      const field = e.target.dataset.field;
      state.quoteCustomized = true;
      state.quoteItems[idx][field] =
        field === 'qty' || field === 'unitPrice' ? Number(e.target.value) || 0 : e.target.value;

      const lineTotal =
        (Number(state.quoteItems[idx].qty) || 0) * (Number(state.quoteItems[idx].unitPrice) || 0);
      tr.querySelector('td:nth-child(5) strong').textContent = fmtMoney(lineTotal);
      renderQuoteTotalsAndCharts();
    });
  });

  tbody.querySelectorAll('.btn-del-row').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.closest('tr').dataset.idx);
      state.quoteCustomized = true;
      state.quoteItems.splice(idx, 1);
      renderQuoteTable();
      renderQuoteTotalsAndCharts();
    });
  });
}

function renderQuoteTotalsAndCharts() {
  const calc = state.lastCalc;
  if (!calc) return;

  const totals = calculateQuoteTotals(
    state.quoteItems,
    state.discountPercent,
    calc.annualSavingsMxn
  );
  state.lastQuoteTotals = totals;

  $('#q-subtotal').textContent = fmtMoney(totals.subtotal);
  $('#q-discount-amount').textContent =
    totals.discountAmount > 0 ? `-${fmtMoney(totals.discountAmount)}` : '$0';
  $('#q-iva').textContent = fmtMoney(totals.iva);
  $('#q-total').textContent = `${fmtMoney(totals.total)} MXN`;
  $('#q-roi-pill').innerHTML = `ROI: <strong>${totals.paybackYears} años</strong> · Utilidad 25a: <strong>${fmtShortMoney(totals.netProfit25Y)}</strong>`;

  // KPIs de inversión y 25 años
  $('#kpi-total-inv').textContent = fmtMoney(totals.total);
  $('#kpi-roi').textContent = `ROI ${totals.paybackYears} años`;
  $('#kpi-25y-savings').textContent = `25 años: ${fmtShortMoney(totals.totalSavings25Y)}`;

  renderBillComparisonChart(calc);
  render25YearChart(totals);
}

function renderBillComparisonChart(calc) {
  const before = calc.actualBillMxn;
  const after = calc.newBillMxn;
  const maxVal = Math.max(before, after, 100);
  const periodLabel = calc.billingCycle === 'mensual' ? '/mes' : '/bim';

  const barMaxH = 155;
  const hBefore = Math.max(14, Math.round((before / maxVal) * barMaxH));
  const hAfter = Math.max(10, Math.round((after / maxVal) * barMaxH));

  $('#chart-panel-bill').innerHTML = `
    <svg viewBox="0 0 420 230" aria-label="Comparativa de recibo">
      <line x1="28" y1="186" x2="392" y2="186" stroke="#e5e5e5" stroke-width="1.5" />

      <rect x="82" y="${186 - hBefore}" width="92" height="${hBefore}" rx="10" fill="#1d1d1f" />
      <text x="128" y="${176 - hBefore}" text-anchor="middle" font-size="15" font-weight="700" fill="#000000">${fmtMoney(before)}</text>
      <text x="128" y="208" text-anchor="middle" font-size="13" font-weight="600" fill="#000000">Recibo actual</text>
      <text x="128" y="223" text-anchor="middle" font-size="11" fill="#757575">${fmtNum(calc.kwhPeriod)} kWh${periodLabel}</text>

      <rect x="246" y="${186 - hAfter}" width="92" height="${hAfter}" rx="10" fill="#006bea" />
      <text x="292" y="${176 - hAfter}" text-anchor="middle" font-size="15" font-weight="700" fill="#006bea">${fmtMoney(after)}</text>
      <text x="292" y="208" text-anchor="middle" font-size="13" font-weight="600" fill="#000000">Con EcoWatt</text>
      <text x="292" y="223" text-anchor="middle" font-size="11" fill="#006bea">Consumo mínimo</text>
    </svg>
  `;
}

function render25YearChart(totals) {
  const pts = totals.projection;
  const maxVal = Math.max(totals.totalSavings25Y, totals.total, 1000);
  const w = 440;
  const h = 230;
  const padL = 54;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const xOf = (year) => padL + ((year - 1) / 24) * plotW;
  const yOf = (val) => padT + plotH - (val / maxVal) * plotH;

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.year).toFixed(1)} ${yOf(p.cumulativeSavings).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xOf(25).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xOf(1).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const invY = yOf(totals.total);
  const paybackX = xOf(Math.min(25, Math.max(1, totals.paybackYears || 1)));

  $('#chart-panel-25y').innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" aria-label="Ahorro acumulado a 25 años">
      <defs>
        <linearGradient id="savGrad2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#006bea" stop-opacity="0.24" />
          <stop offset="100%" stop-color="#006bea" stop-opacity="0.01" />
        </linearGradient>
      </defs>

      <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#e5e5e5" stroke-width="1.2" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#e5e5e5" stroke-width="1.2" />

      <path d="${areaPath}" fill="url(#savGrad2)" />
      <path d="${linePath}" fill="none" stroke="#006bea" stroke-width="2.8" stroke-linecap="round" />

      <line x1="${padL}" y1="${invY.toFixed(1)}" x2="${w - padR}" y2="${invY.toFixed(1)}" stroke="#000000" stroke-width="1.3" stroke-dasharray="5 4" />
      <text x="${w - padR - 4}" y="${Math.max(14, invY - 6).toFixed(1)}" text-anchor="end" font-size="11" font-weight="600" fill="#000000">Inversión: ${fmtMoney(totals.total)}</text>

      ${
        totals.paybackYears > 0 && totals.paybackYears <= 25
          ? `<circle cx="${paybackX.toFixed(1)}" cy="${invY.toFixed(1)}" r="5" fill="#000000" stroke="#ffffff" stroke-width="2" />`
          : ''
      }

      <text x="${padL - 8}" y="${padT + 6}" text-anchor="end" font-size="10.5" fill="#757575">${fmtShortMoney(maxVal)}</text>
      <text x="${padL - 8}" y="${padT + plotH / 2}" text-anchor="end" font-size="10.5" fill="#757575">${fmtShortMoney(maxVal / 2)}</text>
      <text x="${padL - 8}" y="${padT + plotH}" text-anchor="end" font-size="10.5" fill="#757575">$0</text>

      <text x="${xOf(1)}" y="${h - 10}" text-anchor="middle" font-size="11" fill="#757575">1</text>
      <text x="${xOf(5)}" y="${h - 10}" text-anchor="middle" font-size="11" fill="#757575">5</text>
      <text x="${xOf(10)}" y="${h - 10}" text-anchor="middle" font-size="11" fill="#757575">10</text>
      <text x="${xOf(15)}" y="${h - 10}" text-anchor="middle" font-size="11" fill="#757575">15</text>
      <text x="${xOf(20)}" y="${h - 10}" text-anchor="middle" font-size="11" fill="#757575">20</text>
      <text x="${xOf(25)}" y="${h - 10}" text-anchor="end" font-size="11" font-weight="700" fill="#006bea">25 años</text>
    </svg>
  `;
}

function syncPrintHeader() {
  $('#print-company-name').textContent = $('#q-company-name').value || 'EcoWatt';
  $('#print-company-contact').textContent = $('#q-company-contact').value || '';
  $('#print-folio').textContent = $('#q-folio').value || 'EW-001';
  $('#print-date').textContent = new Date().toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

async function copyWhatsAppSummary() {
  const calc = state.lastCalc;
  const totals = state.lastQuoteTotals;
  if (!calc || !totals) return;

  const periodLabel = calc.billingCycle === 'mensual' ? 'mes' : 'bim';
  const text = [
    `☀️ *COTIZACIÓN SOLAR · ${$('#q-folio').value}*`,
    `Cliente: ${$('#q-client-name').value} (${calc.state.name} · Tarifa ${state.tariff})`,
    `• ${calc.panelCount} paneles ${calc.panel.name} (${calc.installedKwp} kWp)`,
    `• Nuevo recibo CFE: ~${fmtMoney(calc.newBillMxn)}/${periodLabel} (solo obligatorio)`,
    `• *Total (IVA incl.): ${fmtMoney(totals.total)} MXN*`,
    `• Ahorro anual: ${fmtMoney(calc.annualSavingsMxn)} (${calc.savingsPercent}%) · ROI ${totals.paybackYears} años`,
  ].join('\n');

  try {
    await navigator.clipboard.writeText(text);
    showToast('Copiado para WhatsApp');
  } catch {
    showToast('Usa Exportar PDF para guardar tu cotización');
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', () => {
  initFloatingWindows();
  initControls();
  applyBillData(DEMO_BILLS[0].data);
});
