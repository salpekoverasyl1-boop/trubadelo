(function () {
  const S = window.TDStore;
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (n) => (n || 0).toLocaleString("ru-RU") + " ₸";
  const FLOW = ["new", "assigned", "in_progress", "done"];
  const HINT = {
    new: "Диспетчер получил заявку и скоро позвонит, чтобы подтвердить время.",
    assigned: "Мастер назначен и приедет в выбранное время.",
    in_progress: "Мастер на месте и работает.",
    done: "Работа выполнена. Гарантия 6 месяцев.",
    cancelled: "Заявка отменена. Если это ошибка, оформите новую заявку.",
  };
  const norm = (v) => { const n = String(v || "").replace(/\D/g, ""); return n ? "TD-" + n : ""; };
  let current = null;
  let timer = null;

  // Последние заявки из этого браузера — подсказки под полем.
  try {
    const mine = JSON.parse(localStorage.getItem("trubadelo.my") || "[]");
    $("#mine").innerHTML = mine.slice(0, 5).map(id => `<button type="button" class="chip" data-id="${esc(id)}">${esc(id)}</button>`).join("");
    $("#mine").addEventListener("click", (e) => { const id = e.target.dataset.id; if (id) { $("#id").value = id; find(id); } });
  } catch (e) {}

  async function lookup(id) {
    if (S.getStatus) return S.getStatus(id);
    const r = S.load().find(x => x.id === id);
    return r || null;
  }

  async function find(raw, quiet) {
    const id = norm(raw);
    if (!id) return;
    if (!quiet) $("#result").innerHTML = `<p class="note" style="margin-top:18px">Ищем заявку ${esc(id)}…</p>`;
    const r = await lookup(id);
    history.replaceState(null, "", "?id=" + encodeURIComponent(id));
    current = r;
    clearInterval(timer);
    if (!r) {
      $("#result").innerHTML = `<p style="margin-top:18px">Заявка <b>${esc(id)}</b> не найдена. Проверьте номер: он есть на экране после отправки заявки.</p>`;
      return;
    }
    render(r);
    // пока заявка не закрыта, обновляем статус раз в 20 секунд
    if (r.status !== "done" && r.status !== "cancelled") timer = setInterval(() => !document.hidden && find(id, true), 20000);
  }

  function render(r) {
    const p = S.PROBLEMS[r.problem] || S.PROBLEMS.other;
    const idx = FLOW.indexOf(r.status);
    const steps = FLOW.map((s, i) => {
      const cls = r.status === "cancelled" ? "" : i < idx ? "passed" : i === idx ? "current passed" : "";
      return `<li class="${cls}">${S.STATUSES[s]}</li>`;
    }).join("") + (r.status === "cancelled" ? `<li class="cancel">${S.STATUSES.cancelled}</li>` : "");
    const when = r.urgent ? "Срочно, в течение часа" : r.date ? `${new Date(r.date + "T12:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}, ${esc(r.time)}` : "";
    const master = r.master && r.master !== "—" ? esc(r.master) : "назначается";
    $("#result").innerHTML = `
      <div class="summary" style="margin-top:20px">
        <dl>
          <dt>Заявка</dt><dd><b>${esc(r.id)}</b></dd>
          <dt>Проблема</dt><dd>${p.ico} ${p.title}</dd>
          ${when ? `<dt>Когда</dt><dd>${when}</dd>` : ""}
          <dt>Мастер</dt><dd>${master}</dd>
          <dt>Вызов</dt><dd class="price">${money(S.estimate(r.problem, r.urgent))}</dd>
        </dl>
      </div>
      <ol class="timeline">${steps}</ol>
      <p>${HINT[r.status] || ""}</p>
      ${r.status === "done" ? rateBlock(r) : ""}`;
    if (r.status === "done") bindRate(r);
  }

  function rateBlock(r) {
    return `<form id="rate" style="margin-top:18px">
      <h2 class="step-title" style="font-size:18px">${r.rating ? "Ваша оценка" : "Оцените работу мастера"}</h2>
      <div class="stars" role="radiogroup" aria-label="Оценка от 1 до 5">
        ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star ${n <= (r.rating || 0) ? "on" : ""}" data-n="${n}" role="radio" aria-checked="${n === r.rating}" aria-label="${n} из 5">★</button>`).join("")}
      </div>
      <div class="field" style="margin-top:10px">
        <label for="comment">Комментарий, если хотите</label>
        <textarea id="comment" maxlength="500" rows="3" placeholder="Что понравилось или что улучшить">${esc(r.comment || "")}</textarea>
      </div>
      <button class="btn btn-primary" type="submit">${r.rating ? "Обновить оценку" : "Отправить оценку"}</button>
      <span class="note" id="rate-msg" style="margin-left:10px"></span>
    </form>`;
  }

  function bindRate(r) {
    let rating = r.rating || 0;
    const stars = document.querySelectorAll(".star");
    const paint = () => stars.forEach(s => { const on = Number(s.dataset.n) <= rating; s.classList.toggle("on", on); s.setAttribute("aria-checked", Number(s.dataset.n) === rating); });
    stars.forEach(s => s.addEventListener("click", () => { rating = Number(s.dataset.n); paint(); }));
    $("#rate").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = $("#rate-msg");
      if (!rating) { msg.textContent = "Выберите от 1 до 5 звёзд."; return; }
      const comment = $("#comment").value.trim();
      let ok;
      if (S.rate) ok = await S.rate(r.id, rating, comment);
      else ok = Boolean(S.update(r.id, { rating, comment }));
      msg.textContent = ok ? "Спасибо, оценка сохранена." : "Не удалось сохранить оценку. Попробуйте ещё раз.";
    });
  }

  $("#find").addEventListener("submit", (e) => { e.preventDefault(); find($("#id").value); });

  const q = new URLSearchParams(location.search).get("id");
  if (q) { $("#id").value = norm(q); find(q); }
})();
