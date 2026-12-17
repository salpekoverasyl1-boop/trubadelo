// API заявок «ТрубаДело» (Vercel Function).
//   POST  /api/requests          — клиент оформляет заявку (открыто)
//   GET   /api/requests          — список заявок для диспетчера (нужен PIN)
//   PATCH /api/requests?id=TD-…  — диспетчер меняет статус или мастера (нужен PIN)
// PIN диспетчера сверяется на сервере: переменная ADMIN_PIN, по умолчанию 1234.
import { db, ensureSchema, toClient } from "./_db.js";

const PROBLEMS = { leak: 6000, clog: 5000, toilet: 6000, mixer: 4000, heater: 9000, install: 8000, pipes: 15000, other: 5000 };
const STATUSES = ["new", "assigned", "in_progress", "done", "cancelled"];
const MASTERS = ["—", "Алексей К.", "Нурлан С.", "Игорь П.", "Дмитрий В."];
const URGENT_FEE = 3000;

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const str = (v, max) => String(v ?? "").trim().slice(0, max);
const pinOk = (request) => request.headers.get("x-admin-pin") === (process.env.ADMIN_PIN || "1234");

async function connect() {
  const sql = db();
  if (!sql) return null;
  await ensureSchema(sql);
  return sql;
}

function fail(e) {
  console.error("requests api:", e);
  return json({ error: "db_error" }, 500);
}

export async function GET(request) {
  if (!pinOk(request)) return json({ error: "forbidden" }, 403);
  try {
    const sql = await connect();
    if (!sql) return json({ error: "no_database" }, 503);
    const rows = await sql`SELECT * FROM requests ORDER BY created_at DESC LIMIT 500`;
    return json(rows.map(toClient));
  } catch (e) { return fail(e); }
}

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  const problem = PROBLEMS[b.problem] ? b.problem : "other";
  const urgent = Boolean(b.urgent);
  const r = {
    problem,
    description: str(b.description, 1000),
    address: str(b.address, 300),
    date: str(b.date, 20),
    time: str(b.time, 40),
    urgent,
    name: str(b.name, 100),
    phone: str(b.phone, 40),
    price: PROBLEMS[problem] + (urgent ? URGENT_FEE : 0), // цену считает сервер
  };
  if (!r.address || !r.name || !r.phone) return json({ error: "missing_fields" }, 400);
  try {
    const sql = await connect();
    if (!sql) return json({ error: "no_database" }, 503);
    const [row] = await sql`INSERT INTO requests (problem, description, address, date, time, urgent, name, phone, price)
      VALUES (${r.problem}, ${r.description}, ${r.address}, ${r.date}, ${r.time}, ${r.urgent}, ${r.name}, ${r.phone}, ${r.price})
      RETURNING *`;
    return json(toClient(row), 201);
  } catch (e) { return fail(e); }
}

export async function PATCH(request) {
  if (!pinOk(request)) return json({ error: "forbidden" }, 403);
  const num = Number(String(new URL(request.url).searchParams.get("id") || "").replace(/\D/g, ""));
  if (!num) return json({ error: "bad_id" }, 400);
  let b;
  try { b = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  const status = STATUSES.includes(b.status) ? b.status : null;
  const master = MASTERS.includes(b.master) ? b.master : null;
  if (!status && !master) return json({ error: "nothing_to_update" }, 400);
  try {
    const sql = await connect();
    if (!sql) return json({ error: "no_database" }, 503);
    const [row] = await sql`UPDATE requests
      SET status = COALESCE(${status}, status), master = COALESCE(${master}, master), updated_at = now()
      WHERE num = ${num} RETURNING *`;
    if (!row) return json({ error: "not_found" }, 404);
    return json(toClient(row));
  } catch (e) { return fail(e); }
}
