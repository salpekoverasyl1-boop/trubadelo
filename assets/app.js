(function () {
  const S = window.TDStore;
  const $ = (sel) => document.querySelector(sel);
  const money = (n) => n.toLocaleString("ru-RU") + " ₸";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SLOTS = ["08:00–10:00", "10:00–12:00", "12:00–14:00", "14:00–16:00", "16:00–18:00", "18:00–20:00"];
  const DRAFT_KEY = "trubadelo.draft";
  const MY_KEY = "trubadelo.my"; // номера заявок, оформленных в этом браузере

  // Подсказки для описания: один клик дописывает фразу в поле.
  const CHIPS = {
    leak:    ["Капает под раковиной", "Течёт из-под смесителя", "Протекает труба", "Залили соседей"],
    clog:    ["Не уходит вода в раковине", "Засор в ванной", "Засорился унитаз", "Неприятный запах"],
    toilet:  ["Бачок не набирает воду", "Вода постоянно течёт в унитаз", "Сломалась кнопка слива"],
    mixer:   ["Нужно заменить смеситель", "Смеситель капает", "Новый смеситель уже куплен"],
    heater:  ["Бойлер не греет", "Течёт бойлер", "Нужно установить бойлер"],
    install: ["Подключить стиральную машину", "Подключить посудомойку", "Техника уже куплена"],
    pipes:   ["Заменить трубы в ванной", "Заменить стояк", "Старые металлические трубы"],
    other:   ["Нужна консультация мастера", "Несколько проблем сразу"],
  };
  // Что сделать до приезда мастера.
  const TIPS = {
    leak:   ["Перекройте воду: вентиль на стояке или краны под раковиной.", "Отключите электроприборы рядом с водой.", "Соберите воду, чтобы не протекло к соседям."],
    clog:   ["Не пользуйтесь раковиной или ванной, где засор.", "Не заливайте химию: она мешает мастеру и портит трубы."],
    toilet: ["Перекройте кран подачи воды к бачку.", "Не нажимайте слив повторно, если вода поднимается."],
    heater: ["Отключите бойлер от электросети.", "Перекройте кран холодной воды на входе в бойлер."],
    pipes:  ["Освободите доступ к трубам и стояку.", "Узнайте, где перекрывается вода в квартире или подъезде."],
  };
  const DEFAULT_TIPS = ["Освободите доступ к месту ремонта.", "Держите телефон рядом: диспетчер позвонит в течение 10 минут."];

  const state = { step: 1, problem: null, date: null, time: null };

  // ---------- Шаг 1: плитки проблем ----------
  const problemsEl = $("#problems");
  Object.entries(S.PROBLEMS).forEach(([key, p]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "problem";
    b.dataset.key = key;
    b.innerHTML = `<span class="ico" aria-hidden="true">${p.ico}</span><b>${p.title}</b><small>${p.note}</small><span class="from">от ${money(p.price)}</span>`;
    b.addEventListener("click", () => { pickProblem(key); go(2); });
    problemsEl.appendChild(b);
  });

  function pickProblem(key) {
    state.problem = key;
    problemsEl.querySelectorAll(".problem").forEach(x => {
      const on = x.dataset.key === key;
      x.classList.toggle("selected", on);
      x.setAttribute("aria-pressed", on);
    });
    const chips = $("#desc-chips");
    chips.innerHTML = "";
    (CHIPS[key] || []).forEach(t => {
      const c = document.createElement("button");
      c.type = "button";
      c.className = "chip";
      c.textContent = t;
      c.addEventListener("click", () => {
        const f = $("#description");
        const cur = f.value.trim();
        f.value = cur ? cur.replace(/[.\s]*$/, "") + ". " + t : t;
        f.focus();
        $("#f-description").classList.remove("error");
        saveDraft();
      });
      chips.appendChild(c);
    });
    updatePrice();
  }

  // ---------- Шаг 3: дни и интервалы ----------
  const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const todayStr = local(new Date());
  const datesEl = $("#dates");
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const iso = local(d);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "date-btn";
    b.dataset.date = iso;
    const top = i === 0 ? "Сегодня" : i === 1 ? "Завтра" : d.toLocaleDateString("ru-RU", { weekday: "short" });
    b.innerHTML = `<small>${top}</small><b>${d.getDate()}</b> <small>${d.toLocaleDateString("ru-RU", { month: "short" })}</small>`;
    b.addEventListener("click", () => pickDate(iso));
    datesEl.appendChild(b);
  }

  const slotsEl = $("#slots");
  SLOTS.forEach(t => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "slot";
    b.textContent = t;
    b.addEventListener("click", () => pickTime(t));
    slotsEl.appendChild(b);
  });

  // Интервал недоступен, если до его начала меньше часа.
  function slotPast(date, t) {
    if (date !== todayStr) return false;
    const h = Number(t.slice(0, 2));
    const now = new Date();
    return h * 60 < now.getHours() * 60 + now.getMinutes() + 60;
  }

  function pickDate(iso) {
    state.date = iso;
    $("#date").value = iso;
    datesEl.querySelectorAll(".date-btn").forEach(x => {
      const on = x.dataset.date === iso;
      x.classList.toggle("selected", on);
      x.setAttribute("aria-pressed", on);
    });
    slotsEl.querySelectorAll(".slot").forEach(x => { x.disabled = slotPast(iso, x.textContent); });
    if (state.time && slotPast(iso, state.time)) pickTime(null);
    $("#f-date").classList.remove("error");
  }

  function pickTime(t) {
    state.time = t;
    slotsEl.querySelectorAll(".slot").forEach(x => {
      const on = x.textContent === t;
      x.classList.toggle("selected", on);
      x.setAttribute("aria-pressed", on);
    });
    if (t) $("#f-time").classList.remove("error");
  }

  // если сегодня все интервалы прошли — по умолчанию завтра
  const allPast = SLOTS.every(t => slotPast(todayStr, t));
  pickDate(allPast ? datesEl.children[1].dataset.date : todayStr);

  $("#urgent-fee").textContent = money(S.URGENT_FEE);
  $("#urgent-fee-2").textContent = money(S.URGENT_FEE);
  $("#urgent").addEventListener("change", (e) => {
    $("#when-block").style.display = e.target.checked ? "none" : "";
    updatePrice();
  });

  // ---------- Телефон: маска +7 ___ ___ __ __ ----------
  const phone = $("#phone");
  function formatPhone(v) {
    let d = v.replace(/\D/g, "");
    if (!d) return v.trim().startsWith("+") ? "+" : "";
    if (!v.trim().startsWith("+")) {
      // 8 701… → +7 701…; 701… → +7 701…; 7701… (11 цифр) оставляем
      if (d.startsWith("8")) d = "7" + d.slice(1);
      else if (!(d.length === 11 && d.startsWith("7"))) d = "7" + d;
    }
    d = d.slice(0, 11);
    const p = [d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)].filter(Boolean);
    return d ? "+7" + (p.length ? " " + p.join(" ") : "") : "";
  }
  phone.addEventListener("input", () => { phone.value = formatPhone(phone.value); });

  // ---------- Цена в шапке карточки ----------
  const priceEl = $("#live-price");
  function updatePrice() {
    if (!state.problem) { priceEl.hidden = true; return; }
    const text = money(S.estimate(state.problem, $("#urgent").checked));
    if (priceEl.textContent !== text) {
      priceEl.textContent = text;
      priceEl.classList.add("bump");
      setTimeout(() => priceEl.classList.remove("bump"), 200);
    }
    priceEl.hidden = false;
  }

  // ---------- Черновик: не теряем введённое при перезагрузке ----------
  const DRAFT_FIELDS = ["description", "address", "name", "phone"];
  function saveDraft() {
    const d = { problem: state.problem };
    DRAFT_FIELDS.forEach(f => { d[f] = $("#" + f).value; });
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (e) {}
  }
  function loadDraft() {
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
      if (!d) return;
      DRAFT_FIELDS.forEach(f => { if (d[f]) $("#" + f).value = d[f]; });
      if (d.problem && S.PROBLEMS[d.problem]) pickProblem(d.problem);
    } catch (e) {}
  }
  DRAFT_FIELDS.forEach(f => $("#" + f).addEventListener("input", () => { $("#f-" + f).classList.remove("error"); saveDraft(); }));
  $("#agree").addEventListener("change", () => $("#f-agree").classList.remove("error"));

  // ---------- Валидация ----------
  function setErr(id, bad) { $(id).classList.toggle("error", bad); return !bad; }
  function validate(step) {
    if (step === 1) return !!state.problem;
    if (step === 2) {
      const a = setErr("#f-description", $("#description").value.trim().length < 10);
      const b = setErr("#f-address", $("#address").value.trim().length < 3);
      return a && b;
    }
    if (step === 3) {
      if ($("#urgent").checked) return true;
      const a = setErr("#f-date", !state.date || state.date < todayStr);
      const b = setErr("#f-time", !state.time || slotPast(state.date, state.time));
      return a && b;
    }
    if (step === 4) {
      const a = setErr("#f-name", $("#name").value.trim().length < 2);
      const b = setErr("#f-phone", phone.value.replace(/\D/g, "").length < 11);
      const c = setErr("#f-agree", !$("#agree").checked);
      return a && b && c;
    }
    return true;
  }
  function focusError() {
    const bad = document.querySelector(".step.active .field.error input, .step.active .field.error textarea, .step.active .field.error button");
    if (bad) bad.focus();
  }

  function collect() {
    const urgent = $("#urgent").checked;
    return {
      problem: state.problem,
      description: $("#description").value.trim(),
      address: $("#address").value.trim(),
      urgent,
      date: urgent ? todayStr : state.date,
      time: urgent ? "Как можно скорее" : state.time,
      name: $("#name").value.trim(),
      phone: phone.value.trim(),
      price: S.estimate(state.problem, urgent),
    };
  }

  function renderSummary() {
    const d = collect();
    const p = S.PROBLEMS[d.problem];
    const when = d.urgent ? "Срочно, в течение часа" : new Date(d.date + "T12:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" }) + ", " + d.time;
    $("#summary").innerHTML = `
      <dl>
        <dt>Проблема</dt><dd>${p.ico} ${p.title}</dd>
        <dt>Адрес</dt><dd>${esc(d.address)}</dd>
        <dt>Когда</dt><dd>${when}</dd>
        <dt>Вызов</dt><dd class="price">${money(d.price)}</dd>
      </dl>`;
  }

  // ---------- Навигация ----------
  const progress = document.querySelectorAll("#progress li");
  function go(step, scroll = true) {
    state.step = step;
    document.querySelectorAll(".step").forEach(el => el.classList.toggle("active", Number(el.dataset.step) === step));
    progress.forEach((el, i) => {
      el.classList.toggle("active", i === step - 1);
      el.classList.toggle("passed", i < step - 1);
    });
    $("#progress").style.display = step === 5 ? "none" : "";
    $("#actions").style.display = step === 5 ? "none" : "";
    $("#back").style.visibility = step === 1 ? "hidden" : "visible";
    $("#next").style.display = step === 1 ? "none" : "";
    $("#next").textContent = step === 4 ? "Отправить заявку" : "Далее";
    $("#next").className = step === 4 ? "btn btn-accent" : "btn btn-primary";
    if (step === 4) renderSummary();
    if (scroll) {
      const card = document.getElementById("order");
      if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  $("#back").addEventListener("click", () => go(Math.max(1, state.step - 1)));
  let sending = false;
  $("#next").addEventListener("click", async () => {
    if (!validate(state.step)) { focusError(); return; }
    if (state.step === 4) {
      if (sending) return;
      sending = true;
      $("#next").disabled = true;
      $("#next").textContent = "Отправляем…";
      try {
        const data = collect();
        const req = await (S.submit ? S.submit(data) : S.create(data));
        showDone(req);
      } finally {
        sending = false;
        $("#next").disabled = false;
      }
      return;
    }
    go(state.step + 1);
  });

  function showDone(req) {
    $("#ticket").textContent = req.id;
    $("#track-link").href = "track.html?id=" + encodeURIComponent(req.id);
    const tips = TIPS[req.problem] || DEFAULT_TIPS;
    $("#tips").innerHTML = `<h3>Пока ждёте мастера</h3><ol>${tips.map(t => `<li>${t}</li>`).join("")}</ol>`;
    try {
      const my = JSON.parse(localStorage.getItem(MY_KEY) || "[]").filter(x => x !== req.id);
      my.unshift(req.id);
      localStorage.setItem(MY_KEY, JSON.stringify(my.slice(0, 10)));
      sessionStorage.removeItem(DRAFT_KEY);
    } catch (e) {}
    go(5);
  }

  $("#copy").addEventListener("click", async () => {
    const id = $("#ticket").textContent;
    try { await navigator.clipboard.writeText(id); $("#copy").textContent = "Скопировано"; }
    catch (e) { $("#copy").textContent = "Не удалось"; }
    setTimeout(() => { $("#copy").textContent = "Скопировать"; }, 1600);
  });
  $("#again").addEventListener("click", () => location.reload());

  // ---------- Прайс: строка выбирает проблему в форме ----------
  const priceList = $("#price-list");
  Object.entries(S.PROBLEMS).forEach(([key, p]) => {
    const row = document.createElement("div");
    row.className = "price-row";
    row.innerHTML = `<span class="ico" aria-hidden="true">${p.ico}</span><button type="button"><b>${p.title}</b><small>${p.note}</small></button><span class="sum">${money(p.price)}</span>`;
    row.querySelector("button").addEventListener("click", () => {
      if (state.step === 5) return;
      pickProblem(key);
      go(2, false);
      document.getElementById("order").scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => $("#description").focus({ preventScroll: true }), 400);
    });
    priceList.appendChild(row);
  });

  // ---------- Мобильная кнопка: прячем, когда форма на экране ----------
  const cta = $("#mobile-cta");
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => cta.classList.toggle("hidden", e.isIntersecting), { threshold: 0.15 })
      .observe(document.getElementById("order"));
  }

  loadDraft();
  go(1, false);
})();
