// Zero-dependency smoke load test for QueueSys API health/readiness endpoints.
// Usage: node infrastructure/loadtest/smoke-load.mjs [baseUrl] [concurrency] [totalRequests]
const baseUrl = (process.argv[2] || "http://localhost:5000").replace(/\/$/, "");
const concurrency = Number(process.argv[3] || 10);
const totalRequests = Number(process.argv[4] || 100);
const target = `${baseUrl}/api/v1/ready`;

const latencies = [];
let ok = 0;
let fail = 0;
let issued = 0;

async function worker() {
  while (issued < totalRequests) {
    issued += 1;
    const start = performance.now();
    try {
      const res = await fetch(target);
      if (res.ok) ok += 1;
      else fail += 1;
    } catch {
      fail += 1;
    } finally {
      latencies.push(performance.now() - start);
    }
  }
}

const started = performance.now();
await Promise.all(Array.from({ length: concurrency }, () => worker()));
const elapsedMs = performance.now() - started;

latencies.sort((a, b) => a - b);
const p = (pct) => latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * pct))]?.toFixed(1) ?? "0";

console.log(
  JSON.stringify(
    {
      target,
      totalRequests,
      concurrency,
      ok,
      fail,
      rps: Number(((totalRequests / elapsedMs) * 1000).toFixed(1)),
      p50Ms: Number(p(0.5)),
      p95Ms: Number(p(0.95)),
      p99Ms: Number(p(0.99)),
    },
    null,
    2,
  ),
);

if (fail > 0) process.exit(1);
