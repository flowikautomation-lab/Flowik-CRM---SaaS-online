import http from "k6/http";
import { check, sleep } from "k6";
import crypto from "k6/crypto";

// Run:
// k6 run -e BASE_URL=https://staging.flowik.com -e WAHA_HMAC_SECRET=... tests/load/k6-flowik.js
export const options = {
  scenarios: {
    api_100_concurrent_users: {
      executor: "constant-vus",
      vus: 100,
      duration: "60s",
      exec: "crmApiRead",
    },
    waha_50_rps_ingestion: {
      executor: "constant-arrival-rate",
      rate: 50,
      timeUnit: "1s",
      duration: "60s",
      preAllocatedVUs: 60,
      maxVUs: 120,
      exec: "wahaWebhookIngest",
    },
  },
  thresholds: {
    "http_req_duration{scenario:api_100_concurrent_users}": ["p(95)<500"],
    "http_req_duration{scenario:waha_50_rps_ingestion}": ["p(95)<1000"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";
const WAHA_SECRET = __ENV.WAHA_HMAC_SECRET || "dev-secret";

export function crmApiRead() {
  const res = http.get(`${BASE_URL}/api/health`);
  check(res, {
    "health status 200": (r) => r.status === 200,
    "p95 latency target": (r) => r.timings.duration < 500,
  });
  sleep(0.5);
}

export function wahaWebhookIngest() {
  const payload = JSON.stringify({
    event: "message",
    session: "demo-workspace",
    id: `msg-${__VU}-${__ITER}-${Date.now()}`,
    payload: { from: "5511999999999@c.us", body: "Olá, quero saber o preço." },
  });
  const sig = crypto.hmac("sha256", WAHA_SECRET, payload, "hex");
  const ts = String(Math.floor(Date.now() / 1000));

  const res = http.post(`${BASE_URL}/api/webhooks/waha`, payload, {
    headers: {
      "Content-Type": "application/json",
      "x-waha-signature": `sha256=${sig}`,
      "x-waha-timestamp": ts,
    },
  });

  check(res, {
    "waha ack < 1s": (r) => r.timings.duration < 1000,
    "accepted or configured": (r) => r.status === 202 || r.status === 503,
  });
}
