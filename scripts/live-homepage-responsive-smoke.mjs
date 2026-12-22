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
      }).map(el => (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 100));
      const overflowElements = [...document.querySelectorAll("body *")]
        .filter(el => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          let insideHorizontalScroller = false;
          for (let parent = el.parentElement; parent && parent !== body; parent = parent.parentElement) {
            const parentStyle = getComputedStyle(parent);
            if (/(auto|scroll)/.test(parentStyle.overflowX) &&
                parent.scrollWidth > parent.clientWidth + 1) {
              insideHorizontalScroller = true;
              break;
            }
          }
          return style.display !== "none" && style.visibility !== "hidden" &&
            rect.width > 0 && rect.height > 0 &&
            (rect.left < -1 || rect.right > window.innerWidth + 1) &&
            !insideHorizontalScroller &&
            rect.left < window.innerWidth + 40 && rect.right > -40;
        })
        .map(el => {
          const rect = el.getBoundingClientRect();
          return {
            tag: el.tagName.toLowerCase(),
            id: el.id || "",
            className: typeof el.className === "string" ? el.className.slice(0, 120) : "",
            left: Math.round(rect.left * 10) / 10,
            right: Math.round(rect.right * 10) / 10,
            width: Math.round(rect.width * 10) / 10,
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            position: getComputedStyle(el).position,
            ancestors: [...(function* (node) {
              let current = node.parentElement;
              let depth = 0;
              while (current && depth < 5) {
                const r = current.getBoundingClientRect();
                yield {
                  tag: current.tagName.toLowerCase(),
                  id: current.id || "",
                  className: typeof current.className === "string" ? current.className.slice(0, 100) : "",
                  left: Math.round(r.left * 10) / 10,
                  right: Math.round(r.right * 10) / 10,
                  width: Math.round(r.width * 10) / 10,
                  overflowX: getComputedStyle(current).overflowX
                };
                current = current.parentElement;
                depth++;
              }
            })(el)]
          };
        })
        .sort((a, b) => Math.max(b.right - window.innerWidth, -b.left) - Math.max(a.right - window.innerWidth, -a.left))
        .slice(0, 20);
      return {
        viewportWidth: window.innerWidth,
        documentWidth: root.scrollWidth,
        bodyWidth: body.scrollWidth,
        horizontalOverflow: Math.max(root.scrollWidth, body.scrollWidth) > window.innerWidth + 1,
        overflowElements,
        title: document.title,
        hasBrandText: body.innerText.includes("Kejetia Online Mall"),
        hasMainContent: Boolean(document.querySelector("main") || document.querySelector('[role="main"]')),
        visibleHeadingCount: headings.length,
        clippedHeadings
      };
    });

    const problems = [];
    if (!response || !response.ok()) problems.push(\`HTTP response: \${response?.status() ?? "none"}\`);
    if (!result.hasBrandText) problems.push("Kejetia Online Mall brand text not found");
    if (result.horizontalOverflow) problems.push(\`horizontal overflow: document=\${result.documentWidth}px, body=\${result.bodyWidth}px\`);
    if (result.clippedHeadings.length) problems.push(\`headings outside viewport: \${result.clippedHeadings.join(", ")}\`);
    if (errors.length) problems.push(\`page errors: \${errors.join(" | ")}\`);

    console.log(JSON.stringify({ width, ...result, pageErrors: errors, status: response?.status() ?? null, result: problems.length ? "FAIL" : "PASS", problems }));
    if (problems.length) failures++;
    await page.close();
  }
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
