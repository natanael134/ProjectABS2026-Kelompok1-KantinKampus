require("./telemetry.cjs");

const express = require("express");
const { DatabaseSync } = require("node:sqlite");
const { mkdirSync } = require("node:fs");
const { dirname } = require("node:path");
const { randomUUID } = require("node:crypto");
const jwt = require("jsonwebtoken");
const amqp = require("amqplib");
const { context, propagation, trace } = require("@opentelemetry/api");
const { requestContext, log } = require("../../shared/observability.cjs");
const { AppError, errorHandler } = require("../../shared/errors.cjs");
const { CircuitBreaker, CircuitOpenError, retry } = require("../../shared/resilience.cjs");
const { canTransition, validateOrderInput } = require("./domain.cjs");

const app = express();
const port = Number(process.env.PORT || 8000);
const dbPath = process.env.DB_PATH || "./data/orders.sqlite";
const jwtSecret = process.env.JWT_SECRET;
const rabbitUrl = process.env.RABBITMQ_URL;
const menuServiceUrl = process.env.MENU_SERVICE_URL || "http://localhost:8001";
const queueName = "kantin.order.created";

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET wajib diisi dan minimal 32 karakter.");
}
for (const key of ["DEMO_USER_USERNAME", "DEMO_USER_PASSWORD", "DEMO_ADMIN_USERNAME", "DEMO_ADMIN_PASSWORD"]) {
  if (!process.env[key]) throw new Error(`${key} wajib diisi.`);
}

mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    items_json TEXT NOT NULL,
    total INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
  )
`);

const breaker = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 10000 });
let rabbitChannel;
const tracer = trace.getTracer("kantinkampus-order-service");

function problem(status, title, detail, type) {
  return new AppError(status, title, detail, type);
}

function authenticate(req, _res, next) {
  const authorization = req.get("authorization");
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return next(problem(401, "Unauthorized", "Token Bearer diperlukan.", "unauthorized"));
  }
  try {
    req.user = jwt.verify(authorization.slice(7), jwtSecret);
    next();
  } catch {
    next(problem(401, "Unauthorized", "Token tidak valid atau kedaluwarsa.", "unauthorized"));
  }
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(problem(403, "Forbidden", "Peran Anda tidak diizinkan untuk operasi ini.", "forbidden"));
    }
    next();
  };
}

async function lookupMenuItem(menuId, correlationId) {
  return breaker.execute(async () => {
    const span = tracer.startSpan("menu.lookup", {
      attributes: { "menu.item_id": menuId, "peer.service": "menu-service" },
    });
    try {
      const headers = {};
      propagation.inject(trace.setSpan(context.active(), span), headers);
      headers["x-correlation-id"] = correlationId;
      const response = await retry(
        async () => {
          let result;
          try {
            result = await fetch(`${menuServiceUrl}/menus/${encodeURIComponent(menuId)}`, {
              headers,
              signal: AbortSignal.timeout(1500),
            });
          } catch (error) {
            throw Object.assign(new Error("menu-service tidak dapat dijangkau."), {
              availability: true,
              cause: error,
            });
          }
          if (result.status === 404) {
            throw Object.assign(new Error("Menu item tidak ditemukan."), {
              availability: false,
              status: 404,
            });
          }
          if (result.status >= 500) {
            throw Object.assign(new Error("menu-service sedang tidak tersedia."), {
              availability: true,
              status: result.status,
            });
          }
          return result;
        },
        { attempts: 3, delayMs: 150 }
      );
      if (!response.ok) {
        throw Object.assign(new Error("menu-service menolak permintaan."), {
          availability: false,
          status: response.status,
        });
      }
      return (await response.json()).data;
    } catch (error) {
      span.recordException(error);
      throw error;
    } finally {
      span.end();
    }
  });
}

function publicOrder(row) {
  return {
    id: row.id,
    userId: row.user_id,
    items: JSON.parse(row.items_json),
    total: row.total,
    status: row.status,
    createdAt: row.created_at,
  };
}

app.use(express.json());
app.use(requestContext("order-service"));

app.get("/health", (_req, res) => {
  db.prepare("SELECT 1").get();
  res.json({ status: "ok", service: "order-service", menuCircuit: breaker.state });
});

app.post("/auth/login", (req, res, next) => {
  const { username, password } = req.body || {};
  const candidates = [
    { username: process.env.DEMO_USER_USERNAME, password: process.env.DEMO_USER_PASSWORD, role: "user" },
    { username: process.env.DEMO_ADMIN_USERNAME, password: process.env.DEMO_ADMIN_PASSWORD, role: "admin" },
  ];
  const account = candidates.find((candidate) => candidate.username === username && candidate.password === password);
  if (!account) {
    return next(problem(401, "Unauthorized", "Username atau password salah.", "invalid-credentials"));
  }
  const token = jwt.sign({ sub: account.username, role: account.role }, jwtSecret, { expiresIn: "1h" });
  res.json({ token, tokenType: "Bearer", expiresIn: 3600, role: account.role });
});

app.get("/resilience", authenticate, requireRole("admin"), (_req, res) => {
  res.json({ menuCircuit: breaker.state, failures: breaker.failureCount });
});

app.get("/orders", authenticate, (req, res) => {
  const rows =
    req.user.role === "admin"
      ? db.prepare("SELECT * FROM orders ORDER BY created_at DESC").all()
      : db.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC").all(req.user.sub);
  res.json({ data: rows.map(publicOrder) });
});

app.get("/orders/:id", authenticate, (req, res, next) => {
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(req.params.id);
  if (!row || (req.user.role !== "admin" && row.user_id !== req.user.sub)) {
    return next(problem(404, "Not Found", "Pesanan tidak ditemukan.", "order-not-found"));
  }
  res.json({ data: publicOrder(row) });
});

app.post("/orders", authenticate, requireRole("user", "admin"), async (req, res, next) => {
  try {
    const validationError = validateOrderInput(req.body);
    if (validationError) {
      throw problem(400, "Bad Request", validationError, "invalid-order");
    }

    const items = [];
    for (const requestedItem of req.body.items) {
      let menuItem;
      try {
        menuItem = await lookupMenuItem(requestedItem.menuId, req.correlationId);
      } catch (error) {
        if (error.status === 404) {
          throw problem(422, "Unprocessable Content", error.message, "menu-item-not-found");
        }
        const detail =
          error instanceof CircuitOpenError
            ? "Circuit breaker menu-service sedang terbuka; coba lagi setelah service pulih."
            : "menu-service tidak merespons setelah percobaan ulang.";
        throw problem(503, "Service Unavailable", detail, "menu-service-unavailable");
      }
      if (!menuItem.available) {
        throw problem(422, "Unprocessable Content", `Menu ${menuItem.name} sedang tidak tersedia.`, "menu-unavailable");
      }
      items.push({
        menuId: menuItem.id,
        name: menuItem.name,
        quantity: requestedItem.quantity,
        unitPrice: menuItem.price,
      });
    }

    const order = {
      id: randomUUID(),
      userId: req.user.sub,
      items,
      total: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
      status: "created",
      createdAt: new Date().toISOString(),
    };

    db.prepare(
      "INSERT INTO orders (id, user_id, items_json, total, status, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(order.id, order.userId, JSON.stringify(order.items), order.total, order.status, order.createdAt);

    const event = {
      eventId: randomUUID(),
      eventType: "order.created",
      occurredAt: new Date().toISOString(),
      data: order,
    };
    try {
      rabbitChannel.sendToQueue(queueName, Buffer.from(JSON.stringify(event)), {
        persistent: true,
        contentType: "application/json",
        correlationId: req.correlationId,
      });
      await rabbitChannel.waitForConfirms();
    } catch (error) {
      log("error", "event.publish.failed", {
        service: "order-service",
        eventType: event.eventType,
        correlationId: req.correlationId,
        error: error.message,
      });
      throw problem(503, "Service Unavailable", "Event broker tidak dapat menerima event pesanan.", "broker-unavailable");
    }
    res.status(201).json({ data: order });
  } catch (error) {
    next(error);
  }
});

app.patch("/orders/:id/status", authenticate, requireRole("admin"), (req, res, next) => {
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(req.params.id);
  if (!row) {
    return next(problem(404, "Not Found", "Pesanan tidak ditemukan.", "order-not-found"));
  }
  const nextStatus = req.body && req.body.status;
  if (!canTransition(row.status, nextStatus)) {
    return next(
      problem(409, "Conflict", `Status tidak dapat diubah dari ${row.status} ke ${nextStatus}.`, "invalid-status-transition")
    );
  }
  db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(nextStatus, row.id);
  res.json({ data: publicOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(row.id)) });
});

app.use(errorHandler("order-service"));

async function connectRabbit() {
  if (!rabbitUrl) throw new Error("RABBITMQ_URL wajib diisi.");
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      const connection = await amqp.connect(rabbitUrl);
      rabbitChannel = await connection.createConfirmChannel();
      await rabbitChannel.assertQueue(queueName, { durable: true });
      await rabbitChannel.waitForConfirms();
      connection.on("close", () => {
        log("error", "rabbitmq.connection.closed", { service: "order-service" });
        process.exitCode = 1;
      });
      return;
    } catch (error) {
      log("warn", "rabbitmq.connection.retry", { service: "order-service", attempt, error: error.message });
      if (attempt === 20) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

async function start() {
  await connectRabbit();
  const server = app.listen(port, "0.0.0.0", () => {
    log("info", "service.started", { service: "order-service", port });
  });
  function shutdown() {
    server.close(() => {
      Promise.resolve(rabbitChannel && rabbitChannel.close())
        .then(() => db.close())
        .catch((error) => {
          log("error", "service.shutdown.failed", { service: "order-service", error: error.message });
          process.exitCode = 1;
        });
    });
  }
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((error) => {
  log("error", "service.start.failed", { service: "order-service", error: error.message });
  process.exitCode = 1;
});
