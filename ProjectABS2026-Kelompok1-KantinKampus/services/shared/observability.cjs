const { randomUUID } = require("node:crypto");

function log(level, event, fields = {}) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event,
      ...fields,
    })
  );
}

function requestContext(service) {
  return (req, res, next) => {
    req.correlationId = req.get("x-correlation-id") || randomUUID();
    res.set("x-correlation-id", req.correlationId);
    const startedAt = Date.now();
    res.on("finish", () => {
      log("info", "http.request", {
        service,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
        correlationId: req.correlationId,
      });
    });
    next();
  };
}

module.exports = { log, requestContext };
