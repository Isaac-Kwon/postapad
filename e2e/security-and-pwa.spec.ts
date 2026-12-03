// SPDX-License-Identifier: MIT
import { expect, test, type Page } from "@playwright/test";

function attachSecurityObservers(page: Page) {
  const cspViolations: string[] = [];
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  return {
    async init() {
      await page.addInitScript(() => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
        document.addEventListener("securitypolicyviolation", (event) => {
          (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
            `${event.violatedDirective}: ${event.blockedURI}`,
          );
        });
      });
    },
    async assertClean() {
      const runtimeCsp = await page.evaluate(
        () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
      );
      cspViolations.push(...runtimeCsp);
      expect(cspViolations, "Expected 0 CSP violations").toEqual([]);
      expect(consoleErrors, "Expected 0 unexpected console errors").toEqual([]);
      expect(pageErrors, "Expected 0 uncaught page errors").toEqual([]);
    },
  };
}

test.describe("Phase 1 security baseline, storage invariants, and PWA shell", () => {
  test("boots with build stamp, 0 CSP violations, and 0 console/page errors", async ({ page }) => {
    const guard = attachSecurityObservers(page);
    await guard.init();

    await page.goto("/");
    await expect(page.locator("h1")).toHaveText("Postapad");

    const buildHash = await page.locator('meta[name="app-build"]').getAttribute("content");
    const commitHash = await page.locator('meta[name="app-commit"]').getAttribute("content");
    expect(buildHash).toMatch(/^[0-9a-f]{16}$/);
    expect(commitHash).toBeTruthy();
    expect(commitHash).not.toBe("__APP_COMMIT__");

    await guard.assertClean();
  });

  test("serves valid manifest.webmanifest and generated PNG/SVG icons", async ({ page, request }) => {
    const guard = attachSecurityObservers(page);
    await guard.init();

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      id: string;
      scope: string;
      display_override: string[];
      icons: Array<{ src: string; sizes: string }>;
    };
    expect(manifest.id).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display_override).toContain("window-controls-overlay");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    for (const icon of manifest.icons) {
      const iconRes = await request.get(icon.src);
      expect(iconRes.status(), `Icon ${icon.src} should return 200`).toBe(200);
      const body = await iconRes.body();
      expect(body.subarray(0, 4).toString("hex")).toBe("89504e47");
    }

    const faviconRes = await request.get("/favicon.svg");
    expect(faviconRes.status()).toBe(200);

    await page.goto("/");
    await guard.assertClean();
  });

  test("preserves unknown keys in postapad:settings via read-modify-write", async ({ page }) => {
    const guard = attachSecurityObservers(page);
    await guard.init();

    await page.addInitScript(() => {
      if (!localStorage.getItem("postapad:settings")) {
        localStorage.setItem(
          "postapad:settings",
          JSON.stringify({ futurePluginFlag: "keep-me", metadataFormat: "frontmatter" }),
        );
      }
    });

    await page.goto("/");
    await page.getByTestId("toggle-metadata-format").click();

    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("postapad:settings") || "{}"),
    );
    expect(stored.metadataFormat).toBe("sidecar");
    expect(stored.futurePluginFlag).toBe("keep-me");

    await guard.assertClean();
  });

  test("keeps imported <script> inert and prevents external link window navigation", async ({
    page,
  }) => {
    const guard = attachSecurityObservers(page);
    await guard.init();

    await page.goto("/");
    const initialUrl = page.url();

    const xssPayload =
      '# XSS Test\n\n<script>window.__xssFired = true;</script><img src="x" onerror="window.__xssFired = true" />';
    await page.getByTestId("quick-import-input").fill(xssPayload);

    await expect(page.getByTestId("safe-note-preview")).toContainText("<script>");
    const xssFired = await page.evaluate(
      () => (window as unknown as { __xssFired?: boolean }).__xssFired,
    );
    expect(xssFired).toBeUndefined();

    // Clicking an external link must not navigate the main app tab away.
    const popupPromise = page.waitForEvent("popup").catch(() => null);
    await page.getByTestId("external-repo-link").click();
    const popup = await popupPromise;
    if (popup) {
      await popup.close();
    }
    expect(page.url()).toBe(initialUrl);

    await guard.assertClean();
  });
});
