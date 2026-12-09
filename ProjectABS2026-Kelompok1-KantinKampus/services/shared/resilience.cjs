class CircuitOpenError extends Error {
  constructor() {
    super("Circuit breaker is open.");
    this.name = "CircuitOpenError";
  }
}

async function retry(operation, { attempts = 3, delayMs = 150, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (error.availability === false || attempt === attempts - 1) throw error;
      await sleep(delayMs * (attempt + 1));
    }
  }
}

class CircuitBreaker {
  constructor({ failureThreshold = 2, resetTimeoutMs = 10000, now = Date.now } = {}) {
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.now = now;
    this.state = "closed";
    this.failureCount = 0;
    this.openedAt = 0;
    this.probeInFlight = false;
  }

  async execute(operation) {
    if (this.state === "open") {
      if (this.now() - this.openedAt < this.resetTimeoutMs) throw new CircuitOpenError();
      this.state = "half-open";
    }
    if (this.state === "half-open") {
      if (this.probeInFlight) throw new CircuitOpenError();
      this.probeInFlight = true;
    }
    try {
      const result = await operation();
      this.state = "closed";
      this.failureCount = 0;
      return result;
    } catch (error) {
      if (error.availability === false) {
        this.state = "closed";
        this.failureCount = 0;
      } else {
        this.failureCount += 1;
        if (this.state === "half-open" || this.failureCount >= this.failureThreshold) {
          this.state = "open";
          this.openedAt = this.now();
        }
      }
      throw error;
    } finally {
      this.probeInFlight = false;
    }
  }
}

module.exports = { CircuitBreaker, CircuitOpenError, retry };
