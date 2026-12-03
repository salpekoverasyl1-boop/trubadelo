// Хранилище заявок. В MVP данные лежат в localStorage браузера,
// поэтому приложение работает без сервера. Для продакшена этот модуль
// заменяется на запросы к API (см. README → «Дальнейшее развитие»).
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

  window.TDStore = { load, save, create, update, remove, reset, estimate, PROBLEMS, STATUSES, MASTERS, URGENT_FEE };
})();
