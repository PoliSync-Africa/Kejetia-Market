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
      const overflowElements = [...document.querySelectorAll("body *")]
        .filter(el => {
          if (!visible(el)) return false;
          const rect = el.getBoundingClientRect();
          if (rect.right <= window.innerWidth + 1 || rect.left >= window.innerWidth) return false;
          // Ignore descendants in intentionally horizontally scrolling rails; their off-screen cards are expected.
          for (let parent = el.parentElement; parent && parent !== body; parent = parent.parentElement) {
            const style = getComputedStyle(parent);
            if (parent.scrollWidth > parent.clientWidth + 1 && /auto|scroll/.test(style.overflowX)) return false;
          }
          return true;
        })
        .filter(el => ![...el.children].some(child => {
          const rect = child.getBoundingClientRect();
          return visible(child) && rect.right > window.innerWidth + 1 && rect.left < window.innerWidth;
        }))
        .map(el => {
          const rect = el.getBoundingClientRect();
          const ancestors = [];
          for (let parent = el.parentElement; parent && ancestors.length < 4; parent = parent.parentElement) {
            const style = getComputedStyle(parent);
            const parentRect = parent.getBoundingClientRect();
            ancestors.push({
              tag: parent.tagName.toLowerCase(),
              id: parent.id || "",
              className: typeof parent.className === "string" ? parent.className.slice(0, 120) : "",
              left: Math.round(parentRect.left * 10) / 10,
              right: Math.round(parentRect.right * 10) / 10,
              overflowX: style.overflowX,
              position: style.position
            });
          }
          const style = getComputedStyle(el);
          return {
            tag: el.tagName.toLowerCase(),
            id: el.id || "",
            className: typeof el.className === "string" ? el.className.slice(0, 160) : "",
            left: Math.round(rect.left * 10) / 10,
            right: Math.round(rect.right * 10) / 10,
            width: Math.round(rect.width * 10) / 10,
            position: style.position,
            ancestors
          };
        })
        .slice(0, 12);
      return {
        viewportWidth: window.innerWidth,
        documentWidth: root.scrollWidth,
        bodyWidth: body.scrollWidth,
        horizontalOverflow: Math.max(root.scrollWidth, body.scrollWidth) > window.innerWidth + 1,
        overflowElements,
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
