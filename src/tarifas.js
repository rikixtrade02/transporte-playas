// Lectura de tarifas en vivo (RPC público de Supabase) y cálculo del cotizador.
import { SITE_CONFIG as C } from "./config.js";

const TIMEOUT_MS = 8000;

const num = (v) => {
  const n = v === null || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

const positive = (v) => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};

const titleCase = (s) =>
  s === s.toLowerCase() ? s.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : s;

function toDestination(row) {
  const local = C.destinations.find((d) => d.slug === row.slug) || {};
  const normalPrice = positive(row.tarifa_normal);
  const holidayPrice = (num(row.recargo_feriado) ?? 0) > 0 ? positive(row.tarifa_feriado) : null;
  const name = String(row.nombre || local.name || "").trim();
  if (!normalPrice || !name || row.visible === false) return null;

  // Foto y descripción: las del panel; si están vacías, las locales.
  // Precio regular: manda el panel (null = sin precio tachado); el local solo si el RPC no envía el campo.
  const photo = typeof row.imagen_url === "string" && row.imagen_url.startsWith("https://") ? row.imagen_url : null;
  return {
    name: titleCase(name),
    normalPrice,
    holidayPrice, // null: este destino no tiene recargo por feriado
    regularPrice: "precio_regular" in row ? positive(row.precio_regular) : local.regularPrice ?? null,
    image: photo || local.image || null,
    backupImage: photo ? local.image || null : null, // si la foto del panel no carga
    description: row.descripcion || local.description || "Viaje privado de ida y vuelta desde Guayaquil para tu grupo.",
  };
}

function toQuote(base) {
  return {
    ratePerKm: positive(base?.tarifa_km_total),
    marginKm: Math.max(0, num(base?.km_margen) ?? 0),
    capacity: Math.floor(positive(base?.capacidad) ?? C.fallbackQuote.capacidad),
    roundTo5: base?.redondeo_5 !== false,
  };
}

export const isHolidayDate = (data, date) => Boolean(date) && data.holidaysEnabled && data.holidays.has(date);

// Precios para la fecha elegida (sin fecha: tarifa normal), de menor a mayor;
// a igual precio se respeta el orden configurado (sort es estable).
export function destinationsFor(data, date) {
  const holiday = isHolidayDate(data, date);
  return data.destinations
    .map((d) => {
      const isHoliday = holiday && d.holidayPrice !== null;
      return { ...d, isHoliday, price: isHoliday ? d.holidayPrice : d.normalPrice };
    })
    .sort((a, b) => a.price - b.price);
}

export function fallbackData() {
  return {
    live: false,
    destinations: C.destinations.map((d) => ({ ...d, normalPrice: d.price, holidayPrice: null })),
    quote: toQuote(C.fallbackQuote),
    holidaysEnabled: false,
    holidays: new Set(),
  };
}

export async function loadData() {
  const { url, anonKey, businessId } = C.supabase;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${url}/rest/v1/rpc/tarifas_publicas_turismo`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_negocio: businessId }),
      signal: abort.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data?.destinos)) throw new Error("Respuesta sin destinos");
    const destinations = data.destinos.map(toDestination).filter(Boolean);
    if (!destinations.length) throw new Error("No hay destinos publicables");
    return {
      live: true,
      destinations,
      quote: toQuote(data.cotizador_base),
      holidaysEnabled: data.recargo_feriado_habilitado === true,
      holidays: new Set(Array.isArray(data.fechas_feriado) ? data.fechas_feriado : []),
    };
  } catch (error) {
    console.warn("Tarifas en vivo no disponibles; se muestra el respaldo.", error);
    return fallbackData();
  } finally {
    clearTimeout(timer);
  }
}

// Precio estimado de la furgoneta completa para una ruta libre (null si no hay tarifa por km).
export function estimateTrip(kmOneWay, quote) {
  if (!quote?.ratePerKm || !(kmOneWay > 0)) return null;
  const raw = (kmOneWay * 2 + quote.marginKm) * quote.ratePerKm;
  const clean = Number(raw.toFixed(6)); // evita que 100.0000001 suba a 105
  return quote.roundTo5 ? Math.ceil(clean / 5) * 5 : Math.round(clean * 100) / 100;
}
