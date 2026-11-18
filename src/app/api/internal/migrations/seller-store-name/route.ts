import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { NextResponse } from "next/server";
import { isSellerStoreNameMigrationAuthorized } from "@/lib/seller-store-name-migration-trigger";

const execFileAsync = promisify(execFile);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // Disabled by default and only enabled for the controlled production run.
  if (process.env.SELLER_STORE_NAME_MIGRATION_TRIGGER_ENABLED !== "true") {
    return NextResponse.json(
      { error: "Not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (
    !isSellerStoreNameMigrationAuthorized(
      request.headers.get("authorization"),
      process.env.CRON_SECRET?.trim(),
    )
  ) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Pin the migration to the known production database. Never allow this route
  // to select a different database based on caller-controlled request data.
  const configuredDatabase = process.env.MONGODB_DB?.trim() || "KejetiaMarket";
  if (configuredDatabase !== "KejetiaMarket" || !process.env.MONGODB_URI) {
    return NextResponse.json(
      { error: "Production database configuration is not valid for this migration." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const scriptPath = resolve(process.cwd(), "scripts/migrate-seller-store-name-index.mjs");
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [
        scriptPath,
        "--apply",
        "--target",
        "production",
        "--confirm-database",
        "KejetiaMarket",
        "--allow-production",
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          // Pass the resolved database explicitly so the child process uses
          // the same database that this endpoint validated above.
          MONGODB_DB: configuredDatabase,
          SELLER_STORE_NAME_MIGRATION_ALLOW_PRODUCTION: "true",
          SELLER_STORE_NAME_MIGRATION_PRODUCTION_DATABASE: "KejetiaMarket",
        },
        timeout: 120_000,
        maxBuffer: 1024 * 1024,
      },
    );

    if (stdout.trim()) console.info("[seller-store-name-migration] completed", stdout.trim());
    if (stderr.trim()) console.warn("[seller-store-name-migration] diagnostic output", stderr.trim());

    return NextResponse.json(
      { status: "complete", database: "KejetiaMarket", message: "Seller shop-name index migration completed." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const failure = error as Error & { stderr?: string; stdout?: string };
    console.error(
      "[seller-store-name-migration] failed",
      (failure.stderr || failure.stdout || failure.message || "Unknown migration failure").slice(-8000),
    );
    return NextResponse.json(
      { status: "failed", database: "KejetiaMarket", message: "Migration did not complete; inspect server logs." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
