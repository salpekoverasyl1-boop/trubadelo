// Подключение к базе Neon (PostgreSQL).
// Строка подключения берётся только из переменной окружения DATABASE_URL на Vercel.
import { neon } from "@neondatabase/serverless";

let sql = null;
let ready = null;

export function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!sql) sql = neon(process.env.DATABASE_URL);
  return sql;
}

// Таблица создаётся сама при первом запросе, номера заявок начинаются с TD-1005
// (TD-1001…1004 заняты демо-заявками).
export function ensureSchema(sql) {
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS requests (
        num         serial PRIMARY KEY,
        problem     text        NOT NULL,
        description text        NOT NULL DEFAULT '',
        address     text        NOT NULL,
        date        text,
        time        text,
        urgent      boolean     NOT NULL DEFAULT false,
        name        text        NOT NULL,
        phone       text        NOT NULL,
        price       integer     NOT NULL DEFAULT 0,
        status      text        NOT NULL DEFAULT 'new',
        master      text        NOT NULL DEFAULT '—',
        created_at  timestamptz NOT NULL DEFAULT now(),
        updated_at  timestamptz
      )`;
      await sql`ALTER TABLE requests ADD COLUMN IF NOT EXISTS rating smallint, ADD COLUMN IF NOT EXISTS comment text`;
      const [{ n }] = await sql`SELECT count(*)::int AS n FROM requests`;
      if (n === 0) await seed(sql);
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

async function seed(sql) {
  const day = (d, h) => { const t = new Date(); t.setDate(t.getDate() + d); t.setHours(h, 0, 0, 0); return t; };
  const iso = (t) => t.toISOString().slice(0, 10);
  const demo = [
    [1001, "heater", "Бойлер не греет воду, индикатор горит.", "мкр. Самал-2, 58", iso(day(-2, 12)), "12:00–14:00", false, "Ерлан", "+7 702 999 88 77", 9000, "in_progress", "Игорь П.", day(-3, 18)],
    [1002, "mixer", "Нужно заменить смеситель в ванной, новый уже купил.", "ул. Сатпаева, 30, кв. 18", iso(day(-1, 16)), "16:00–18:00", false, "Марина", "+7 777 444 55 66", 4000, "done", "Алексей К.", day(-2, 12)],
    [1003, "leak", "Течёт под раковиной на кухне, подставил тазик.", "пр. Мира, 7, кв. 3", iso(day(0, 14)), "Как можно скорее", true, "Сергей", "+7 705 111 22 33", 9000, "assigned", "Нурлан С.", day(0, 8)],
    [1004, "clog", "Засор в ванной, вода уходит очень медленно.", "ул. Абая, 15, кв. 42", iso(day(1, 10)), "10:00–12:00", false, "Айгерим", "+7 701 555 12 34", 5000, "new", "—", day(0, 9)],
  ];
  for (const r of demo) {
    await sql`INSERT INTO requests (num, problem, description, address, date, time, urgent, name, phone, price, status, master, created_at)
              VALUES (${r[0]}, ${r[1]}, ${r[2]}, ${r[3]}, ${r[4]}, ${r[5]}, ${r[6]}, ${r[7]}, ${r[8]}, ${r[9]}, ${r[10]}, ${r[11]}, ${r[12].toISOString()})
              ON CONFLICT (num) DO NOTHING`;
  }
  await sql`SELECT setval(pg_get_serial_sequence('requests', 'num'), GREATEST(1004, (SELECT max(num) FROM requests)))`;
}

export function toClient(row) {
  return {
    id: "TD-" + row.num,
    problem: row.problem,
    description: row.description,
    address: row.address,
    date: row.date,
    time: row.time,
    urgent: row.urgent,
    name: row.name,
    phone: row.phone,
    price: row.price,
    status: row.status,
    master: row.master,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    rating: row.rating ?? null,
    comment: row.comment ?? null,
  };
}

// Публичный вид заявки для страницы отслеживания: без имени, телефона, адреса и описания.
export function toPublic(row) {
  const r = toClient(row);
  return {
    id: r.id, status: r.status, master: r.master, problem: r.problem, urgent: r.urgent,
    date: r.date, time: r.time, createdAt: r.createdAt, updatedAt: r.updatedAt ?? null,
    rating: r.rating, comment: r.comment,
  };
}
