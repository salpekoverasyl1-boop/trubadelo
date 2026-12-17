(function () {
  const S = window.TDStore;
  const $ = (sel) => document.querySelector(sel);
  const PIN = "1234"; // демо-PIN для работы без сервера; с базой PIN проверяет сервер (ADMIN_PIN)
  const AUTH_KEY = "trubadelo.admin";
  let timer = null;
  let known = null; // номера заявок, уже показанных диспетчеру
  const fresh = new Set();
  const money = (n) => (n || 0).toLocaleString("ru-RU") + " ₸";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const isToday = (iso) => iso && new Date(iso).toDateString() === new Date().toDateString();

  function getPin() { try { const v = sessionStorage.getItem(AUTH_KEY); return v === "1" ? PIN : v; } catch (e) { return null; } }
  function isAuthed() { return Boolean(getPin()); }

  function toast(text) {
    const t = $("#toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toast.h);
    toast.h = setTimeout(() => t.classList.remove("show"), 3500);
  }

  // Подсвечиваем заявки, которых не было при прошлой загрузке.
  function detectNew() {
    const ids = S.load().map(r => r.id);
    if (known) {
      const added = ids.filter(id => !known.has(id));
      added.forEach(id => fresh.add(id));
      if (added.length) {
        toast(added.length === 1 ? `Новая заявка ${added[0]}` : `Новых заявок: ${added.length}`);
        document.title = `(${added.length}) ТрубаДело — панель диспетчера`;
      }
    }
    known = new Set(ids);
  }

  async function refresh() {
    const res = await S.sync(getPin());
    if (res === "forbidden") { try { sessionStorage.removeItem(AUTH_KEY); } catch (e) {} location.reload(); return; }
    detectNew();
    renderSource();
    render();
  }

  function renderSource() {
    const api = S.mode === "api";
    $("#live").hidden = !api;
    $("#source").textContent = api
      ? "Заявки хранятся в общей базе (Neon) и видны диспетчеру с любого устройства. Список обновляется каждые 15 секунд."
      : "База сейчас недоступна, поэтому заявки хранятся в этом браузере (localStorage). Здесь видны заявки, оформленные в этом же браузере.";
    $("#reset").textContent = api ? "Обновить" : "Демо-данные";
  }

  function showPanel() {
    $("#login").style.display = "none";
    $("#panel").style.display = "";
    $("#logout").style.display = "";
    renderSource();
    render();
    refresh();
    clearInterval(timer);
    timer = setInterval(() => { if (S.mode === "api" && !document.hidden) refresh(); }, 15000);
  }

  $("#enter").addEventListener("click", login);
  $("#pin").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
  $("#pin").addEventListener("input", () => $("#f-pin").classList.remove("error"));
  async function login() {
    const pin = $("#pin").value;
    $("#enter").disabled = true;
    $("#enter").textContent = "Проверяем…";
    const res = await S.sync(pin);
    $("#enter").disabled = false;
    $("#enter").textContent = "Войти";
    // с базой PIN проверяет сервер, без неё — демо-PIN в браузере
    if (res === "api" || (res === "local" && pin === PIN)) {
      try { sessionStorage.setItem(AUTH_KEY, pin); } catch (e) {}
      showPanel();
    } else {
      $("#f-pin").classList.add("error");
    }
  }
  $("#logout").addEventListener("click", (e) => {
    e.preventDefault();
    try { sessionStorage.removeItem(AUTH_KEY); } catch (err) {}
    location.reload();
  });

  // фильтры
  Object.entries(S.STATUSES).forEach(([k, v]) => $("#filter-status").insertAdjacentHTML("beforeend", `<option value="${k}">${v}</option>`));
  $("#filter-status").insertAdjacentHTML("beforeend", `<option value="active">Новые и в работе</option>`);
  Object.entries(S.PROBLEMS).forEach(([k, p]) => $("#filter-problem").insertAdjacentHTML("beforeend", `<option value="${k}">${p.title}</option>`));
  ["#search", "#filter-status", "#filter-problem"].forEach(id => $(id).addEventListener("input", render));

  const ACTIVE = ["new", "assigned", "in_progress"];
  function filtered() {
    const q = $("#search").value.trim().toLowerCase();
    const st = $("#filter-status").value;
    const pr = $("#filter-problem").value;
    const qd = q.replace(/\D/g, "");
    return S.load().filter(r =>
      (!st || (st === "active" ? ACTIVE.includes(r.status) : r.status === st)) &&
      (!pr || r.problem === pr) &&
      (!q || [r.id, r.name, r.phone, r.address, r.description].join(" ").toLowerCase().includes(q) ||
        (qd.length >= 4 && String(r.phone || "").replace(/\D/g, "").includes(qd)))
    ).sort((a, b) =>
      // сначала срочные новые, потом остальные по времени создания
      (Number(b.urgent && b.status === "new") - Number(a.urgent && a.status === "new")) ||
      String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  // карточки статистики работают как быстрые фильтры
  function renderStats(all) {
    const count = (s) => all.filter(r => r.status === s).length;
    const revenue = all.filter(r => r.status === "done").reduce((s, r) => s + (r.price || 0), 0);
    const rated = all.filter(r => r.rating);
    const avg = rated.length ? (rated.reduce((s, r) => s + Number(r.rating), 0) / rated.length).toFixed(1) : null;
    const cur = $("#filter-status").value;
    const card = (val, num, label, color) =>
      `<button type="button" class="stat ${cur === val ? "active" : ""}" data-filter="${val}"><b${color ? ` style="color:${color}"` : ""}>${num}</b><span>${label}</span></button>`;
    $("#stats").innerHTML =
      card("", all.length, `Всего, сегодня ${all.filter(r => isToday(r.createdAt)).length}`) +
      card("new", count("new"), "Новые", "var(--cold)") +
      card("active", count("assigned") + count("in_progress"), "Мастер назначен или в работе", "#9a5a00") +
      card("done", count("done"), "Выполнено", "var(--ok)") +
      `<div class="stat static"><b>${money(revenue)}</b><span>Выручка${avg ? `, оценка ${avg} ★` : ""}</span></div>`;
  }
  $("#stats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    const v = b.dataset.filter === "active" ? "active" : b.dataset.filter;
    $("#filter-status").value = $("#filter-status").value === v ? "" : v;
    render();
  });

  function render() {
    renderStats(S.load());
    const list = filtered();
    $("#empty").style.display = list.length ? "none" : "";
    $("#rows").innerHTML = list.map(r => {
      const p = S.PROBLEMS[r.problem] || S.PROBLEMS.other;
      const when = r.urgent ? "Срочно, в течение часа" : `${new Date(r.date + "T12:00").toLocaleDateString("ru-RU")}, ${esc(r.time)}`;
      const statusOpts = Object.entries(S.STATUSES).map(([k, v]) => `<option value="${k}" ${k === r.status ? "selected" : ""}>${v}</option>`).join("");
      const masterOpts = S.MASTERS.map(m => `<option ${m === r.master ? "selected" : ""}>${esc(m)}</option>`).join("");
      const rating = r.rating ? `<br><span class="rating" title="${esc(r.comment || "")}">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</span>` : "";
      const cls = [r.status === "new" ? "is-new" : "", fresh.has(r.id) ? "fresh" : ""].join(" ");
      return `<tr class="${cls}">
        <td><b>${esc(r.id)}</b><br><small class="note">${new Date(r.createdAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</small></td>
        <td>${p.ico} ${p.title}${r.urgent ? '<span class="pill urgent">срочно</span>' : ""}<br><small class="note">${esc(r.description)}</small></td>
        <td>${esc(r.name)}<br><a href="tel:${esc(r.phone).replace(/\s/g, "")}">${esc(r.phone)}</a></td>
        <td>${esc(r.address)}<br><small class="note">${when}</small></td>
        <td class="nowrap">${money(r.price)}</td>
        <td><select data-id="${esc(r.id)}" data-field="master" aria-label="Мастер для ${esc(r.id)}">${masterOpts}</select>${rating}</td>
        <td><span class="pill ${esc(r.status)}">${S.STATUSES[r.status] || esc(r.status)}</span><br><select data-id="${esc(r.id)}" data-field="status" style="margin-top:6px" aria-label="Статус ${esc(r.id)}">${statusOpts}</select></td>
      </tr>`;
    }).join("");
    fresh.clear();
  }

  $("#rows").addEventListener("change", async (e) => {
    const el = e.target;
    if (!el.dataset.id) return;
    const patch = { [el.dataset.field]: el.value };
    // назначили мастера на новую заявку — статус меняется автоматически
    if (el.dataset.field === "master" && el.value !== "—") {
      const cur = S.load().find(r => r.id === el.dataset.id);
      if (cur && cur.status === "new") patch.status = "assigned";
    }
    const ok = await S.change(el.dataset.id, patch, getPin());
    toast(ok === false ? `Не удалось сохранить ${el.dataset.id} в базе, изменение осталось в этом браузере` : `Заявка ${el.dataset.id} сохранена`);
    render();
  });

  $("#reset").addEventListener("click", () => {
    if (S.mode === "api") { refresh(); return; }
    S.reset();
    known = null;
    render();
  });

  $("#export").addEventListener("click", () => {
    const head = ["id", "status", "problem", "description", "address", "date", "time", "urgent", "name", "phone", "price", "master", "rating", "comment", "createdAt"];
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [head.join(";")].concat(filtered().map(r => head.map(h => q(h === "status" ? S.STATUSES[r.status] : h === "problem" ? (S.PROBLEMS[r.problem] || {}).title : r[h])).join(";"))).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "trubadelo-zayavki.csv";
    a.click();
  });

  document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = "ТрубаДело — панель диспетчера"; });

  // обновление, если заявка пришла из другой вкладки
  window.addEventListener("storage", () => { if (isAuthed()) { detectNew(); render(); } });

  if (isAuthed()) showPanel();
})();
