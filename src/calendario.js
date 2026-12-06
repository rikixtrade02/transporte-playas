// Selector opcional de fecha del viaje: cápsula + calendario mensual. Las fechas son texto AAAA-MM-DD.
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DAYS_AHEAD = 430; // el calendario de feriados de Supabase llega hasta aquí

const parts = (iso) => iso.split("-").map(Number);
const toIso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

export const todayInEcuador = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());

export const shortDate = (iso) => {
  const [y, m, d] = parts(iso);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
};

export const nextDay = (iso) => {
  const [y, m, d] = parts(iso);
  return toIso(y, m, d + 1);
};

export const numericDate = (iso) => iso.split("-").reverse().join("/"); // DD/MM/AAAA

// La fecha elegida la guarda quien usa el selector: onSelect la pide y show() la refleja en cada calendario.
export function createDatePicker({ button, value, panel, isHoliday, isBusy, holidaysEnabled, tripDays = () => 1, onSelect }) {
  let selected = null;
  let view = null; // [año, mes] visible

  const make = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    if (tag === "button") n.type = "button";
    return n;
  };

  const limits = () => {
    const min = todayInEcuador();
    const [y, m, d] = parts(min);
    return { min, max: toIso(y, m, d + DAYS_AHEAD) };
  };

  function draw(focusSelector) {
    const { min, max } = limits();
    const two = tripDays() === 2; // viaje de 2 días: también cuenta el día siguiente
    const [year, month] = view;
    const key = toIso(year, month, 1).slice(0, 7);

    const head = make("div", "cal-head");
    const prev = make("button", "cal-nav cal-prev", "‹");
    const next = make("button", "cal-nav cal-next", "›");
    prev.setAttribute("aria-label", "Mes anterior");
    next.setAttribute("aria-label", "Mes siguiente");
    prev.disabled = key <= min.slice(0, 7);
    next.disabled = key >= max.slice(0, 7);
    const move = (step, cls) => {
      view = parts(toIso(year, month + step, 1)).slice(0, 2);
      draw(cls);
    };
    prev.addEventListener("click", () => move(-1, ".cal-prev"));
    next.addEventListener("click", () => move(1, ".cal-next"));
    const title = make("strong", "cal-title", `${MONTHS[month - 1]} ${year}`);
    title.setAttribute("aria-live", "polite");
    head.append(prev, title, next);

    const grid = make("div", "cal-grid");
    ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"].forEach((d) => grid.append(make("span", "cal-dow", d)));
    const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    for (let i = 0; i < offset; i++) grid.append(make("span"));
    const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= total; day++) {
      const iso = toIso(year, month, day);
      const b = make("button", "cal-day", String(day));
      const outside = iso < min || iso > max;
      const busy = !outside && (isBusy(iso) || (two && isBusy(nextDay(iso))));
      const span = two && selected && (iso === selected || iso === nextDay(selected));
      const holiday = !busy && isHoliday(iso);
      b.dataset.date = iso;
      b.disabled = outside || busy;
      if (busy) b.classList.add("busy");
      if (span) b.classList.add("trip-span");
      if (holiday && !outside) b.classList.add("holiday");
      if (iso === min) b.classList.add("today");
      b.setAttribute("aria-pressed", String(iso === selected));
      b.setAttribute("aria-label", `${day} de ${MONTHS[month - 1]} de ${year}${holiday ? ", feriado" : ""}${busy ? ", no disponible" : ""}${span ? ", parte del viaje" : ""}`);
      b.addEventListener("click", () => {
        close(true);
        onSelect(iso);
      });
      grid.append(b);
    }

    const foot = make("div", "cal-foot");
    const clear = make("button", "cal-link", "Limpiar fecha");
    clear.disabled = !selected;
    clear.addEventListener("click", () => {
      close(true);
      onSelect(null);
    });
    const done = make("button", "cal-link", "Cerrar");
    done.addEventListener("click", () => close(true));
    foot.append(clear, done);

    panel.replaceChildren(head, grid);
    if (holidaysEnabled()) panel.append(make("p", "cal-legend legend-holiday", "Días marcados aplican tarifa de feriado"));
    panel.append(make("p", "cal-legend legend-busy", two ? "Días tachados en gris: sin cupo para 2 días seguidos" : "Días tachados en gris no disponibles"));
    if (two) panel.append(make("p", "cal-legend legend-span", "Se reserva la fecha elegida y el día siguiente"));
    panel.append(foot);
    if (focusSelector) panel.querySelector(`${focusSelector}:not(:disabled)`)?.focus();
  }

  function show(iso) {
    selected = iso;
    value.textContent = iso ? shortDate(iso) : "Opcional";
    button.classList.toggle("chosen", Boolean(iso));
    if (!panel.hidden) draw();
  }

  // Flota bajo el botón, sin ocupar sitio en la página y sin salirse de su contenedor.
  function place() {
    const box = panel.offsetParent;
    if (!box) return;
    panel.style.top = `${button.offsetTop + button.offsetHeight + 8}px`;
    panel.style.left = `${Math.max(0, Math.min(button.offsetLeft, box.clientWidth - panel.offsetWidth))}px`;
  }

  function open() {
    view = parts(selected || limits().min).slice(0, 2);
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    draw();
    place();
  }

  function close(refocus) {
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (refocus) button.focus({ preventScroll: true });
  }

  button.addEventListener("click", () => (panel.hidden ? open() : close()));
  // composedPath conserva el origen aunque el calendario se haya vuelto a dibujar.
  document.addEventListener("click", (e) => {
    const path = e.composedPath();
    if (!panel.hidden && !path.includes(panel) && !path.includes(button)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) close(true);
  });

  window.addEventListener("resize", () => {
    if (!panel.hidden) place();
  });

  return {
    show,
    refresh() {
      if (!panel.hidden) draw();
    },
  };
}
