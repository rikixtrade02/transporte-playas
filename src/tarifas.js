// Lectura de tarifas en vivo (RPC público de Supabase) y cálculo del cotizador.
import { SITE_CONFIG as C } from "./config.js";
import { todayInEcuador } from "./calendario.js";

const BUSY_DAYS_AHEAD = 430; // igual que el alcance del calendario

const TIMEOUT_MS = 8000;
const HOLIDAY_KM_PCT = 15; // respaldo mientras Supabase no envíe recargo_feriado_km_pct
// Respaldos del viaje de 2 días mientras Supabase no los envíe.
const EXTRA_DAY_PCT = 80; // recargo_dia_adicional_pct: regreso por la tarde del día 2
const HALF_DAY_PCT = 50; // medio_dia_retorno_pct: regreso por la mañana del día 2
const DRIVER_NIGHT = 30; // viatico_chofer_noche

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
    kind: local.kind ?? (/parque|complejo|balneario/i.test(name) ? "Parque" : null), // etiqueta «Playa» / «Parque»
    notice: local.notice ?? null,
    normalPrice,
    holidayPrice, // null: este destino no tiene recargo por feriado
    regularPrice: "precio_regular" in row ? positive(row.precio_regular) : local.regularPrice ?? null,
    image: photo || local.image || null,
    backupImage: photo ? local.image || null : null, // si la foto del panel no carga
    description: row.descripcion || local.description || "Viaje privado de ida y vuelta desde Guayaquil para tu grupo.",
  };
}

function toQuote(base, holidayPct, extras = {}) {
  const pct = num(holidayPct ?? undefined);
  const atLeast0 = (v, fallback) => {
    const n = num(v ?? undefined);
    return n !== null && n >= 0 ? n : fallback;
  };
  return {
    extraDayPct: atLeast0(extras.extraDayPct, EXTRA_DAY_PCT),
    halfDayPct: atLeast0(extras.halfDayPct, HALF_DAY_PCT),
    driverNight: atLeast0(extras.driverNight, DRIVER_NIGHT),
    holidayPct: pct !== null && pct >= 0 ? pct : HOLIDAY_KM_PCT,
    ratePerKm: positive(base?.tarifa_km_total),
    marginKm: Math.max(0, num(base?.km_margen) ?? 0),
    capacity: Math.floor(positive(base?.capacidad) ?? C.fallbackQuote.capacidad),
    roundTo5: base?.redondeo_5 !== false,
  };
}

export const isHolidayDate = (data, date) => Boolean(date) && data.holidaysEnabled && data.holidays.has(date);

// Viaje de 2 días: tarifa base (o de feriado) + retorno del día 2 (tarde o mañana) + viático del chofer.
export function twoDayTotal(base, quote, back) {
  const pct = back === "manana" ? quote.halfDayPct : quote.extraDayPct;
  return base + Math.round(base * (pct / 100)) + quote.driverNight;
}

// Precios para la fecha y la duración elegidas (sin fecha: tarifa normal), de menor a mayor;
// a igual precio se respeta el orden configurado (sort es estable).
export function destinationsFor(data, date, trip = { days: 1 }) {
  const holiday = isHolidayDate(data, date);
  const twoDays = trip.days === 2;
  const total = (base) => (twoDays ? twoDayTotal(base, data.quote, trip.back) : base);
  return data.destinations
    .map((d) => {
      const isHoliday = holiday && d.holidayPrice !== null;
      return {
        ...d,
        isHoliday,
        twoDays,
        price: total(isHoliday ? d.holidayPrice : d.normalPrice),
        regularPrice: d.regularPrice ? total(d.regularPrice) : d.regularPrice,
      };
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

async function rpc(name, args) {
  const { url, anonKey, businessId } = C.supabase;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(args ?? { p_negocio: businessId }),
      signal: abort.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Fechas sin ninguna unidad libre. Si la consulta falla no se bloquea nada: la disponibilidad se confirma por WhatsApp.
export async function loadBusyDates() {
  try {
    // Esta función no recibe p_negocio (usa el negocio público): solo el rango, en fechas AAAA-MM-DD de Ecuador.
    const desde = todayInEcuador();
    const hasta = new Date(Date.parse(`${desde}T00:00:00Z`) + BUSY_DAYS_AHEAD * 86400000).toISOString().slice(0, 10);
    const rows = await rpc("fechas_ocupadas_publicas", { p_desde: desde, p_hasta: hasta });
    if (!Array.isArray(rows)) throw new Error("Respuesta sin lista de fechas");
    const dates = rows.map((r) => String(typeof r === "string" ? r : r?.fecha ?? "").slice(0, 10));
    return new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  } catch (error) {
    console.warn("Disponibilidad por fecha no disponible.", error);
    return new Set();
  }
}

export async function loadData() {
  try {
    const data = await rpc("tarifas_publicas_turismo");
    if (!Array.isArray(data?.destinos)) throw new Error("Respuesta sin destinos");
    const destinations = data.destinos.map(toDestination).filter(Boolean);
    if (!destinations.length) throw new Error("No hay destinos publicables");
    const pick = (key) => data.cotizador_base?.[key] ?? data[key];
    return {
      live: true,
      destinations,
      quote: toQuote(data.cotizador_base, data.cotizador_base?.recargo_feriado_km_pct ?? data.recargo_feriado_km_pct, {
        extraDayPct: pick("recargo_dia_adicional_pct"),
        halfDayPct: pick("medio_dia_retorno_pct"),
        driverNight: pick("viatico_chofer_noche"),
      }),
      holidaysEnabled: data.recargo_feriado_habilitado === true,
      holidays: new Set(Array.isArray(data.fechas_feriado) ? data.fechas_feriado : []),
    };
  } catch (error) {
    console.warn("Tarifas en vivo no disponibles; se muestra el respaldo.", error);
    return fallbackData();
  }
}

// Precio estimado de la furgoneta completa para una ruta libre (null si no hay tarifa por km).
// En feriado el recargo se suma sobre la tarifa base y se redondea igual que ella.
export function estimateTrip(kmOneWay, quote, holiday = false) {
  if (!quote?.ratePerKm || !(kmOneWay > 0)) return null;
  const round = (value) => {
    const clean = Number(value.toFixed(6)); // evita que 100.0000001 suba a 105
    return quote.roundTo5 ? Math.ceil(clean / 5) * 5 : Math.round(clean * 100) / 100;
  };
  const base = round((kmOneWay * 2 + quote.marginKm) * quote.ratePerKm);
  return holiday ? round(base * (1 + quote.holidayPct / 100)) : base;
}
