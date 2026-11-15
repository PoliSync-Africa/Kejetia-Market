import { chromium } from "playwright";

const baseURL = process.env.SMOKE_BASE_URL || "https://kejetiaonlinemall.com/";
const viewports = [320, 360, 390, 768];
const browser = await chromium.launch({ headless: true });
let failures = 0;

try {
  for (const width of viewports) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const response = await page.goto(baseURL, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.locator("body").waitFor();
    await page.waitForTimeout(1200);

    const result = await page.evaluate(() => {
      const root = document.documentElement;
      const body = document.body;
      const visible = element => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
      };
      const headings = [...document.querySelectorAll("h1, h2")].filter(visible);
      const clippedHeadings = headings.filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.left < -1 || rect.right > window.innerWidth + 1;
      }).map(el => (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 100));
      return {
        viewportWidth: window.innerWidth,
        documentWidth: root.scrollWidth,
        bodyWidth: body.scrollWidth,
        horizontalOverflow: Math.max(root.scrollWidth, body.scrollWidth) > window.innerWidth + 1,
        title: document.title,
        hasBrandText: document.body.innerText.includes("Kejetia Market"),
        hasMainContent: Boolean(document.querySelector("main") || document.querySelector('[role="main"]')),
        visibleHeadingCount: headings.length,
        clippedHeadings
      };
    });

    const problems = [];
    if (!response || !response.ok()) problems.push(`HTTP response: ${response?.status() ?? "none"}`);
    if (!result.hasBrandText) problems.push("Kejetia Market brand text not found");
    if (result.horizontalOverflow) problems.push(`horizontal overflow: document=${result.documentWidth}px, body=${result.bodyWidth}px`);
    if (result.clippedHeadings.length) problems.push(`headings outside viewport: ${result.clippedHeadings.join(", ")}`);
    if (errors.length) problems.push(`page errors: ${errors.join(" | ")}`);

    console.log(JSON.stringify({ width, ...result, pageErrors: errors, status: response?.status() ?? null, result: problems.length ? "FAIL" : "PASS", problems }));
    if (problems.length) failures++;
    await page.close();
  }
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
