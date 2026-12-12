import { createServer } from "node:http";

const HOST = "127.0.0.1";
const PORT = Number(process.env.KEJETIA_TEST_PAYSTACK_MOCK_PORT || 43117);
const transactions = new Map();
let initializeRequests = 0;
let verifyRequests = 0;
let nextTransactionId = 987650000;

function send(response, status, payload) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

async function readBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 16 * 1024) throw new Error("request body too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (request, response) => {
  if (!request.url || !request.method) return send(response, 400, { status: false, message: "Bad request" });
  const url = new URL(request.url, `http://${HOST}:${PORT}`);

  if (url.pathname === "/health" && request.method === "GET") {
    return send(response, 200, { status: true, service: "isolated-paystack-mock" });
  }
  if (url.pathname === "/__test/metrics" && request.method === "GET") {
    return send(response, 200, {
      status: true,
      metrics: {
        initializeRequests,
        verifyRequests,
        transactionCount: transactions.size,
      },
    });
  }

  if (url.pathname === "/transaction/initialize" && request.method === "POST") {
    let body;
    try {
      body = await readBody(request);
    } catch {
      return send(response, 400, { status: false, message: "Invalid synthetic request" });
    }

    const reference = typeof body.reference === "string" ? body.reference : "";
    const amount = Number(body.amount);
    const currency = typeof body.currency === "string" ? body.currency : "";
    if (
      !/^[A-Za-z0-9_-]{1,100}$/.test(reference) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      currency !== "GHS" ||
      typeof body.email !== "string"
    ) {
      return send(response, 400, { status: false, message: "Synthetic checkout details were invalid" });
    }

    initializeRequests += 1;
    const transactionId = nextTransactionId++;
    transactions.set(reference, { reference, amount, currency, transactionId });
    return send(response, 200, {
      status: true,
      message: "Synthetic checkout initialized",
      data: {
        authorization_url: `https://checkout.paystack.com/e2e-${encodeURIComponent(reference)}`,
        access_code: "isolated_e2e_access_code",
        reference,
      },
    });
  }

  const verificationMatch = url.pathname.match(/^\/transaction\/verify\/([^/]+)$/);
  if (verificationMatch && request.method === "GET") {
    verifyRequests += 1;
    const reference = decodeURIComponent(verificationMatch[1]);
    // The vendor-subscription integration seeds its pending payment directly
    // in the disposable database rather than calling checkout initialization.
    // Support only its synthetic monthly reference format in this mock.
    const transaction = transactions.get(reference) || (
      /^vendor-sub-[a-f0-9]{24}-[a-f0-9]{24}$/.test(reference)
        ? { reference, amount: 10000, currency: "GHS", transactionId: 99887766 }
        : null
    );
    if (!transaction) return send(response, 404, { status: false, message: "Transaction reference not found" });
    return send(response, 200, {
      status: true,
      message: "Synthetic transaction verified",
      data: {
        status: "success",
        reference: transaction.reference,
        amount: transaction.amount,
        currency: transaction.currency,
        id: transaction.transactionId,
      },
    });
  }

  return send(response, 404, { status: false, message: "Unknown synthetic endpoint" });
});

server.listen(PORT, HOST, () => {
  process.stdout.write(`Isolated Paystack mock listening on ${HOST}:${PORT}\n`);
});

function stop() {
  server.close(() => process.exit(0));
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
