const { NodeSDK } = require("@opentelemetry/sdk-node");
const { getNodeAutoInstrumentations } = require("@opentelemetry/auto-instrumentations-node");
const { OTLPTraceExporter } = require("@opentelemetry/exporter-trace-otlp-http");

const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || "http://jaeger:4318/v1/traces",
  }),
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();

async function shutdown() {
  await sdk.shutdown();
}

process.once("SIGTERM", () => shutdown().catch((error) => console.error("OpenTelemetry shutdown failed", error)));
process.once("SIGINT", () => shutdown().catch((error) => console.error("OpenTelemetry shutdown failed", error)));
