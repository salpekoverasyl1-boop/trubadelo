// Хранилище заявок.
// Основное место хранения — база Neon через API /api/requests (Vercel Functions),
// поэтому диспетчер видит заявки с любого устройства.
// Если API недоступен (нет DATABASE_URL, сайт открыт с GitHub Pages, нет сети),
// всё работает как раньше: заявки сохраняются в localStorage браузера.
(function () {
  const KEY = "trubadelo.requests.v1";

  const PROBLEMS = {
    leak:    { title: "Протечка",            ico: "💧", price: 6000, note: "кран, труба, сифон" },
    clog:    { title: "Засор",               ico: "🚿", price: 5000, note: "раковина, ванна, унитаз" },
    toilet:  { title: "Унитаз / бачок",      ico: "🚽", price: 6000, note: "не держит воду, течёт" },
    mixer:   { title: "Смеситель",           ico: "🚰", price: 4000, note: "замена или ремонт" },
    heater:  { title: "Водонагреватель",     ico: "🔥", price: 9000, note: "бойлер, колонка" },
    install: { title: "Установка техники",   ico: "🧺", price: 8000, note: "стиральная, посудомойка" },
    pipes:   { title: "Замена труб",         ico: "🔧", price: 15000, note: "разводка, стояк" },
    other:   { title: "Другое",              ico: "❓", price: 5000, note: "опишите проблему" },
  };

  const STATUSES = {
    new:         "Новая",
    assigned:    "Мастер назначен",
    in_progress: "В работе",
    done:        "Выполнена",
    cancelled:   "Отменена",
  };

  const MASTERS = ["—", "Алексей К.", "Нурлан С.", "Игорь П.", "Дмитрий В."];

  const URGENT_FEE = 3000;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* приватный режим и т.п. */ }
    const seed = demoData();
    save(seed);
    return seed;
  }

  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
  }

  function nextId(list) {
    const max = list.reduce((m, r) => Math.max(m, Number(String(r.id).replace(/\D/g, "")) || 0), 1000);
    return "TD-" + (max + 1);
  }

  function create(data) {
    const list = load();
    const req = Object.assign({
      id: nextId(list),
      status: "new",
      master: "—",
      createdAt: new Date().toISOString(),
      offline: true,
    }, data);
    list.unshift(req);
    save(list);
    return req;
  }

  function update(id, patch) {
    const list = load();
    const i = list.findIndex(r => r.id === id);
    if (i === -1) return null;
    list[i] = Object.assign({}, list[i], patch, { updatedAt: new Date().toISOString() });
    save(list);
    return list[i];
  }

  function remove(id) {
    save(load().filter(r => r.id !== id));
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    return load();
  }

  function estimate(problem, urgent) {
    const p = PROBLEMS[problem];
    return (p ? p.price : 5000) + (urgent ? URGENT_FEE : 0);
  }

  function demoData() {
    const d = (days, h) => {
      const t = new Date();
      t.setDate(t.getDate() + days);
      t.setHours(h, 0, 0, 0);
      return t;
    };
    const iso = (dt) => dt.toISOString().slice(0, 10);
    return [
      { id: "TD-1004", problem: "clog", description: "Засор в ванной, вода уходит очень медленно.", address: "ул. Абая, 15, кв. 42", date: iso(d(1, 10)), time: "10:00–12:00", urgent: false, name: "Айгерим", phone: "+7 701 555 12 34", status: "new", master: "—", createdAt: d(0, 9).toISOString(), price: 5000 },
      { id: "TD-1003", problem: "leak", description: "Течёт под раковиной на кухне, подставил тазик.", address: "пр. Мира, 7, кв. 3", date: iso(d(0, 14)), time: "Как можно скорее", urgent: true, name: "Сергей", phone: "+7 705 111 22 33", status: "assigned", master: "Нурлан С.", createdAt: d(0, 8).toISOString(), price: 9000 },
      { id: "TD-1002", problem: "mixer", description: "Нужно заменить смеситель в ванной, новый уже купил.", address: "ул. Сатпаева, 30, кв. 18", date: iso(d(-1, 16)), time: "16:00–18:00", urgent: false, name: "Марина", phone: "+7 777 444 55 66", status: "done", master: "Алексей К.", createdAt: d(-2, 12).toISOString(), price: 4000 },
      { id: "TD-1001", problem: "heater", description: "Бойлер не греет воду, индикатор горит.", address: "мкр. Самал-2, 58", date: iso(d(-2, 12)), time: "12:00–14:00", urgent: false, name: "Ерлан", phone: "+7 702 999 88 77", status: "in_progress", master: "Игорь П.", createdAt: d(-3, 18).toISOString(), price: 9000 },
    ];
  }

  // ---------- Работа с API (база Neon) ----------
  const API = "api/requests";
  let mode = "local"; // "api" — данные из общей базы, "local" — только этот браузер

  async function call(method, url, body, pin) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const headers = { "Content-Type": "application/json" };
      if (pin) headers["x-admin-pin"] = pin;
      const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal, cache: "no-store" });
      const type = res.headers.get("content-type") || "";
      const data = type.includes("application/json") ? await res.json() : null;
      return { ok: res.ok && data !== null, status: res.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: null };
    } finally {
      clearTimeout(timer);
    }
  }

  // Клиент оформляет заявку: сначала в базу, при ошибке — в localStorage.
  async function submit(data) {
    const r = await call("POST", API, data);
    if (r.ok && r.data && r.data.id) {
      const list = load().filter(x => x.id !== r.data.id);
      list.unshift(r.data);
      save(list);
      return r.data;
    }
    return create(data);
  }

  // Диспетчер: загрузить заявки из базы. Возвращает "api", "forbidden" или "local".
  async function sync(pin) {
    const r = await call("GET", API, null, pin);
    if (r.status === 403) return "forbidden";
    if (r.ok && Array.isArray(r.data)) {
      mode = "api";
      // заявки, которые этот браузер сохранил локально, пока база была недоступна
      // (номер может совпасть с номером в базе — тогда помечаем его буквой L)
      const offline = load().filter(x => x.offline).map(x =>
        r.data.some(s => s.id === x.id) ? Object.assign({}, x, { id: x.id.replace(/-L$/, "") + "-L" }) : x);
      save(offline.concat(r.data));
      return "api";
    }
    mode = "local";
    return "local";
  }

  // Диспетчер меняет статус или мастера.
  async function change(id, patch, pin) {
    update(id, patch);
    if (mode !== "api") return true;
    const cur = load().find(x => x.id === id);
    if (cur && cur.offline) return true;
    const r = await call("PATCH", API + "?id=" + encodeURIComponent(id), patch, pin);
    if (r.ok && r.data) update(id, r.data);
    return r.ok;
  }

  // Клиент проверяет статус по номеру. Без имени, телефона, адреса и описания.
  const PUBLIC_FIELDS = ["id", "status", "master", "problem", "urgent", "date", "time", "createdAt", "updatedAt", "rating", "comment"];
  function pick(r) {
    const o = {};
    PUBLIC_FIELDS.forEach(k => { o[k] = r[k] === undefined ? null : r[k]; });
    return o;
  }
  function normId(id) { return String(id || "").trim().toUpperCase().replace(/^(TD)?[-\s]*/, "TD-"); }

  async function getStatus(id) {
    id = normId(id);
    const r = await call("GET", API + "?id=" + encodeURIComponent(id));
    if (r.ok && r.data && r.data.id) {
      const list = load(), i = list.findIndex(x => x.id === r.data.id);
      if (i !== -1) { list[i] = Object.assign({}, list[i], r.data); save(list); }
      return pick(r.data);
    }
    if (r.status === 404 && r.data) return null; // база ответила: такой заявки нет
    const local = load().find(x => x.id === id);
    return local ? pick(local) : null;
  }

  // Клиент оценивает выполненную заявку: rating 1–5, comment до 500 символов.
  async function rate(id, rating, comment) {
    id = normId(id);
    rating = Number(rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return false;
    comment = comment == null ? null : String(comment).trim().slice(0, 500);
    const local = load().find(x => x.id === id);
    const r = await call("PATCH", API + "?id=" + encodeURIComponent(id), { rating, comment });
    if (r.ok) { if (local) update(id, { rating, comment }); return true; }
    if (r.data && (r.status === 409 || r.status === 404 || r.status === 400)) return false; // ответ базы
    // базы нет — сохраняем в браузере, только для выполненной заявки
    if (!local || local.status !== "done") return false;
    update(id, { rating, comment });
    return true;
  }

  window.TDStore = {
    load, save, create, update, remove, reset, estimate, submit, sync, change, getStatus, rate,
    get mode() { return mode; },
    PROBLEMS, STATUSES, MASTERS, URGENT_FEE,
  };
})();
