import { SITE_CONFIG as C } from "./config.js";
import { loadData, loadBusyDates, fallbackData, estimateTrip, destinationsFor, isHolidayDate, twoDayTotal } from "./tarifas.js";
import { createDatePicker, numericDate, nextDay, todayInEcuador } from "./calendario.js";

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { 
  const n = document.createElement(tag); 
  if (cls) n.className = cls; 
  if (text) n.textContent = text; 
  return n; 
};
const money = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

// ---------- WhatsApp ----------
const waValid = /^593\d{9}$/.test(C.whatsappNumber);
const waLink = (msg) => `https://wa.me/${C.whatsappNumber}?text=${encodeURIComponent(msg)}`;
const people = (n) => `${n} ${n === 1 ? "persona" : "personas"}`;
const dateText = (date) => (date ? numericDate(date) : "por definir");
// Duración del viaje: 1 día (por defecto) o 2 días con pernocta y regreso por la mañana o la tarde del día 2.
const trip = { days: 1, back: "tarde" };
const durationLine = () =>
  trip.days === 2 ? `Duración: 2 días (regreso el segundo día ${trip.back === "manana" ? "por la mañana - 12:00 PM" : "por la tarde - 5:00 PM"})` : null;
const msgGeneral = (n, date) =>
  `¡Hola! Vi la web y quiero consultar disponibilidad para un viaje privado desde Guayaquil para ${people(n)}. Fecha del viaje: ${dateText(date)}.${durationLine() ? ` ${durationLine()}.` : ""}`;
// Un dato por línea y sin aclaraciones. El bot lee estas etiquetas y reconoce los feriados por la fecha.
const msgTrip = (lines) => ["¡Hola! Vi la web y quiero consultar disponibilidad para un viaje privado de ida y vuelta desde Guayaquil.", ...lines.filter(Boolean)].join("\n");
const price = (total) => (total === null ? "por confirmar" : money(total));
const msgDest = (d, n, date) => msgTrip([`Destino: ${d.name}`, `Cantidad de personas: ${n}`, `Fecha del viaje: ${dateText(date)}`, durationLine(), `Tarifa estimada: ${price(d.price)}`]);
const msgCustom = (dest, km, n, total, date) =>
  msgTrip([`Destino: ${dest}`, `Kilómetros solo de ida: ${km} km`, `Cantidad de personas: ${n}`, `Fecha del viaje: ${dateText(date)}`, durationLine(), `Tarifa estimada: ${price(total)}`]);

function setWa(a, msg) {
  if (!a) return;
  if (!waValid) {
    a.href = "#config-warning";
    a.setAttribute("aria-disabled", "true");
    a.classList.add("off");
    a.addEventListener("click", (e) => e.preventDefault());
    return;
  }
  a.href = waLink(msg);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
}

// ---------- Tema claro / oscuro ----------
// El tema inicial lo pone el script del <head>; aquí solo se cambia y se recuerda.
const themeBtn = $("#theme-toggle");
const savedTheme = () => {
  try {
    return localStorage.getItem("tema");
  } catch {
    return null;
  }
};
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeBtn.setAttribute("aria-label", theme === "dark" ? "Activar modo claro" : "Activar modo oscuro");
  $('meta[name="theme-color"]').content = theme === "dark" ? "#081220" : "#FFFFFF";
}
themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem("tema", next);
  } catch {
    /* sin almacenamiento: el cambio dura hasta recargar */
  }
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!savedTheme()) applyTheme(e.matches ? "dark" : "light");
});
applyTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");

// ---------- Datos globales ----------
document.querySelectorAll("[data-brand]").forEach((n) => (n.textContent = C.businessName));
const brandText = $("[data-brand-text]");
if (brandText) brandText.textContent = C.businessName;

const depEl = $("[data-dep]");
if (depEl) depEl.textContent = C.defaultDepartureTime;

const retEl = $("[data-ret]");
if (retEl) retEl.textContent = C.defaultReturnTime;

const origEl = $("[data-origin]");
if (origEl) origEl.textContent = C.origin;

if (!waValid) {
  const warnEl = $("#config-warning");
  if (warnEl) warnEl.hidden = false;
}
const generalLinks = [...document.querySelectorAll('[data-wa="general"]')];

// ---------- Destinos y Stepper ----------
let data = fallbackData();
let ready = false;
let tripDate = null;
let busyDates = new Set();
let capacity = data.quote.capacity;
let pax = capacity;
const paxCount = $("#pax-count");
const btnDec = $("#pax-dec");
const btnInc = $("#pax-inc");
const qPax = $("#q-pax");
const qDec = $("#q-pax-dec");
const qInc = $("#q-pax-inc");

// Los montos cuentan suavemente desde el valor anterior hasta el nuevo.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const shownAmounts = new Map();
function showAmount(node, key, value, format = money) {
  if (node.dataset.target === String(value)) return; // ya muestra (o va hacia) ese valor
  node.dataset.target = String(value);
  const from = shownAmounts.get(key);
  shownAmounts.set(key, value);
  if (from === undefined || from === value || calm.matches || document.hidden) {
    node.textContent = format(value);
    return;
  }
  const whole = Number.isInteger(from) && Number.isInteger(value);
  const start = performance.now();
  const current = () => node.dataset.target === String(value);
  const tick = (now) => {
    if (!current()) return;
    const t = Math.min(1, Math.max(0, (now - start) / 450));
    const v = from + (value - from) * (1 - (1 - t) ** 3);
    node.textContent = format(t === 1 ? value : whole ? Math.round(v) : Math.round(v * 100) / 100);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setTimeout(() => current() && (node.textContent = format(value)), 600); // por si el navegador pausa la animación
}
function clearAmount(node, key) {
  delete node.dataset.target;
  shownAmounts.delete(key);
  node.textContent = "—";
}
const showPerPerson = (node, d) => {
  const n = pax;
  showAmount(node, `per:${d.name}`, d.price / n, (v) => `Referencia: ${money(v)} por persona si viajan ${n}`);
};

let cards = [];
generalLinks.forEach((a) => setWa(a, msgGeneral(pax, tripDate)));
const destMessage = (d) => msgDest(d, pax, tripDate);

function buildCard(d) {
  const li = el("article", "card");
  const ph = el("div", "ph");
  ph.append(el("span", "ph-name", d.name));
  if (d.image) {
    const img = new Image();
    img.alt = `Foto de ${d.name}`;
    img.width = 640;
    img.height = 480;
    img.loading = "lazy";
    img.decoding = "async";
    let backup = d.backupImage;
    img.addEventListener("error", () => {
      if (!backup) return img.remove();
      img.src = backup;
      backup = null;
    });
    img.src = d.image;
    ph.append(img);
  }
  if (d.kind) ph.append(el("span", "badge-kind", d.kind));
  if (d.isHoliday) ph.append(el("span", "badge-holiday", "Por feriado"));

  const body = el("div", "card-body");
  const price = el("div", "price");

  const priceRow = el("div", "price-row");
  const amount = el("strong");
  showAmount(amount, `card:${d.name}`, d.price);
  priceRow.append(amount);
  if (d.regularPrice && d.regularPrice > d.price) {
    priceRow.append(el("s", "old-price", money(d.regularPrice)));
    const desc = Math.round(((d.regularPrice - d.price) / d.regularPrice) * 100);
    if (desc > 0) priceRow.append(el("span", "badge-discount", `-${desc}%`));
  }

  price.append(priceRow, el("span", "tag-trip", d.twoDays ? "Por grupo · 2 días" : "Por grupo · ida y vuelta"));

  const per = el("p", "per");
  showPerPerson(per, d);
  const a = el("a", "btn wa", "Consultar este destino");
  setWa(a, destMessage(d));

  const note = d.twoDays ? [el("p", "dur-note", "Incluye 2 días y viático de chofer")] : [];
  const opening = d.notice ? [el("p", "open-note", d.notice)] : [];
  body.append(el("h3", "", d.name), el("p", "desc", d.description), ...opening, price, ...note, per, a);
  li.append(ph, body);
  cards.push({ d, per, a });
  return li;
}

function renderCards() {
  const container = $("#cards");
  if (!container) return;
  cards = [];
  container.replaceChildren(...destinationsFor(data, tripDate, trip).map(buildCard));
  container.removeAttribute("aria-busy");
  const status = $("#cards-status");
  if (status) status.textContent = data.live ? "" : "No pudimos actualizar las tarifas: mostramos precios de referencia. Confírmalos por WhatsApp.";
}

// Única fuente del número de personas: actualiza ambos selectores, las tarjetas y el cotizador.
const clampPax = (n) => Math.min(capacity, Math.max(1, Math.floor(n)));

function updatePaxDisplay() {
  if (paxCount) paxCount.textContent = pax;
  if (qPax) {
    qPax.max = capacity;
    if (qPax.value !== String(pax)) qPax.value = pax;
  }
  [btnDec, qDec].forEach((b) => b && (b.disabled = pax <= 1));
  [btnInc, qInc].forEach((b) => b && (b.disabled = pax >= capacity));
  cards.forEach(({ d, per, a }) => {
    showPerPerson(per, d);
    if (waValid) a.href = waLink(destMessage(d));
  });
  if (waValid) generalLinks.forEach((a) => (a.href = waLink(msgGeneral(pax, tripDate))));
  updateEstimate();
}

function setPax(n) {
  pax = clampPax(n);
  updatePaxDisplay();
}

[btnDec, qDec].forEach((b) => b?.addEventListener("click", () => setPax(pax - 1)));
[btnInc, qInc].forEach((b) => b?.addEventListener("click", () => setPax(pax + 1)));

// Mientras se escribe solo se aplican números desde 1; un campo vacío se restaura al salir.
qPax?.addEventListener("input", () => {
  if (Number(qPax.value) >= 1) setPax(Number(qPax.value));
});
qPax?.addEventListener("change", () => setPax(qPax.value === "" ? pax : Number(qPax.value)));
qPax?.addEventListener("blur", () => (qPax.value = pax));
qPax?.addEventListener("focus", () => qPax.select());

// ---------- Cotizador instantáneo ----------
const quoteForm = $("#quote");
const destInput = $("#q-dest");
const kmInput = $("#q-km");
const quoteErr = $("#q-err");
const quoteSend = $("#q-send");
const MAX_KM = 1500;

const readKm = () => {
  const raw = kmInput.value.trim().replace(/\s*km\.?$/i, "").replace(",", ".");
  const km = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
  return km > 0 && km <= MAX_KM ? km : null;
};

// Porcentaje de feriado que aplica a una ruta libre en la fecha elegida (0 si no aplica).
const holidayPct = () => (isHolidayDate(data, tripDate) ? data.quote.holidayPct : 0);
const currentEstimate = (km) => {
  if (km === null || !ready) return null;
  const base = estimateTrip(km, data.quote, holidayPct() > 0);
  return base !== null && trip.days === 2 ? twoDayTotal(base, data.quote, trip.back) : base;
};
const readDest = () => destInput.value.trim().replace(/\s+/g, " ");

// El botón es un enlace normal (como el de las tarjetas): su destino se mantiene al día mientras se escribe.
function updateQuoteLink() {
  if (!waValid) return;
  const dest = readDest();
  const km = readKm();
  quoteSend.href = waLink(dest.length >= 3 && km !== null ? msgCustom(dest, km, pax, currentEstimate(km), tripDate) : msgGeneral(pax, tripDate));
}

function updateEstimate() {
  if (!quoteForm) return;
  const km = readKm();
  const total = currentEstimate(km);
  let hint = "";
  if (!ready) hint = "Cargando tarifas…";
  else if (km === null) hint = "Ingresa los kilómetros para ver el estimado.";
  else if (total === null) hint = "Te confirmamos el valor por WhatsApp.";
  else if (trip.days === 2) hint = "Incluye 2 días y viático de chofer.";
  if (total === null) {
    clearAmount($("#q-total"), "q-total");
    clearAmount($("#q-person"), "q-person");
  } else {
    showAmount($("#q-total"), "q-total", total);
    showAmount($("#q-person"), "q-person", total / pax);
  }
  $("#q-person-label").textContent = `Valor estimado por persona (si viajan ${pax})`;
  $("#q-hint").textContent = hint;
  const pct = holidayPct();
  $("#q-holiday").textContent = !pct
    ? ""
    : total === null
      ? `El ${numericDate(tripDate)} es feriado: se aplica un recargo del +${pct} %.`
      : `El ${numericDate(tripDate)} es feriado: el valor mostrado ya incluye el recargo por feriado (+${pct} %).`;
  updateQuoteLink();
}

if (quoteForm) {
  kmInput.addEventListener("input", () => {
    quoteErr.textContent = "";
    updateEstimate();
  });
  destInput.addEventListener("input", () => {
    quoteErr.textContent = "";
    updateQuoteLink();
  });

  // Si faltan datos, no se abre WhatsApp y se indica qué completar.
  quoteSend.addEventListener("click", (e) => {
    const fail = (text, field) => {
      e.preventDefault();
      quoteErr.textContent = text;
      field?.focus();
    };
    if (readDest().length < 3) return fail("Escribe el nombre del destino.", destInput);
    if (readKm() === null) return fail(`Indica los kilómetros solo de ida (hasta ${MAX_KM}).`, kmInput);
    if (!waValid) return fail("El contacto de WhatsApp aún no está configurado.");
    quoteErr.textContent = "";
    updateQuoteLink();
  });

  // La tecla Enter en cualquier casilla equivale a pulsar el botón.
  quoteForm.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.target.tagName !== "INPUT") return;
    e.preventDefault();
    quoteSend.click();
  });
  quoteForm.addEventListener("submit", (e) => e.preventDefault());
}

// Única fuente de la fecha: los calendarios de arriba y del cotizador siempre muestran la misma.
function setDate(iso) {
  tripDate = iso;
  quoteErr.textContent = "";
  datePickers.forEach((p) => p.show(iso));
  if (ready) renderCards();
  updatePaxDisplay();
}

const datePickers = ["top", "q"].map((id) =>
  createDatePicker({
    button: $(`#${id}-date`),
    value: $(`#${id}-date-value`),
    panel: $(`#${id}-calendar`),
    isHoliday: (iso) => isHolidayDate(data, iso),
    isBusy: (iso) => busyDates.has(iso),
    tripDays: () => trip.days,
    holidaysEnabled: () => data.holidaysEnabled,
    onSelect: setDate,
  })
);

// Duración: la barra superior y el cotizador comparten el mismo estado.
const tripUnavailable = (iso) => busyDates.has(iso) || (trip.days === 2 && busyDates.has(nextDay(iso)));

// Antes de abrir WhatsApp se revalida la fecha (texto AAAA-MM-DD, hora de Ecuador): puede haber pasado o haberse ocupado.
function dateProblem() {
  if (!tripDate) return "";
  if (tripDate < todayInEcuador()) return "La fecha elegida ya pasó. Elige otra fecha.";
  if (!tripUnavailable(tripDate)) return "";
  return trip.days === 2
    ? "Esa fecha y el día siguiente ya no tienen unidades disponibles. Elige otra fecha."
    : "La fecha elegida ya no tiene unidades disponibles. Elige otra fecha.";
}

document.addEventListener(
  "click",
  (e) => {
    if (!e.target.closest?.('a[href*="wa.me"]')) return;
    const problem = dateProblem();
    if (!problem) return;
    e.preventDefault();
    e.stopPropagation();
    setDate(null);
    quoteErr.textContent = problem;
    const status = $("#cards-status");
    if (status) status.textContent = problem;
  },
  true
);

const tripMounts = [...document.querySelectorAll("[data-trip-opts]")].map((box) => {
  const group = (label, aria, options, key) => {
    const g = el("div", `seg seg-${key}`);
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", aria);
    const pill = el("div", "seg-pill");
    const buttons = options.map(([value, text]) => {
      const b = el("button", "seg-btn", text);
      b.type = "button";
      b.dataset.value = String(value);
      b.addEventListener("click", () => setTrip({ [key]: value }));
      pill.append(b);
      return b;
    });
    g.append(el("span", "seg-label", label), pill);
    return { g, buttons, key };
  };
  const dur = group("Duración:", "Duración del viaje", [[1, "1 día"], [2, "2 días"]], "days");
  const back = group("Regreso día 2:", "Regreso del segundo día", [["manana", "Mañana (12 PM)"], ["tarde", "Tarde (5 PM)"]], "back");
  box.append(dur.g, back.g);
  return [dur, back];
});

function syncTripControls() {
  tripMounts.forEach(([dur, back]) => {
    dur.buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === String(trip.days))));
    back.buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === trip.back)));
    back.g.hidden = trip.days !== 2;
  });
}

function setTrip(change) {
  Object.assign(trip, change);
  syncTripControls();
  quoteErr.textContent = "";
  if (tripDate && tripUnavailable(tripDate)) {
    setDate(null);
    quoteErr.textContent = "Esa fecha y el día siguiente no están libres para un viaje de 2 días. Elige otra fecha.";
    return;
  }
  if (ready) renderCards();
  updatePaxDisplay();
  datePickers.forEach((p) => p.refresh());
}

syncTripControls();
updatePaxDisplay();

loadData().then((result) => {
  const wasFull = pax === capacity;
  data = result;
  ready = true;
  capacity = data.quote.capacity;
  pax = wasFull ? capacity : Math.min(pax, capacity);
  renderCards();
  updatePaxDisplay();
  datePickers.forEach((p) => p.refresh());
});

loadBusyDates().then((dates) => {
  busyDates = dates;
  if (tripDate && tripUnavailable(tripDate)) {
    setDate(null);
    quoteErr.textContent = "La fecha que elegiste ya no tiene unidades disponibles.";
  }
  datePickers.forEach((p) => p.refresh());
});

// ---------- Botón flotante de WhatsApp ----------
// Se aparta mientras los botones del inicio están a la vista o hay un calendario abierto.
const fab = $(".fab");
const heroActions = $(".hero .actions");
if (fab && heroActions) {
  const calendars = [...document.querySelectorAll(".calendar")];
  let heroVisible = true;
  const sync = () => fab.classList.toggle("away", heroVisible || calendars.some((c) => !c.hidden));
  new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    sync();
  }, { rootMargin: "-60px 0px 0px 0px" }).observe(heroActions);
  const watcher = new MutationObserver(sync);
  calendars.forEach((c) => watcher.observe(c, { attributes: true, attributeFilter: ["hidden"] }));
  sync();
}

// ---------- Carrusel ----------
// Las fotos se deslizan de lado. Avanza solo cada 3 s; cualquier interacción lo detiene y vuelve tras 10 s de inactividad.
const SLIDE_MS = 3000;
const IDLE_MS = 10000;
const track = $("#track");
const dots = $("#dots");

if (track && dots && C.carousel?.length) {
  const gallery = track.closest(".carousel");
  const strip = el("div", "strip");
  track.append(strip);
  const slides = C.carousel.map((s, i) => {
    const f = el("figure", "slide");
    f.setAttribute("aria-label", `${i + 1} de ${C.carousel.length}`);

    const ph = el("div", "ph slide-ph");
    ph.append(el("span", "ph-name", s.label || "Furgoneta"));
    const img = new Image();
    img.alt = s.label;
    img.width = 960;
    img.height = 540;
    img.loading = "lazy";
    img.decoding = "async";
    img.draggable = false;
    if (s.position) img.style.objectPosition = s.position;
    img.addEventListener("error", () => img.remove());
    img.src = s.image;
    ph.append(img);

    f.append(ph, el("figcaption", "", s.label));

    const b = el("button", "dot");
    b.type = "button";
    b.setAttribute("aria-label", `Ir a la foto ${i + 1}`);
    b.addEventListener("click", () => go(i));
    dots.append(b);
    return f;
  });

  // Una copia en cada extremo permite que el bucle siga hacia el mismo lado, sin rebobinar.
  const total = slides.length;
  const copy = (f) => {
    const c = f.cloneNode(true);
    c.setAttribute("aria-hidden", "true");
    return c;
  };
  strip.append(copy(slides[total - 1]), ...slides, copy(slides[0]));

  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let pos = 1; // posición en la tira, contando la copia inicial
  let current = 0;
  let visible = false;
  let paused = false;
  let timer = 0;
  let idle = 0;

  function place(animate, drag = 0) {
    strip.style.transition = animate ? "" : "none";
    strip.style.transform = `translateX(calc(${-pos * 100}% + ${drag}px))`;
    if (!animate) void strip.offsetWidth; // aplica el salto antes de volver a animar
  }

  // Si está parada sobre una copia, salta sin animación a la foto real equivalente.
  function settle() {
    if (pos > 0 && pos <= total) return;
    pos = current + 1;
    place(false);
  }

  function mark() {
    slides.forEach((f, n) => f.setAttribute("aria-hidden", String(n !== current)));
    [...dots.children].forEach((d, n) => d.setAttribute("aria-current", String(n === current)));
  }

  // i va de -1 a total: los extremos caen sobre las copias.
  function slideTo(i) {
    pos = i + 1;
    current = (i + total) % total;
    place(true);
    mark();
  }

  function go(i) {
    settle();
    slideTo(i);
  }

  function step(d) {
    settle();
    slideTo(current + d);
  }

  strip.addEventListener("transitionend", (e) => {
    if (e.target === strip && e.propertyName === "transform") settle();
  });

  // Programa la siguiente foto solo si la galería se ve y nadie la está usando.
  function play() {
    clearTimeout(timer);
    if (paused || !visible || document.hidden || reduce.matches) return;
    timer = setTimeout(() => {
      step(1);
      play();
    }, SLIDE_MS);
  }

  function hold() {
    paused = true;
    clearTimeout(timer);
    clearTimeout(idle);
    idle = setTimeout(() => {
      paused = false;
      play();
    }, IDLE_MS);
  }

  for (const type of ["pointerenter", "pointermove", "pointerdown", "click", "keydown", "focusin", "wheel"]) {
    gallery.addEventListener(type, hold, { passive: true });
  }

  $("#prev")?.addEventListener("click", () => step(-1));
  $("#next")?.addEventListener("click", () => step(1));
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  });

  // Deslizar con el dedo o arrastrar con el mouse: la foto sigue al puntero.
  let startX = null;
  const release = (dx) => {
    startX = null;
    if (Math.abs(dx) > 40) slideTo(current + (dx < 0 ? 1 : -1));
    else place(true);
    hold();
  };
  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    settle();
    startX = e.clientX;
    try {
      track.setPointerCapture(e.pointerId);
    } catch {
      /* el puntero ya no está activo */
    }
  });
  track.addEventListener("pointermove", (e) => {
    if (startX !== null) place(false, e.clientX - startX);
  });
  track.addEventListener("pointerup", (e) => {
    if (startX !== null) release(e.clientX - startX);
  });
  track.addEventListener("pointercancel", () => {
    if (startX !== null) release(0);
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    play();
  }, { threshold: 0.4 }).observe(track);
  document.addEventListener("visibilitychange", play);
  reduce.addEventListener("change", play);

  place(false);
  mark();
}

// ---------- FAQ ----------
const faqList = $("#faq-list");
if (faqList) {
  const faq = [
    ["El viaje", [
      ["¿A dónde viajan?", "Desde Guayaquil a playas como Villamil, Salinas, San Pablo, Ayangue y Montañita, y a balnearios, parques y complejos turísticos como Garza Roja. Si tu destino no aparece, usa el cotizador por kilómetros."],
      ["¿El precio es por persona o por grupo?", "Por grupo. Pagas la furgoneta completa, ida y vuelta, solo para ustedes. El valor por persona es una referencia."],
      ["¿Qué incluye la tarifa?", "El traslado privado ida y vuelta con conductor profesional, aire acondicionado, parrilla en el techo para equipaje y los peajes en carretera."],
      ["¿Qué no incluye?", "El parqueadero o garaje en el destino corre por cuenta del grupo (al igual que consumos o ingresos en complejos privados)."],
      ["¿Cuántas personas pueden viajar?", `Hasta ${C.maxPassengers} pasajeros, además del conductor.`],
      ["¿Podemos llevar hieleras, maletas o carpas?", "Sí, van en la parrilla del techo. Si llevan algo muy grande, avísanos antes."],
    ]],
    ["Horarios y recogida", [
      ["¿A qué hora salimos y regresamos?", `El horario base es de ${C.defaultDepartureTime} a ${C.defaultReturnTime}.`],
      ["¿Podemos salir antes de las 7:00 AM?", "Sí, con un adicional de $5 por hora anticipada en destinos hasta 60 km de ida, y $10 por hora en destinos más lejanos."],
      ["¿Podemos regresar más tarde?", "Sí, hasta las 7:00 PM. Cada hora extra cuesta $5 si el destino está a 60 km o menos de ida, y $10 si está más lejos. Tienen 15 minutos de cortesía."],
      ["¿Dónde nos recogen?", "En un punto acordado en Guayaquil. Si necesitan recogidas adicionales, tienen un costo según la distancia."],
    ]],
    ["Reservas y cambios", [
      ["¿Cómo reservamos?", "Cotiza tu destino y fecha en la web y escríbenos por WhatsApp para verificar disponibilidad. Una vez confirmada la fecha, te enviamos los datos para transferir el 30 % de anticipo; con ese comprobante tu fecha queda apartada y el 70 % restante lo cancelas al momento de abordar."],
      ["¿Qué pasa si nosotros cancelamos el viaje?", "Si nos avisas con al menos 3 días de anticipación a la fecha del viaje, te devolvemos el 100 % del anticipo. Si avisas con menos de 3 días, el anticipo no es reembolsable."],
      ["¿Qué pasa si el complejo o destino cierra ese día por fuerza mayor?", "Si el parque, complejo o vía cierra el día del viaje por mantenimiento, clima extremo o fuerza mayor, puedes elegir entre reprogramar la fecha sin costo, cambiar a otro destino pagando solo la diferencia de tarifa, o solicitar la devolución de tu anticipo."],
    ]],
    ["Precios especiales", [
      ["¿Hacen viajes de 2 días?", "Sí. Selecciona «2 días» junto a la fecha para ver el total con el viático del conductor incluido. El segundo día el retorno puede ser antes de las 12:00 PM o antes de las 5:00 PM, según el plan elegido."],
      ["¿Hay recargo en feriados?", "Sí, en feriados y temporada alta aplica un recargo sobre la tarifa normal. Selecciona la fecha exacta en el calendario del cotizador para ver el valor total actualizado al instante."],
    ]],
  ];

  faq.forEach(([title, items]) => {
    faqList.append(el("h3", "faq-group", title), ...items.map(([q, a]) => {
      const d = el("details");
      d.append(el("summary", "", q), el("p", "", a));
      return d;
    }));
  });
}