require("./telemetry.cjs");

const express = require("express");
const { DatabaseSync } = require("node:sqlite");
const { mkdirSync } = require("node:fs");
const { dirname } = require("node:path");
const amqp = require("amqplib");
const { requestContext, log } = require("../../shared/observability.cjs");
const { errorHandler } = require("../../shared/errors.cjs");

const app = express();
const port = Number(process.env.PORT || 8000);
const dbPath = process.env.DB_PATH || "./data/notifications.sqlite";
const rabbitUrl = process.env.RABBITMQ_URL;
const queueName = "kantin.order.created";

mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS notifications (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    order_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  )
`);

app.use(express.json());
app.use(requestContext("notification-service"));

app.get("/health", (_req, res) => {
  db.prepare("SELECT 1").get();
  res.json({ status: "ok", service: "notification-service", consumer: "order.created" });
});

app.get("/notifications", (_req, res) => {
  const data = db
    .prepare("SELECT event_id AS eventId, event_type AS eventType, order_id AS orderId, user_id AS userId, message, created_at AS createdAt FROM notifications ORDER BY created_at DESC")
    .all();
  res.json({ data });
});

app.use(errorHandler("notification-service"));

function processMessage(channel, message) {
  if (!message) return;
  const correlationId = message.properties.correlationId;
  try {
    const event = JSON.parse(message.content.toString());
    if (event.eventType !== "order.created" || !event.eventId || !event.data?.id) {
      throw new Error("Event order.created tidak memiliki skema yang valid.");
    }
    const text = `Pesanan ${event.data.id} berhasil diterima.`;
    db.prepare(
      "INSERT OR IGNORE INTO notifications (event_id, event_type, order_id, user_id, message, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(event.eventId, event.eventType, event.data.id, event.data.userId, text, event.occurredAt);
    channel.ack(message);
    log("info", "event.consumed", {
      service: "notification-service",
      eventType: event.eventType,
      eventId: event.eventId,
      orderId: event.data.id,
      correlationId,
    });
  } catch (error) {
    log("error", "event.processing.failed", {
      service: "notification-service",
      correlationId,
      error: error.message,
    });
    channel.nack(message, false, false);
  }
}

async function start() {
  if (!rabbitUrl) throw new Error("RABBITMQ_URL wajib diisi.");
  let connection;
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      connection = await amqp.connect(rabbitUrl);
      break;
    } catch (error) {
      log("warn", "rabbitmq.connection.retry", { service: "notification-service", attempt, error: error.message });
      if (attempt === 20) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  const channel = await connection.createChannel();
  await channel.assertQueue(queueName, { durable: true });
  await channel.prefetch(10);
  await channel.consume(queueName, (message) => processMessage(channel, message));

  const server = app.listen(port, "0.0.0.0", () => {
    log("info", "service.started", { service: "notification-service", port, queue: queueName });
  });
  function shutdown() {
    server.close(() => {
      Promise.resolve(channel.close())
        .then(() => connection.close())
        .then(() => db.close())
        .catch((error) => {
          log("error", "service.shutdown.failed", { service: "notification-service", error: error.message });
          process.exitCode = 1;
        });
    });
  }
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((error) => {
  log("error", "service.start.failed", { service: "notification-service", error: error.message });
  process.exitCode = 1;
});
