(function () {
  const S = window.TDStore;
  const $ = (sel) => document.querySelector(sel);
  const PIN = "1234"; // демо-доступ; в продакшене — авторизация на сервере
  const AUTH_KEY = "trubadelo.admin";
  const money = (n) => (n || 0).toLocaleString("ru-RU") + " ₸";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function isAuthed() { try { return sessionStorage.getItem(AUTH_KEY) === "1"; } catch (e) { return false; } }
  function showPanel() {
    $("#login").style.display = "none";
    $("#panel").style.display = "";
    $("#logout").style.display = "";
    render();
  }

  $("#enter").addEventListener("click", login);
  $("#pin").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
  function login() {
    if ($("#pin").value === PIN) {
      try { sessionStorage.setItem(AUTH_KEY, "1"); } catch (e) {}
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
  Object.entries(S.PROBLEMS).forEach(([k, p]) => $("#filter-problem").insertAdjacentHTML("beforeend", `<option value="${k}">${p.title}</option>`));
  ["#search", "#filter-status", "#filter-problem"].forEach(id => $(id).addEventListener("input", render));

  function filtered() {
    const q = $("#search").value.trim().toLowerCase();
    const st = $("#filter-status").value;
    const pr = $("#filter-problem").value;
    return S.load().filter(r =>
      (!st || r.status === st) &&
      (!pr || r.problem === pr) &&
      (!q || [r.id, r.name, r.phone, r.address, r.description].join(" ").toLowerCase().includes(q))
    );
  }

  function renderStats(all) {
    const count = (s) => all.filter(r => r.status === s).length;
    const revenue = all.filter(r => r.status === "done").reduce((s, r) => s + (r.price || 0), 0);
    $("#stats").innerHTML = `
      <div class="stat"><b>${all.length}</b><span>Всего заявок</span></div>
      <div class="stat"><b style="color:var(--brand)">${count("new")}</b><span>Новые</span></div>
      <div class="stat"><b style="color:var(--accent)">${count("assigned") + count("in_progress")}</b><span>В работе</span></div>
      <div class="stat"><b style="color:var(--ok)">${count("done")}</b><span>Выполнено</span></div>
      <div class="stat"><b>${money(revenue)}</b><span>Выручка (выполненные)</span></div>`;
  }

  function render() {
    renderStats(S.load());
    const list = filtered();
    $("#empty").style.display = list.length ? "none" : "";
    $("#rows").innerHTML = list.map(r => {
      const p = S.PROBLEMS[r.problem] || S.PROBLEMS.other;
      const when = r.urgent ? "🚨 Срочно" : `${new Date(r.date).toLocaleDateString("ru-RU")}, ${esc(r.time)}`;
      const statusOpts = Object.entries(S.STATUSES).map(([k, v]) => `<option value="${k}" ${k === r.status ? "selected" : ""}>${v}</option>`).join("");
      const masterOpts = S.MASTERS.map(m => `<option ${m === r.master ? "selected" : ""}>${m}</option>`).join("");
      return `<tr>
        <td><b>${esc(r.id)}</b><br><small class="note">${new Date(r.createdAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</small></td>
        <td>${p.ico} ${p.title}${r.urgent ? '<span class="pill urgent">срочно</span>' : ""}<br><small class="note">${esc(r.description)}</small></td>
        <td>${esc(r.name)}<br><a href="tel:${esc(r.phone).replace(/\s/g, "")}">${esc(r.phone)}</a></td>
        <td>${esc(r.address)}<br><small class="note">${when}</small></td>
        <td>${money(r.price)}</td>
        <td><select data-id="${esc(r.id)}" data-field="master">${masterOpts}</select></td>
        <td><span class="pill ${r.status}">${S.STATUSES[r.status]}</span><br><select data-id="${esc(r.id)}" data-field="status" style="margin-top:6px">${statusOpts}</select></td>
      </tr>`;
    }).join("");
  }

  $("#rows").addEventListener("change", (e) => {
    const el = e.target;
    if (!el.dataset.id) return;
    const patch = { [el.dataset.field]: el.value };
    // назначили мастера на новую заявку — статус меняется автоматически
    if (el.dataset.field === "master" && el.value !== "—") {
      const cur = S.load().find(r => r.id === el.dataset.id);
      if (cur && cur.status === "new") patch.status = "assigned";
    }
    S.update(el.dataset.id, patch);
    render();
  });

  $("#reset").addEventListener("click", () => { S.reset(); render(); });

  $("#export").addEventListener("click", () => {
    const head = ["id", "status", "problem", "description", "address", "date", "time", "urgent", "name", "phone", "price", "master", "createdAt"];
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [head.join(";")].concat(S.load().map(r => head.map(h => q(h === "status" ? S.STATUSES[r.status] : h === "problem" ? (S.PROBLEMS[r.problem] || {}).title : r[h])).join(";"))).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "trubadelo-zayavki.csv";
    a.click();
  });

  // обновление, если заявка пришла из другой вкладки
  window.addEventListener("storage", () => { if (isAuthed()) render(); });

  if (isAuthed()) showPanel();
})();
