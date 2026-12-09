const { log } = require("./observability.cjs");

class AppError extends Error {
  constructor(status, title, detail, type = "about:blank") {
    super(detail);
    this.name = "AppError";
    this.status = status;
    this.title = title;
    this.type = type;
  }
}

function errorHandler(service) {
  return (error, req, res, _next) => {
    if (res.headersSent) return;
    const isMalformedJson = error instanceof SyntaxError && error.status === 400 && "body" in error;
    const status = isMalformedJson ? 400 : error.status || 500;
    const title = isMalformedJson ? "Bad Request" : error.title || "Internal Server Error";
    const detail = isMalformedJson
      ? "JSON request body tidak valid."
      : error.status
        ? error.message
        : "Terjadi kesalahan internal.";
    log(status >= 500 ? "error" : "warn", "request.failed", {
      service,
      correlationId: req.correlationId,
      status,
      error: error.message,
    });
    res
      .status(status)
      .type("application/problem+json")
      .json({
        type: isMalformedJson ? "invalid-json" : error.type || "about:blank",
        title,
        status,
        detail,
        instance: req.originalUrl,
      });
  };
}

module.exports = { AppError, errorHandler };
