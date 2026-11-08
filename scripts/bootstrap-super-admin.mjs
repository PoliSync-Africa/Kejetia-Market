import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { MongoClient } from "mongodb";

const scrypt = promisify(nodeScrypt);
const MIN_PASSWORD_LENGTH = 14;
const MAX_PASSWORD_LENGTH = 128;

function normalizeEmail(value) {
  return value.trim().toLowerCase();
}

function matchesSecret(provided, configured) {
  const providedHash = createHash("sha256").update(provided, "utf8").digest();
  const configuredHash = createHash("sha256").update(configured, "utf8").digest();
  return timingSafeEqual(providedHash, configuredHash);
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `scrypt:${salt}:${Buffer.from(derived).toString("hex")}`;
}

function promptHidden(promptText) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("Interactive hidden prompts require a TTY."));
      return;
    }

    const wasRaw = Boolean(stdin.isRaw);
    let value = "";
    stdout.write(promptText);

    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(wasRaw);
      stdin.pause();
      stdout.write("\n");
    };

    const onData = (chunk) => {
      for (const character of Buffer.from(chunk).toString("utf8")) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Bootstrap cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          cleanup();
          resolve(value);
          return;
        }
        if (character === "\u0008" || character === "\u007f") {
          value = value.slice(0, -1);
          continue;
        }
        if (character >= " " && character !== "\u007f") {
          value += character;
        }
      }
    };

    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

async function main() {
  const modeArgs = process.argv.slice(2);
  if (
    modeArgs.length !== 1 ||
    !["--local", "--server-shell", "--github-actions"].includes(modeArgs[0])
  ) {
    throw new Error(
      "Specify exactly one provisioning mode: --local, --server-shell, or --github-actions."
    );
  }
  const mode = modeArgs[0];
  const githubActionsMode = mode === "--github-actions";
  const provisioningMethod = githubActionsMode
    ? "restricted_github_actions"
    : mode === "--local"
      ? "restricted_local_cli"
      : "restricted_server_shell";

  const target = githubActionsMode
    ? process.env.SUPER_ADMIN_BOOTSTRAP_TARGET || ""
    : "";
  if (githubActionsMode && !["staging", "production"].includes(target)) {
    throw new Error("GitHub Actions bootstrap target must be staging or production.");
  }
  const stagingUri = githubActionsMode
    ? (target === "staging" ? process.env.MFA_STAGING_MONGODB_URI || "" : "")
    : process.env.MFA_STAGING_MONGODB_URI || "";
  const explicitBootstrapUri = githubActionsMode
    ? (target === "production" ? process.env.SUPER_ADMIN_BOOTSTRAP_MONGODB_URI || "" : "")
    : process.env.SUPER_ADMIN_BOOTSTRAP_MONGODB_URI || "";
  const dbName = process.env.SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME || "";
  const allowProductionBootstrap =
    process.env.SUPER_ADMIN_BOOTSTRAP_ALLOW_PRODUCTION === "true";
  const configuredBootstrapSecret = process.env.SUPER_ADMIN_BOOTSTRAP_SECRET || "";
  const configuredMfaKey = process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY || "";

  if (Boolean(stagingUri) === Boolean(explicitBootstrapUri)) {
    throw new Error("Set exactly one of MFA_STAGING_MONGODB_URI (staging) or SUPER_ADMIN_BOOTSTRAP_MONGODB_URI (explicit authorized target).");
  }
  const uri = stagingUri || explicitBootstrapUri;
  if (!dbName) {
    throw new Error("Set SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME to the exact database name in the selected MongoDB URI.");
  }
  if (stagingUri && dbName !== "kejetia_mfa_staging") {
    throw new Error("Staging bootstrap is restricted to kejetia_mfa_staging.");
  }
  if (explicitBootstrapUri && dbName === "kejetia_mfa_staging") {
    throw new Error("Use MFA_STAGING_MONGODB_URI for the isolated staging database.");
  }
  if (explicitBootstrapUri && !allowProductionBootstrap) {
    throw new Error("Explicit bootstrap target refused. Set SUPER_ADMIN_BOOTSTRAP_ALLOW_PRODUCTION=true only for an approved production provisioning window.");
  }
  try {
    const parsed = new URL(uri);
    const targetDatabase = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
    if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol) || !targetDatabase || targetDatabase !== dbName) {
      throw new Error("Invalid bootstrap database target.");
    }
  } catch {
    throw new Error("The selected bootstrap MongoDB URI must be valid and target SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME exactly.");
  }
  if (configuredBootstrapSecret.length < 32) {
    throw new Error("Set SUPER_ADMIN_BOOTSTRAP_SECRET (at least 32 characters) in the server environment first.");
  }
  if (Buffer.from(configuredMfaKey.trim(), "base64").length !== 32) {
    throw new Error("Set SUPER_ADMIN_MFA_ENCRYPTION_KEY to a base64-encoded 32-byte key before provisioning.");
  }

  let firstName;
  let surname;
  let email;
  let suppliedBootstrapSecret;
  let password;

  if (githubActionsMode) {
    firstName = (process.env.SUPER_ADMIN_BOOTSTRAP_FIRST_NAME || "").trim().slice(0, 60);
    surname = (process.env.SUPER_ADMIN_BOOTSTRAP_SURNAME || "").trim().slice(0, 60);
    email = normalizeEmail(process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL || "");
    suppliedBootstrapSecret = process.env.SUPER_ADMIN_BOOTSTRAP_AUTHORIZATION_KEY || "";
    password = process.env.SUPER_ADMIN_BOOTSTRAP_PASSWORD || "";
  } else {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
      firstName = (await rl.question("Super Admin first name: ")).trim().slice(0, 60);
      surname = (await rl.question("Super Admin surname: ")).trim().slice(0, 60);
      email = normalizeEmail(await rl.question("Super Admin email: "));
    } finally {
      rl.close();
    }
    suppliedBootstrapSecret = await promptHidden("One-time bootstrap authorization key (hidden): ");
    password = await promptHidden("New Super Admin password (hidden): ");
    const confirmPassword = await promptHidden("Confirm Super Admin password (hidden): ");
    if (password !== confirmPassword) throw new Error("The passwords do not match.");
  }

  if (!firstName || !surname || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid first name, surname, and email address.");
  }
  if (!matchesSecret(suppliedBootstrapSecret, configuredBootstrapSecret)) {
    throw new Error("Bootstrap authorization failed.");
  }
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error("Use a unique Super Admin password between 14 and 128 characters.");
  }

  const passwordHash = await hashPassword(password);
  const client = new MongoClient(uri, {
    maxPoolSize: 2,
    serverSelectionTimeoutMS: 10000,
    appName: "KejetiaMarket-SuperAdminBootstrap"
  });

  try {
    await client.connect();
    const db = client.db(dbName);
    const accounts = db.collection("super_admin_accounts");
    const session = client.startSession();
    let created = false;

    try {
      await session.withTransaction(async () => {
        created = false;
        const existing = await accounts.countDocuments({}, { session });
        if (existing > 0) return;

        await accounts.insertOne({
          _id: "primary",
          firstName,
          surname,
          email,
          passwordHash,
          status: "active",
          mfaEnabled: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          bootstrapUsedAt: new Date()
        }, { session });

        await db.collection("admin_audit_log").insertOne({
          actorId: "system:bootstrap",
          actorType: "system",
          action: "super_admin_bootstrapped",
          targetType: "super_admin_account",
          targetId: "primary",
          createdAt: new Date(),
          credentialsLogged: false,
          provisioningMethod
        }, { session });
        created = true;
      });
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? Number(error.code) : 0;
      if (code === 11000) {
        throw new Error("A Super Admin account has already been provisioned. No changes were made.");
      }
      throw new Error("Bootstrap transaction failed. Confirm MongoDB transaction support and database access.");
    } finally {
      await session.endSession();
    }

    if (!created) {
      throw new Error("A Super Admin account already exists. No changes were made.");
    }

    stdout.write("\nSeparate Super Admin identity created successfully.\n");
    stdout.write("Next: sign in at /super-admin/login and complete authenticator enrollment.\n");
    stdout.write("Then remove SUPER_ADMIN_BOOTSTRAP_SECRET from the Render environment.\n");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown bootstrap error.";
  console.error(`Super Admin bootstrap stopped: ${message}`);
  process.exitCode = 1;
});
