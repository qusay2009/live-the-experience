// Receives payment results from a licensed gateway and applies them to bookings.
// It lives in an Edge Function because it is the only code that needs the service_role key, which Supabase injects
// here automatically. The website itself never holds that key.
//
// Not connected to any gateway yet. Until PAYMENT_WEBHOOK_SECRET is set it refuses every request.
// Expected request:  x-lte-timestamp: <unix seconds>
//                    x-lte-signature: hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))
//                    { event_id, booking_reference, status: "paid"|"failed"|"refunded", amount_jod, external_ref, gateway }
// When you choose a gateway, adapt parseEvent() and the header names to its documentation.

const MAX_AGE_SECONDS = 300;
const MAX_BODY_BYTES = 20_000;

const reply = (status: number, code: string) =>
  new Response(JSON.stringify({ code }), { status, headers: { "content-type": "application/json" } });

async function validSignature(secret: string, message: string, signatureHex: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(signatureHex.match(/../g)!, (h) => parseInt(h, 16));
  return crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(message)); // constant-time
}

function parseEvent(raw: string) {
  const e = JSON.parse(raw);
  const text = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);
  const event = {
    p_event_id: text(e.event_id, 120),
    p_reference: text(e.booking_reference, 20),
    p_status: text(e.status, 20),
    p_amount: typeof e.amount_jod === "number" && Number.isFinite(e.amount_jod) ? e.amount_jod : null,
    p_external_ref: text(e.external_ref, 120),
    p_gateway: text(e.gateway, 40),
  };
  return Object.values(event).some((v) => v === null) ? null : event;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "METHOD_NOT_ALLOWED");
  const secret = Deno.env.get("PAYMENT_WEBHOOK_SECRET");
  if (!secret || secret.length < 32) return reply(503, "NOT_CONFIGURED");

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return reply(413, "TOO_LARGE");
  const timestamp = req.headers.get("x-lte-timestamp") ?? "";
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!/^\d{10}$/.test(timestamp) || age > MAX_AGE_SECONDS) return reply(401, "STALE");
  if (!(await validSignature(secret, `${timestamp}.${raw}`, req.headers.get("x-lte-signature") ?? ""))) return reply(401, "BAD_SIGNATURE");

  let event;
  try { event = parseEvent(raw); } catch { event = null; }
  if (!event) return reply(400, "INVALID_INPUT");

  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/apply_payment_event`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(event),
  });
  if (!res.ok) {
    console.error(JSON.stringify({ event: "payment.webhook_failed", status: res.status }));
    return reply(res.status >= 500 ? 502 : 422, "NOT_APPLIED");
  }
  return reply(200, "OK");
});
