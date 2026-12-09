/**
 * Motor de cálculo fotovoltaico orientado a tarifas CFE México
 * y generador de cotización detallada.
 */

import { CFE_TARIFFS, INVERTER_CATALOG, MEXICAN_STATES, PANEL_CATALOG } from './cfeData.js';
import { getVendorInverterOffer, getVendorPanelOffer } from './vendors.js';

const IVA_RATE = 0.16;

/**
 * Estima el monto del recibo CFE (con IVA) a partir del consumo kWh del periodo y la tarifa.
 */
export function estimateCfeBillMxn(kwhPeriod, tariffCode, billingCycle = 'bimestral') {
  const tariff = CFE_TARIFFS[tariffCode] || CFE_TARIFFS['1'];
  const months = billingCycle === 'mensual' ? 1 : 2;
  const kwh = Math.max(0, Number(kwhPeriod) || 0);

  let remaining = kwh;
  let energySubtotal = 0;

  for (const tier of tariff.tiersMonthly) {
    if (remaining <= 0) break;
    const tierCap = tier.limit === Infinity ? Infinity : tier.limit * months;
    const consumedInTier = Math.min(remaining, tierCap);
    energySubtotal += consumedInTier * tier.price;
    remaining -= consumedInTier;
  }

  const fixedCharge = tariff.fixedChargeMonthly * months;
  const subtotal = energySubtotal + fixedCharge;
  return Math.round(subtotal * (1 + IVA_RATE));
}

/**
 * Calcula el mínimo obligatorio que CFE cobra bajo contrato de Medición Neta.
 * - Doméstica (1 a 1F): 25 kWh/mes (50 kWh/bimestre) a tarifa básica + IVA.
 * - DAC: Al instalar paneles, el usuario sale de DAC y regresa a tarifa doméstica básica (~50 kWh/bim).
 * - PDBT / GDMTO: Cargo fijo obligatorio + IVA (0 kWh mínimos de energía).
 */
export function calculateMandatoryMinimum(tariffCode, billingCycle = 'bimestral') {
  const tariff = CFE_TARIFFS[tariffCode] || CFE_TARIFFS['1'];
  const months = billingCycle === 'mensual' ? 1 : 2;

  if (tariff.category === 'comercial') {
    const minCost = Math.round(tariff.fixedChargeMonthly * months * (1 + IVA_RATE));
    return {
      minKwhPeriod: 0,
      minCostMxn: minCost,
      label: `Cargo fijo obligatorio ${tariff.code}`,
      detail: tariff.note,
    };
  }

  // Para doméstica y DAC (que al generar solar baja a tarifa doméstica subsidiada)
  const effectiveTariff = tariff.category === 'dac' ? CFE_TARIFFS['1'] : tariff;
  const minKwhPeriod = effectiveTariff.minKwhMonthly * months;
  const basicPrice = effectiveTariff.tiersMonthly[0].price;
  const minCost = Math.round(minKwhPeriod * basicPrice * (1 + IVA_RATE));

  return {
    minKwhPeriod,
    minCostMxn: minCost,
    label: `Consumo mínimo obligatorio (${minKwhPeriod} kWh/${billingCycle === 'mensual' ? 'mes' : 'bim'})`,
    detail: tariff.note,
  };
}

/**
 * Recomienda automáticamente el tipo de panel más adecuado según perfil de consumo,
 * clima del estado y tipo de techo.
 */
export function recommendPanelId({ kwhAnnual, stateId, roofType = 'losa', tariff = '1' }) {
  const state = MEXICAN_STATES.find((s) => s.id === stateId) || MEXICAN_STATES[20]; // CDMX fallback

  // Consumos altos (DAC, comercial o > 7,500 kWh/año) en azotea plana -> Bifacial 620W
  if ((kwhAnnual >= 7500 || tariff === 'PDBT' || tariff === 'GDMTO') && roofType === 'losa') {
    return {
      panelId: 'bifacial-620',
      reason: 'Por tu alto consumo y techo plano, el panel Bifacial N-Type 620W maximiza la generación por m² y aprovecha el reflejo de la azotea.',
    };
  }

  // Climas muy calurosos o techo limitado -> N-Type TOPCon 585W
  if (state.hotClimate || roofType === 'reducido') {
    return {
      panelId: 'topcon-585',
      reason: state.hotClimate
        ? `En ${state.name} las altas temperaturas reducen la eficiencia de paneles convencionales; N-Type TOPCon 585W pierde menos potencia con el calor y tiene 30 años de garantía.`
        : 'Para aprovechar al máximo un techo con espacio limitado, N-Type TOPCon 585W ofrece mayor eficiencia (22.6%) en menos módulos.',
    };
  }

  // Consumos muy bajos (< 2,200 kWh/año) o techos inclinados/teja -> Compacto 450W
  if (kwhAnnual < 2200 || roofType === 'teja') {
    return {
      panelId: 'compact-450',
      reason: 'Por tu nivel de consumo o tipo de techo, el panel Compacto 450W es más ligero, discreto y fácil de distribuir.',
    };
  }

  // Caso estándar residencial -> Monocristalino PERC 550W
  return {
    panelId: 'perc-550',
    reason: 'Ofrece el retorno de inversión más rápido y la mejor relación costo-beneficio para viviendas en tu zona.',
  };
}

/**
 * Selecciona el inversor adecuado (central o microinversores).
 */
export function selectInverter(installedKwp, panelCount, inverterType = 'string') {
  if (inverterType === 'micro' || panelCount <= 3) {
    const isMicroForced = inverterType !== 'micro' && panelCount <= 3;
    const micro = INVERTER_CATALOG.micro;
    if (panelCount <= 2) {
      return {
        type: 'micro',
        forcedMicro: isMicroForced,
        name: micro.smallUnitName,
        quantity: 1,
        unitPriceMxn: micro.smallUnitPriceMxn,
        totalPriceMxn: micro.smallUnitPriceMxn,
        capacityKw: 1.0,
      };
    }
    const units = Math.ceil(panelCount / micro.panelsPerUnit);
    return {
      type: 'micro',
      forcedMicro: isMicroForced,
      name: micro.name,
      quantity: units,
      unitPriceMxn: micro.pricePerUnitMxn,
      totalPriceMxn: units * micro.pricePerUnitMxn,
      capacityKw: Number((units * 2.0).toFixed(1)),
    };
  }

  // Inversor central (dimensionado con relación DC/AC hasta 1.15)
  const requiredAcKw = installedKwp / 1.12;
  const match = INVERTER_CATALOG.string.find((inv) => inv.maxKw >= requiredAcKw);
  if (match) {
    return {
      type: 'string',
      forcedMicro: false,
      name: match.name,
      quantity: 1,
      unitPriceMxn: match.priceMxn,
      totalPriceMxn: match.priceMxn,
      capacityKw: match.kw,
    };
  }

  // Sistemas muy grandes (>33 kW): múltiples inversores de 20 kW
  const inv20 = INVERTER_CATALOG.string.find((i) => i.kw === 20);
  const qty = Math.ceil(requiredAcKw / 20);
  return {
    type: 'string',
    forcedMicro: false,
    name: inv20.name,
    quantity: qty,
    unitPriceMxn: inv20.priceMxn,
    totalPriceMxn: qty * inv20.priceMxn,
    capacityKw: qty * 20,
  };
}

/**
 * Cálculo maestro del sistema solar y finanzas.
 */
export function calculateSolarSystem(input) {
  const {
    kwhPeriod,
    billingCycle = 'bimestral',
    tariff = '1',
    stateId = 'CMX',
    roofType = 'losa',
    currentBillMxn = 0,
    selectedPanelId = null,
    inverterType = 'string',
    performanceRatio = 0.80,
    targetMode = 'minimum', // 'minimum' (solo lo obligatorio) | 'full' (100% consumo)
  } = input;

  const state = MEXICAN_STATES.find((s) => s.id === stateId) || MEXICAN_STATES[20];
  const periodsPerYear = billingCycle === 'mensual' ? 12 : 6;
  const daysPerPeriod = billingCycle === 'mensual' ? 30.4 : 60.8;

  const cleanKwhPeriod = Math.max(50, Number(kwhPeriod) || 0);
  const kwhAnnual = Math.round(cleanKwhPeriod * periodsPerYear);

  // Recibo actual (si no lo proporcionó o es 0, se estima por tarifa)
  const estimatedBillMxn = estimateCfeBillMxn(cleanKwhPeriod, tariff, billingCycle);
  const actualBillMxn = currentBillMxn > 0 ? Math.round(currentBillMxn) : estimatedBillMxn;
  const annualSpendBeforeMxn = actualBillMxn * periodsPerYear;

  // Mínimo obligatorio CFE
  const mandatory = calculateMandatoryMinimum(tariff, billingCycle);

  // Energía objetivo a generar por periodo
  const targetKwhPeriod =
    targetMode === 'minimum'
      ? Math.max(0, cleanKwhPeriod - mandatory.minKwhPeriod)
      : cleanKwhPeriod;

  const targetDailyKwh = targetKwhPeriod / daysPerPeriod;

  // Recomendación de panel
  const recommendation = recommendPanelId({
    kwhAnnual,
    stateId: state.id,
    roofType,
    tariff,
  });

  const panel =
    PANEL_CATALOG.find((p) => p.id === (selectedPanelId || recommendation.panelId)) ||
    PANEL_CATALOG[0];

  // Ajuste de eficiencia por tecnología (bifacial en losa clara da +5%, clima cálido penaliza menos a N-Type)
  let effectivePR = performanceRatio;
  if (panel.id === 'bifacial-620' && roofType === 'losa') {
    effectivePR += 0.04;
  }
  if (state.hotClimate && panel.tempCoeff <= -0.33) {
    effectivePR -= 0.025;
  }

  // Potencia DC requerida (kWp)
  const requiredKwp = targetDailyKwh / (state.hsp * effectivePR);
  const panelCount = Math.max(2, Math.ceil((requiredKwp * 1000) / panel.watts));
  const installedKwp = Number(((panelCount * panel.watts) / 1000).toFixed(2));

  // Generación real estimada del sistema seleccionado
  const dailyGenerationKwh = installedKwp * state.hsp * effectivePR;
  const periodGenerationKwh = Math.round(dailyGenerationKwh * daysPerPeriod);
  const annualGenerationKwh = Math.round(dailyGenerationKwh * 365);

  // Consumo neto restante ante CFE
  const netKwhAfterPeriod = Math.max(mandatory.minKwhPeriod, cleanKwhPeriod - periodGenerationKwh);
  const effectiveTariffAfter = tariff === 'DAC' ? '1' : tariff;
  const newBillMxn =
    cleanKwhPeriod - periodGenerationKwh <= mandatory.minKwhPeriod
      ? mandatory.minCostMxn
      : estimateCfeBillMxn(netKwhAfterPeriod, effectiveTariffAfter, billingCycle);

  const annualSpendAfterMxn = newBillMxn * periodsPerYear;
  const annualSavingsMxn = Math.max(0, annualSpendBeforeMxn - annualSpendAfterMxn);
  const savingsPercent =
    annualSpendBeforeMxn > 0
      ? Math.min(99, Math.round((annualSavingsMxn / annualSpendBeforeMxn) * 100))
      : 0;

  // Área de techo requerida (incluyendo ~18% para pasillos/separación)
  const roofAreaM2 = Number((panelCount * panel.areaM2 * 1.18).toFixed(1));

  // Inversor
  const inverter = selectInverter(installedKwp, panelCount, inverterType);

  // Impacto ambiental (Factor de emisión SEN México ~0.438 kg CO2/kWh)
  const co2TonsPerYear = Number(((annualGenerationKwh * 0.438) / 1000).toFixed(2));
  const equivalentTrees = Math.round(co2TonsPerYear * 46);

  return {
    state,
    billingCycle,
    periodsPerYear,
    kwhPeriod: cleanKwhPeriod,
    kwhAnnual,
    actualBillMxn,
    estimatedBillMxn,
    annualSpendBeforeMxn,
    mandatory,
    recommendation,
    panel,
    panelCount,
    installedKwp,
    effectivePR: Number(effectivePR.toFixed(3)),
    periodGenerationKwh,
    annualGenerationKwh,
    coveragePercent: Math.min(100, Math.round((periodGenerationKwh / cleanKwhPeriod) * 100)),
    newBillMxn,
    annualSpendAfterMxn,
    annualSavingsMxn,
    savingsPercent,
    roofAreaM2,
    inverter,
    co2TonsPerYear,
    equivalentTrees,
    exitsDac: tariff === 'DAC' && periodGenerationKwh >= cleanKwhPeriod * 0.5,
  };
}

/**
 * Construye los conceptos por defecto de la cotización en MXN
 * usando precios reales del proveedor seleccionado, margen y mano de obra.
 */
export function buildDefaultQuoteItems(calc, vendorConfig = {}, laborConfig = null) {
  const { panel, panelCount, inverter, installedKwp } = calc;
  const vendorId = vendorConfig.vendorId || 'solamart';
  const marginPercent = Number(vendorConfig.marginPercent) || 0;

  const panelOffer = getVendorPanelOffer(vendorId, panel.id, marginPercent);
  const inverterOffer = getVendorInverterOffer(vendorId, inverter, marginPercent);

  const structureUnitPrice = 1150;
  const electricalMaterialsPrice = Math.round(6500 + installedKwp * 1350);

  const panelConcept = panelOffer.model.toLowerCase().startsWith('panel')
    ? `${panelOffer.model} (${panelOffer.vendorName})`
    : `Panel Solar ${panelOffer.model} (${panelOffer.vendorName})`;

  const items = [
    {
      id: 'panels',
      concept: panelConcept,
      unit: 'pza',
      qty: panelCount,
      unitPrice: panelOffer.price,
      url: panelOffer.url,
    },
    {
      id: 'inverter',
      concept: `${inverterOffer.model} (${inverterOffer.vendorName})`,
      unit: 'pza',
      qty: inverter.quantity,
      unitPrice: inverterOffer.unitPrice,
      url: inverterOffer.url,
    },
    {
      id: 'structure',
      concept: 'Estructura de montaje aluminio anodizado + herrajes inox.',
      unit: 'módulo',
      qty: panelCount,
      unitPrice: structureUnitPrice,
    },
    {
      id: 'electrical',
      concept: 'Protecciones AC/DC, cableado fotovoltaico, tubería y tierra',
      unit: 'lote',
      qty: 1,
      unitPrice: electricalMaterialsPrice,
    },
  ];

  if (laborConfig?.enabled) {
    const perPanel = Math.max(0, Number(laborConfig.perPanel) || 0);
    const fixedTotal =
      Math.max(0, Number(laborConfig.electrical) || 0) +
      Math.max(0, Number(laborConfig.engineering) || 0) +
      Math.max(0, Number(laborConfig.logistics) || 0);

    if (perPanel > 0) {
      items.push({
        id: 'labor-mount',
        concept: 'Mano de obra: montaje mecánico y cableado DC por panel',
        unit: 'panel',
        qty: panelCount,
        unitPrice: perPanel,
      });
    }
    if (fixedTotal > 0) {
      items.push({
        id: 'labor-fixed',
        concept: 'Mano de obra: conexión inversor AC/DC, ingeniería y gestión interconexión',
        unit: 'servicio',
        qty: 1,
        unitPrice: fixedTotal,
      });
    }
  }

  return items;
}

/**
 * Calcula totales de cotización, ROI y proyección financiera a 25 años.
 */
export function calculateQuoteTotals(items, discountPercent = 0, annualSavingsMxn = 0) {
  const subtotal = items.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0), 0);
  const discountAmount = Math.round(subtotal * (Math.max(0, Math.min(50, Number(discountPercent) || 0)) / 100));
  const netSubtotal = subtotal - discountAmount;
  const iva = Math.round(netSubtotal * IVA_RATE);
  const total = netSubtotal + iva;

  const paybackYears = annualSavingsMxn > 0 ? Number((total / annualSavingsMxn).toFixed(1)) : 0;

  // Proyección acumulada a 25 años (inflación tarifa eléctrica 4.5%/año, degradación panel 0.45%/año)
  const projection = [];
  let cumulativeSavings = 0;
  for (let year = 1; year <= 25; year++) {
    const tariffFactor = Math.pow(1.045, year - 1);
    const panelFactor = Math.pow(1 - 0.0045, year - 1);
    const yearSaving = Math.round(annualSavingsMxn * tariffFactor * panelFactor);
    cumulativeSavings += yearSaving;
    projection.push({
      year,
      yearSaving,
      cumulativeSavings,
      netProfit: cumulativeSavings - total,
    });
  }

  return {
    subtotal,
    discountAmount,
    netSubtotal,
    iva,
    total,
    paybackYears,
    totalSavings25Y: cumulativeSavings,
    netProfit25Y: cumulativeSavings - total,
    projection,
  };
}
