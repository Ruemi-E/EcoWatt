/**
 * Lector inteligente de recibos de luz CFE (México) en formato PDF o Imagen (JPG/PNG/WebP).
 * - PDF: usa PDF.js (window.pdfjsLib) en el navegador, 100% privado sin subir archivos a servidores.
 * - Imagen: usa Tesseract.js (window.Tesseract) en español con reporte de progreso.
 */

import { CFE_TARIFFS, MEXICAN_STATES } from './cfeData.js';

function normalizeText(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Extrae texto de un archivo PDF usando PDF.js.
 */
async function extractTextFromPdf(file, onProgress) {
  if (!window.pdfjsLib) {
    throw new Error('No se pudo cargar PDF.js. Verifica tu conexión o ingresa los datos manualmente.');
  }

  onProgress?.(15, 'Leyendo documento PDF...');
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress?.(15 + Math.round((i / pdf.numPages) * 70), `Extrayendo página ${i} de ${pdf.numPages}...`);
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map((item) => item.str);
    fullText += strings.join(' ') + '\n';
  }

  onProgress?.(95, 'Analizando datos del recibo CFE...');
  return fullText;
}

/**
 * Extrae texto de una imagen usando Tesseract.js (OCR en español).
 */
async function extractTextFromImage(file, onProgress) {
  if (!window.Tesseract) {
    throw new Error('No se pudo cargar el motor OCR. Verifica tu conexión o ingresa los datos manualmente.');
  }

  onProgress?.(10, 'Iniciando reconocimiento óptico (OCR)...');
  const result = await window.Tesseract.recognize(file, 'spa', {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(20 + Math.round(m.progress * 70), `Leyendo texto de la imagen (${Math.round(m.progress * 100)}%)...`);
      } else if (m.status === 'loading language traineddata') {
        onProgress?.(15, 'Cargando diccionario en español...');
      }
    },
  });

  onProgress?.(95, 'Analizando datos del recibo CFE...');
  return result?.data?.text || '';
}

/**
 * Analiza texto plano de un recibo CFE para detectar tarifa, kWh, monto, estado, etc.
 */
export function parseCfeText(rawText) {
  const text = rawText || '';
  const norm = normalizeText(text);
  const found = {};
  const detectedFields = [];

  // 1. Número de servicio (12 dígitos, con o sin espacios)
  const serviceMatch =
    text.match(/(?:NO\.?\s*DE\s*SERVICIO|SERVICIO)\s*[:.]?\s*(\d{3}\s?\d{3}\s?\d{3}\s?\d{3}|\d{12})/i) ||
    text.match(/\b(\d{3}\s\d{3}\s\d{3}\s\d{3})\b/);
  if (serviceMatch) {
    const digits = serviceMatch[1].replace(/\s+/g, '');
    found.serviceNumber = digits.replace(/(\d{3})(?=\d)/g, '$1 ');
    detectedFields.push('Número de servicio');
  }

  // 2. Tarifa CFE
  const tariffMatch = text.match(/TARIFA\s*[:.]?\s*(GDMTO|GDMTH|PDBT|DAC|1[A-F]|01|1)\b/i);
  if (tariffMatch) {
    let code = tariffMatch[1].toUpperCase();
    if (code === '01') code = '1';
    if (code === 'GDMTH') code = 'GDMTO';
    if (CFE_TARIFFS[code]) {
      found.tariff = code;
      detectedFields.push(`Tarifa ${code}`);
    }
  } else if (/\bDAC\b/.test(text)) {
    found.tariff = 'DAC';
    detectedFields.push('Tarifa DAC');
  } else if (/\bPDBT\b/i.test(text)) {
    found.tariff = 'PDBT';
    detectedFields.push('Tarifa PDBT');
  }

  // 3. Periodo facturado (Bimestral vs Mensual)
  const periodMatch = text.match(/(\d{1,2})\s+([A-Z]{3})\s+(\d{2,4})\s*[-–aA]\s*(\d{1,2})\s+([A-Z]{3})\s+(\d{2,4})/i);
  if (periodMatch) {
    const monthsMap = { ENE: 0, FEB: 1, MAR: 2, ABR: 3, MAY: 4, JUN: 5, JUL: 6, AGO: 7, SEP: 8, OCT: 9, NOV: 10, DIC: 11 };
    const m1 = monthsMap[periodMatch[2].toUpperCase()];
    const m2 = monthsMap[periodMatch[5].toUpperCase()];
    if (m1 !== undefined && m2 !== undefined) {
      const diff = (m2 - m1 + 12) % 12;
      found.billingCycle = diff <= 1 ? 'mensual' : 'bimestral';
      detectedFields.push(`Periodo ${found.billingCycle}`);
    }
  } else if (found.tariff === 'PDBT' || found.tariff === 'GDMTO') {
    found.billingCycle = 'mensual';
  }

  // 4. Total a pagar (MXN)
  const moneyPatterns = [
    /TOTAL\s+A\s+PAGAR\s*[:.]?\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /IMPORTE\s+TOTAL\s*[:.]?\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /\$\s*([\d,]{1,9})\s*(?:PESOS|M\.?N\.?|MXN)/i,
  ];
  for (const pat of moneyPatterns) {
    const m = text.match(pat);
    if (m) {
      const amount = parseFloat(m[1].replace(/,/g, ''));
      if (amount >= 40 && amount < 500000) {
        found.currentBillMxn = Math.round(amount);
        detectedFields.push(`Total a pagar ($${found.currentBillMxn.toLocaleString('es-MX')})`);
        break;
      }
    }
  }

  // 5. Consumo en kWh
  // Busca "Total periodo" / "Energía (kWh)" / valores seguidos de kWh
  const kwhPatterns = [
    /ENERG[IÍ]A\s*\(?\s*kWh\s*\)?[\s\S]{0,60}?(\d{2,5})\b/i,
    /CONSUMO\s*(?:TOTAL|FACTURADO|PERIODO)?\s*[:.]?\s*(\d{2,5})\s*kWh/i,
    /TOTAL\s+PERIODO\s*[:.]?\s*(\d{2,5})\b/i,
    /(\d{2,5})\s*kWh\b/i,
  ];
  for (const pat of kwhPatterns) {
    const m = text.match(pat);
    if (m) {
      const val = parseInt(m[1].replace(/,/g, ''), 10);
      if (val >= 30 && val <= 50000) {
        found.kwhPeriod = val;
        detectedFields.push(`Consumo (${val} kWh)`);
        break;
      }
    }
  }

  // 6. Estado / Ciudad (para determinar HSP)
  for (const state of MEXICAN_STATES) {
    if (state.keywords.some((kw) => norm.includes(kw))) {
      found.stateId = state.id;
      detectedFields.push(`Estado (${state.name})`);
      break;
    }
  }

  // 7. Nombre del cliente (heurística sobre primeras líneas antes de calle/colonia o después de CFE)
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4 && l.length < 55);

  const nameCandidate = lines.find(
    (l) =>
      /^[A-ZÁÉÍÓÚÑ\s.]{6,45}$/.test(l) &&
      !/COMISION|FEDERAL|ELECTRICIDAD|SUMINISTRADOR|SERVICIOS|BASICOS|TOTAL|PAGAR|TARIFA|PERIODO|LIMITE|CORTE|AVISO|RECIBO|CONSUMO|ENERGIA/.test(l)
  );
  if (nameCandidate) {
    found.clientName = nameCandidate
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
    detectedFields.push('Titular');
  }

  return {
    data: found,
    detectedFields,
    rawText: text.trim(),
    confidence:
      detectedFields.length >= 3 ? 'alta' : detectedFields.length >= 1 ? 'media' : 'baja',
  };
}

/**
 * Procesa un archivo subido (PDF o imagen) y devuelve los campos detectados.
 */
export async function processBillFile(file, onProgress) {
  if (!file) throw new Error('No se seleccionó ningún archivo.');

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(file.name);

  if (!isPdf && !isImage) {
    throw new Error('Formato no soportado. Sube tu recibo CFE en PDF, JPG, PNG o WebP.');
  }

  const rawText = isPdf
    ? await extractTextFromPdf(file, onProgress)
    : await extractTextFromImage(file, onProgress);

  const parsed = parseCfeText(rawText);
  onProgress?.(100, '¡Listo!');
  return {
    ...parsed,
    fileName: file.name,
    fileType: isPdf ? 'PDF' : 'Imagen (OCR)',
  };
}
