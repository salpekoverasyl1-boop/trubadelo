(function () {
  const S = window.TDStore;
  const $ = (sel) => document.querySelector(sel);
  const money = (n) => n.toLocaleString("ru-RU") + " ₸";
  const SLOTS = ["08:00–10:00", "10:00–12:00", "12:00–14:00", "14:00–16:00", "16:00–18:00", "18:00–20:00"];

  const state = { step: 1, problem: null, time: null };

  // --- Шаг 1: проблемы
  const problemsEl = $("#problems");
  Object.entries(S.PROBLEMS).forEach(([key, p]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "problem";
    b.dataset.key = key;
    b.innerHTML = `<span class="ico">${p.ico}</span><b>${p.title}</b><small>${p.note}</small><br><small>от ${money(p.price)}</small>`;
    b.addEventListener("click", () => {
      state.problem = key;
      problemsEl.querySelectorAll(".problem").forEach(x => x.classList.toggle("selected", x === b));
      go(2);
    });
    problemsEl.appendChild(b);
  });

  // --- Шаг 3: дата и слоты
  const today = new Date();
  const todayStr = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $("#date").min = todayStr;
  $("#date").value = todayStr;
  $("#urgent-fee").textContent = money(S.URGENT_FEE);

  const slotsEl = $("#slots");
  SLOTS.forEach(t => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "slot";
    b.textContent = t;
    b.addEventListener("click", () => {
      state.time = t;
      slotsEl.querySelectorAll(".slot").forEach(x => x.classList.toggle("selected", x === b));
      $("#f-time").classList.remove("error");
    });
    slotsEl.appendChild(b);
  });
  $("#urgent").addEventListener("change", (e) => {
    $("#when-block").style.display = e.target.checked ? "none" : "";
  });

  // --- Валидация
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
      const a = setErr("#f-date", !$("#date").value || $("#date").value < todayStr);
      const b = setErr("#f-time", !state.time);
      return a && b;
    }
    if (step === 4) {
      const a = setErr("#f-name", $("#name").value.trim().length < 2);
      const b = setErr("#f-phone", $("#phone").value.replace(/\D/g, "").length < 10);
      const c = setErr("#f-agree", !$("#agree").checked);
      return a && b && c;
    }
    return true;
  }

  function collect() {
    const urgent = $("#urgent").checked;
    return {
      problem: state.problem,
      description: $("#description").value.trim(),
      address: $("#address").value.trim(),
      urgent,
      date: urgent ? todayStr : $("#date").value,
      time: urgent ? "Как можно скорее" : state.time,
      name: $("#name").value.trim(),
      phone: $("#phone").value.trim(),
      price: S.estimate(state.problem, urgent),
    };
  }

  function renderSummary() {
    const d = collect();
    const p = S.PROBLEMS[d.problem];
    const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    $("#summary").innerHTML = `
      <dl>
        <dt>Проблема</dt><dd>${p.ico} ${p.title}</dd>
        <dt>Адрес</dt><dd>${esc(d.address)}</dd>
        <dt>Когда</dt><dd>${d.urgent ? "🚨 Срочно, в течение часа" : new Date(d.date).toLocaleDateString("ru-RU") + ", " + d.time}</dd>
        <dt>Стоимость вызова</dt><dd class="price">${money(d.price)}</dd>
      </dl>
      <p class="note">Цена включает выезд и диагностику. Запчасти оплачиваются отдельно по согласованию.</p>`;
  }

  // --- Навигация
  function go(step) {
    state.step = step;
    document.querySelectorAll(".step").forEach(el => el.classList.toggle("active", Number(el.dataset.step) === step));
    document.querySelectorAll(".step-dot").forEach((el, i) => el.classList.toggle("active", i < Math.min(step, 4)));
    $("#actions").style.display = step === 5 ? "none" : "";
    $("#back").style.visibility = step === 1 ? "hidden" : "visible";
    $("#next").style.display = step === 1 ? "none" : "";
    $("#next").textContent = step === 4 ? "Отправить заявку" : "Далее →";
    $("#next").className = step === 4 ? "btn btn-accent" : "btn btn-primary";
    if (step === 4) renderSummary();
    document.getElementById("order").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("#back").addEventListener("click", () => go(Math.max(1, state.step - 1)));
  let sending = false;
  $("#next").addEventListener("click", async () => {
    if (!validate(state.step)) return;
    if (state.step === 4) {
      if (sending) return;
      sending = true;
      $("#next").disabled = true;
      $("#next").textContent = "Отправляем…";
      try {
        const req = await S.submit(collect());
        $("#ticket").textContent = req.id;
        go(5);
      } finally {
        sending = false;
        $("#next").disabled = false;
      }
      return;
    }
    go(state.step + 1);
  });
  $("#again").addEventListener("click", () => location.reload());

  go(1);
  window.scrollTo(0, 0);
})();
