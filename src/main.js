import { SITE_CONFIG as C } from "./config.js";
import { loadData, fallbackData, estimateTrip, destinationsFor, isHolidayDate } from "./tarifas.js";
import { createDatePicker, numericDate } from "./calendario.js";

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
const msgGeneral = "¡Hola! Vi la web y quiero consultar disponibilidad para un viaje a la playa desde Guayaquil. ¿Podrían ayudarme con la disponibilidad para mi fecha?";
const people = (n) => `${n} ${n === 1 ? "persona" : "personas"}`;
const msgDest = (d, n, date) => `¡Hola! Vi la web y quiero consultar disponibilidad para un viaje a ${d.name} (${money(d.price)} por grupo, ida y vuelta${d.isHoliday ? ", tarifa de feriado" : ""}) para ${people(n)}. ${date ? `Fecha del viaje: ${numericDate(date)}.` : "Quisiera consultar disponibilidad para una fecha."}`;
const msgCustom = (dest, km, n, total, date, holiday) => `¡Hola! Vi la web y quiero consultar disponibilidad para un viaje privado de ida y vuelta desde Guayaquil.\nDestino: ${dest}\nKilómetros solo de ida: ${km} km\nCantidad de personas: ${n}\nFecha del viaje: ${date ? numericDate(date) + (holiday ? " (feriado: aplica recargo)" : "") : "por definir"}\nTarifa estimada: ${total === null ? "por confirmar" : `${money(total)} (furgoneta completa${holiday ? ", sin recargo de feriado" : ""})`}`;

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
document.querySelectorAll('[data-wa="general"]').forEach((a) => setWa(a, msgGeneral));

// ---------- Destinos y Stepper ----------
let data = fallbackData();
let ready = false;
let tripDate = null;
let capacity = data.quote.capacity;
let pax = capacity;
const paxCount = $("#pax-count");
const btnDec = $("#pax-dec");
const btnInc = $("#pax-inc");
const qPax = $("#q-pax");
const qDec = $("#q-pax-dec");
const qInc = $("#q-pax-inc");

const perPersonText = (d) =>
  pax === capacity
    ? `Desde ${money(d.price / capacity)} por persona si viajan ${capacity}`
    : `Referencia: ${money(d.price / pax)} por persona si viajan ${pax}`;

let cards = [];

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
  if (d.isHoliday) ph.append(el("span", "badge-holiday", "Por feriado"));

  const body = el("div", "card-body");
  const price = el("div", "price");

  const priceRow = el("div", "price-row");
  priceRow.append(el("strong", "", money(d.price)));
  if (d.regularPrice && d.regularPrice > d.price) {
    priceRow.append(el("s", "old-price", money(d.regularPrice)));
    const desc = Math.round(((d.regularPrice - d.price) / d.regularPrice) * 100);
    if (desc > 0) priceRow.append(el("span", "badge-discount", `-${desc}%`));
  }

  price.append(priceRow, el("span", "tag-trip", "Por grupo · ida y vuelta"));

  const per = el("p", "per", perPersonText(d));
  const a = el("a", "btn wa", "Consultar este destino");
  setWa(a, msgDest(d, pax, tripDate));

  body.append(el("h3", "", d.name), el("p", "", d.description), price, per, a);
  li.append(ph, body);
  cards.push({ d, per, a });
  return li;
}

function renderCards() {
  const container = $("#cards");
  if (!container) return;
  cards = [];
  container.replaceChildren(...destinationsFor(data, tripDate).map(buildCard));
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
    per.textContent = perPersonText(d);
    if (waValid) a.href = waLink(msgDest(d, pax, tripDate));
  });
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

const currentEstimate = (km) => (km === null || !ready ? null : estimateTrip(km, data.quote));
const readDest = () => destInput.value.trim().replace(/\s+/g, " ");

// El botón es un enlace normal (como el de las tarjetas): su destino se mantiene al día mientras se escribe.
function updateQuoteLink() {
  if (!waValid) return;
  const dest = readDest();
  const km = readKm();
  quoteSend.href = waLink(dest.length >= 3 && km !== null ? msgCustom(dest, km, pax, currentEstimate(km), tripDate, isHolidayDate(data, tripDate)) : msgGeneral);
}

function updateEstimate() {
  if (!quoteForm) return;
  const km = readKm();
  const total = currentEstimate(km);
  let hint = "";
  if (!ready) hint = "Cargando tarifas…";
  else if (km === null) hint = "Ingresa los kilómetros para ver el estimado.";
  else if (total === null) hint = "Te confirmamos el valor por WhatsApp.";
  $("#q-total").textContent = total === null ? "—" : money(total);
  $("#q-person").textContent = total === null ? "—" : money(total / pax);
  $("#q-person-label").textContent = `Valor estimado por persona (si viajan ${pax})`;
  $("#q-hint").textContent = hint;
  $("#q-holiday").textContent = isHolidayDate(data, tripDate)
    ? `El ${numericDate(tripDate)} es feriado: aplica recargo por feriado. El estimado no lo incluye; te confirmamos el valor final por WhatsApp.`
    : "";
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

const datePicker = createDatePicker({
  button: $("#q-date"),
  value: $("#q-date-value"),
  panel: $("#q-calendar"),
  isHoliday: (iso) => isHolidayDate(data, iso),
  holidaysEnabled: () => data.holidaysEnabled,
  onChange: (iso) => {
    tripDate = iso;
    quoteErr.textContent = "";
    if (ready) renderCards();
    updatePaxDisplay();
  },
});

updatePaxDisplay();

loadData().then((result) => {
  const wasFull = pax === capacity;
  data = result;
  ready = true;
  capacity = data.quote.capacity;
  pax = wasFull ? capacity : Math.min(pax, capacity);
  renderCards();
  updatePaxDisplay();
  datePicker.refresh();
});

// ---------- Carrusel ----------
const track = $("#track");
const dots = $("#dots");

if (track && dots && Array.isArray(C.carousel)) {
  C.carousel.forEach((s, i) => {
    const f = el("figure", "slide");
    f.setAttribute("aria-label", `${i + 1} de ${C.carousel.length}`);
    
    const ph = el("div", "ph slide-ph");
    ph.append(el("span", "ph-name", s.label || "Furgoneta"));
    
    const img = new Image();
    img.src = s.image;
    img.alt = s.label;
    img.width = 960;
    img.height = 640;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => img.remove());
    ph.append(img);
    
    f.append(ph, el("figcaption", "", s.label));
    track.append(f);

    const b = el("button", "dot");
    b.type = "button";
    b.setAttribute("aria-label", `Ir a la foto ${i + 1}`);
    b.addEventListener("click", () => go(i));
    dots.append(b);
  });

  const slides = [...track.children];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  
  const idx = () => {
    if (!slides.length || !slides[0].offsetWidth) return 0;
    return Math.round(track.scrollLeft / slides[0].offsetWidth);
  };

  function go(i) {
    if (!slides.length) return;
    const n = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: slides[n].offsetLeft - track.offsetLeft, behavior: reduce ? "auto" : "smooth" });
  }

  function mark() {
    const c = idx();
    [...dots.children].forEach((d, i) => d.setAttribute("aria-current", String(i === c)));
  }

  track.addEventListener("scroll", () => requestAnimationFrame(mark), { passive: true });
  
  const prevBtn = $("#prev");
  const nextBtn = $("#next");
  if (prevBtn) prevBtn.addEventListener("click", () => go(idx() - 1));
  if (nextBtn) nextBtn.addEventListener("click", () => go(idx() + 1));
  
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") go(idx() + 1);
    if (e.key === "ArrowLeft") go(idx() - 1);
  });

  mark();
}

// ---------- FAQ ----------
const faqList = $("#faq-list");
if (faqList) {
  const faq = [
    ["¿Cuántas personas pueden viajar?", `Hasta ${C.maxPassengers} pasajeros con comodidad, además del conductor profesional.`],
    ["¿El precio es por persona o por grupo?", "Es por grupo. El valor por persona es solo una referencia: se divide el total entre quienes viajan."],
    ["¿El precio incluye ida y vuelta?", `Sí. Cada tarifa corresponde al viaje redondo. Salida habitual ${C.defaultDepartureTime} y retorno habitual ${C.defaultReturnTime}.`],
    ["¿Desde dónde sale la furgoneta?", `Las salidas son desde ${C.origin}.`],
    ["¿Pueden recogernos en una dirección acordada?", "Sí. La tarifa base incluye recogida en un único domicilio o punto de encuentro acordado. Si desean agregar puntos de recogida adicionales, se aplica un costo extra que varía según la distancia de cada parada."],
    ["¿Podemos llevar hieleras, bolsos o carpas?", "La unidad tiene una parrilla superior amplia para equipaje. Para cargas grandes, confirma por WhatsApp."],
    ["¿Podemos coordinar otro horario?", "Sí, previa coordinación. Escríbenos con la hora que necesitan."],
    ["¿Qué ocurre si queremos viajar a otro destino?", "Usa el cotizador «¿Buscas otro destino?» para playas, balnearios, complejos recreacionales o escapadas. Verás un estimado y confirmamos la disponibilidad por WhatsApp."],
    ["¿Cómo confirmamos la disponibilidad?", "Por WhatsApp. Enviar un mensaje no confirma la reserva: fecha, disponibilidad y recogida se acuerdan con el servicio."],
  ];

  faqList.append(...faq.map(([q, a]) => {
    const d = el("details");
    d.append(el("summary", "", q), el("p", "", a));
    return d;
  }));
}