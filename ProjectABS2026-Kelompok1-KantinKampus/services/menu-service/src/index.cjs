require("./telemetry.cjs");

const express = require("express");
const { DatabaseSync } = require("node:sqlite");
const { mkdirSync } = require("node:fs");
const { dirname } = require("node:path");
const { requestContext, log } = require("../../shared/observability.cjs");
const { AppError, errorHandler } = require("../../shared/errors.cjs");

const app = express();
const port = Number(process.env.PORT || 8000);
const dbPath = process.env.DB_PATH || "./data/menu.sqlite";
mkdirSync(dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS menu_items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0),
    available INTEGER NOT NULL DEFAULT 1
  )
`);

const count = db.prepare("SELECT COUNT(*) AS count FROM menu_items").get().count;
if (count === 0) {
  const insert = db.prepare(
    "INSERT INTO menu_items (id, name, description, price) VALUES (?, ?, ?, ?)"
  );
  insert.run("nasi-goreng", "Nasi Goreng", "Nasi goreng telur", 15000);
  insert.run("mie-ayam", "Mie Ayam", "Mie ayam kampus", 12000);
  insert.run("es-teh", "Es Teh", "Teh manis dingin", 5000);
}

app.use(express.json());
app.use(requestContext("menu-service"));

app.get("/health", (_req, res) => {
  db.prepare("SELECT 1").get();
  res.json({ status: "ok", service: "menu-service" });
});

app.get("/menus", (_req, res) => {
  const items = db
    .prepare("SELECT id, name, description, price, available FROM menu_items ORDER BY name")
    .all()
    .map((item) => ({ ...item, available: Boolean(item.available) }));
  res.json({ data: items });
});

app.get("/menus/:id", (req, res, next) => {
  const item = db
    .prepare("SELECT id, name, description, price, available FROM menu_items WHERE id = ?")
    .get(req.params.id);
  if (!item) {
    return next(new AppError(404, "Menu item not found", "Menu item tidak ditemukan."));
  }
  res.json({ data: { ...item, available: Boolean(item.available) } });
});

app.use(errorHandler("menu-service"));

const server = app.listen(port, "0.0.0.0", () => {
  log("info", "service.started", { service: "menu-service", port });
});

function shutdown() {
  server.close(() => {
    db.close();
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
