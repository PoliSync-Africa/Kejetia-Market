import { createECDH, createPrivateKey, createSign, hkdfSync, randomBytes, createCipheriv } from "node:crypto";
import { isIP } from "node:net";
import { ObjectId, type Db } from "mongodb";

type StoredPushSubscription = {
  _id?: ObjectId;
  userId: ObjectId;
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
  createdAt: Date;
  updatedAt: Date;
};

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

const b64url = (value: Buffer | Uint8Array) => Buffer.from(value).toString("base64url");
function decodeB64url(value: string, expectedLength?: number): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid base64url value");
  const decoded = Buffer.from(value, "base64url");
  if (expectedLength !== undefined && decoded.length !== expectedLength) throw new Error("Invalid key length");
  return decoded;
}

function vapidConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = process.env.VAPID_SUBJECT?.trim() || "";
  if (!publicKey || !privateKey || !subject) return null;
  if (!subject.startsWith("https://") && !/^mailto:[^\s@]+@[^\s@]+$/.test(subject)) throw new Error("VAPID_SUBJECT must be a mailto: address or HTTPS URL.");
  const publicBytes = decodeB64url(publicKey, 65);
  if (publicBytes[0] !== 4) throw new Error("VAPID public key must be an uncompressed P-256 point");
  const privateBytes = decodeB64url(privateKey, 32);
  // Reject mismatched key pairs at configuration time instead of advertising
  // push as available while every provider rejects the VAPID authorization.
  const derived = createECDH("prime256v1");
  derived.setPrivateKey(privateBytes);
  if (!derived.getPublicKey().equals(publicBytes)) {
    throw new Error("VAPID public and private keys do not match.");
  }
  const jwk = {
    kty: "EC", crv: "P-256",
    x: b64url(publicBytes.subarray(1, 33)),
    y: b64url(publicBytes.subarray(33, 65)),
    d: b64url(privateBytes),
    ext: true, key_ops: ["sign"]
  };
  return { publicKey, subject, key: createPrivateKey({ key: jwk, format: "jwk" }) };
}

function vapidAuthorization(endpoint: URL, config: NonNullable<ReturnType<typeof vapidConfig>>) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => b64url(Buffer.from(JSON.stringify(value)));
  const header = encode({ typ: "JWT", alg: "ES256" });
  const claims = encode({ aud: endpoint.origin, exp: now + 12 * 60 * 60, sub: config.subject });
  const input = `${header}.${claims}`;
  const signer = createSign("SHA256");
  signer.update(input);
  signer.end();
  const signature = signer.sign({ key: config.key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${input}.${b64url(signature)}, k=${config.publicKey}`;
}

function encryptPayload(subscription: StoredPushSubscription, payload: string) {
  const uaPublicKey = decodeB64url(subscription.keys.p256dh, 65);
  const authSecret = decodeB64url(subscription.keys.auth, 16);
  if (uaPublicKey[0] !== 4) throw new Error("Invalid subscription public key");

  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublicKey = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublicKey);
  const authInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublicKey, asPublicKey]);
  const inputKeyMaterial = Buffer.from(hkdfSync("sha256", sharedSecret, authSecret, authInfo, 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync("sha256", inputKeyMaterial, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", inputKeyMaterial, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const plaintext = Buffer.concat([Buffer.from(payload, "utf8"), Buffer.from([2])]);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublicKey.length, 20);
  return Buffer.concat([header, asPublicKey, ciphertext]);
}

function validEndpoint(raw: unknown): URL | null {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const trustedPushService = host === "fcm.googleapis.com" ||
      host.endsWith(".push.apple.com") ||
      host === "push.services.mozilla.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com") ||
      host.endsWith(".push.microsoft.com");
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
      host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      isIP(host) !== 0 || !host.includes(".") || !trustedPushService) return null;
    return url;
  } catch { return null; }
}

export function isWebPushConfigured() {
  try { return Boolean(vapidConfig()); } catch { return false; }
}

export async function sendPushToRecipient(db: Db, recipientId: ObjectId, message: PushMessage) {
  let config: ReturnType<typeof vapidConfig>;
  try { config = vapidConfig(); } catch { return { sent: 0, failed: 0, configured: false }; }
  if (!config) return { sent: 0, failed: 0, configured: false };

  const subscriptions = db.collection<StoredPushSubscription>("push_subscriptions");
  const rows = await subscriptions.find({ userId: recipientId }).limit(20).toArray();
  let sent = 0;
  let failed = 0;
  const body = JSON.stringify({
    title: message.title.slice(0, 120),
    body: message.body.slice(0, 240),
    url: typeof message.url === "string" && message.url.startsWith("/") && !message.url.startsWith("//") ? message.url : "/orders",
    tag: (message.tag || "kejetia-order-update").slice(0, 100)
  });

  await Promise.all(rows.map(async (subscription) => {
    const endpoint = validEndpoint(subscription.endpoint);
    if (!endpoint) {
      failed += 1;
      await subscriptions.deleteOne({ _id: subscription._id, userId: recipientId });
      return;
    }
    try {
      const encrypted = encryptPayload(subscription, body);
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: vapidAuthorization(endpoint, config!),
          "Content-Type": "application/octet-stream",
          "Content-Encoding": "aes128gcm",
          TTL: "86400",
          Urgency: "normal"
        },
        body: encrypted,
        signal: AbortSignal.timeout(3000)
      });
      if (response.ok) sent += 1;
      else {
        failed += 1;
        if (response.status === 404 || response.status === 410) {
          await subscriptions.deleteOne({ _id: subscription._id, userId: recipientId });
        }
      }
    } catch {
      failed += 1;
    }
  }));
  return { sent, failed, configured: true };
}

export function normalizePushEndpoint(value: unknown) {
  const url = validEndpoint(value);
  return url ? url.toString() : null;
}

export function validatePushKeys(value: unknown): { p256dh: string; auth: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = value as Record<string, unknown>;
  if (typeof keys.p256dh !== "string" || typeof keys.auth !== "string") return null;
  try {
    decodeB64url(keys.p256dh, 65);
    decodeB64url(keys.auth, 16);
    if (decodeB64url(keys.p256dh)[0] !== 4) return null;
    return { p256dh: keys.p256dh, auth: keys.auth };
  } catch { return null; }
}
