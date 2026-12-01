import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
const base = process.env.TEST_ORIGIN || "http://127.0.0.1:3211";
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base))
  throw Error("Use loopback preview for browser checks");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await mkdir("review", { recursive: true });
  for (const [name, width, height] of [
    ["desktop", 1440, 960],
    ["tablet", 768, 1024],
    ["mobile", 390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(base + "/en");
    await page.locator("h1").waitFor();
    await page.waitForTimeout(700);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: "review/" + name + ".png" });
    if (width < 821) {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page
        .getByRole("navigation")
        .getByText("Music", { exact: true })
        .click();
      assert.ok(page.url().endsWith("/en/music"));
    }
  }
  for (const locale of ["en", "af"])
    for (const path of [
      "",
      "/about",
      "/music",
      "/ministry",
      "/press",
      "/press/ofm-klanktoets",
      "/epk",
      "/partners",
      "/contact",
      "/bookings/music",
      "/bookings/ministry",
      "/privacy",
    ]) {
      const r = await page.goto(base + "/" + locale + path);
      assert.equal(r.status(), 200, path);
      assert.equal(await page.locator("html").getAttribute("lang"), locale);
      assert.equal(await page.locator("h1").count(), 1);
      assert.equal(await page.locator("link[rel=canonical]").count(), 1);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        path,
      );
    }
  await page.goto(base + "/admin");
  assert.ok(await page.getByText("Private sign-in").isVisible());
  for (const path of ["/en", "/af/bookings/music", "/en/music", "/admin"]) {
    await page.goto(base + path);
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      audit.violations.map((v) => ({
        rule: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
      [],
      path,
    );
  }
  const api = async (d) =>
    page.request.post(base + "/api/manage", {
      headers: { Origin: base },
      data: d,
    });
  assert.equal((await api({ action: "save" })).status(), 401);
  assert.equal(
    (await api({ action: "login", password: "invalid" })).status(),
    401,
  );
  const scope = process.env.PREVIEW_DIR || ".preview";
  const key = (await readFile(scope + "/admin-key.txt", "utf8")).trim();
  assert.equal((await api({ action: "login", password: key })).status(), 200);
  await page.reload();
  await page.getByText("Dashboard", { exact: true }).waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "review/admin.png" });
  if (process.env.PREVIEW_DIR) {
    await page.getByRole("button", { name: "Content", exact: true }).click();
    await page.getByLabel("Add or manage content").selectOption("press");
    await page.getByLabel("Title · English").fill("Review fixture");
    await page.getByLabel("Title · Afrikaans").fill("Toetsartikel");
    await page
      .getByLabel("Upload photograph")
      .setInputFiles("public/media/artist.webp");
    await page.getByText("Upload ready. Save to apply.").waitFor();
    await page.getByLabel("published", { exact: true }).check();
    await Promise.all([
      page.waitForNavigation(),
      page.getByRole("button", { name: "Save entry" }).click(),
    ]);
    await page.getByRole("heading", { name: "Dashboard" }).waitFor();
    await page.goto(base + "/af/press");
    await page.getByRole("link").filter({ hasText: "Toetsartikel" }).click();
    await page.getByRole("heading", { name: "Toetsartikel" }).waitFor();
    for (const kind of ["music", "ministry"]) {
      await page.goto(base + "/en/bookings/" + kind);
      for (const [label, value] of [
        ["Your name", "Browser fixture"],
        ["Email address", "fixture@example.invalid"],
        ["Event type", "Concert"],
        ["Event date", "2030-01-10"],
        ["Venue", "Test venue"],
        ["Town or city", "Test city"],
        ["Expected audience", "80"],
      ])
        await page.getByLabel(label, { exact: true }).fill(value);
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Send enquiry" }).click();
      await page.getByRole("status").filter({ hasText: "received" }).waitFor();
    }
    await page.goto(base + "/admin");
    await page.getByRole("button", { name: "Enquiries", exact: true }).click();
    assert.equal(await page.locator("summary").count(), 2);
    await page.locator("summary").first().click();
    await page.getByLabel("Internal notes").first().fill("Review fixture");
    await Promise.all([
      page.waitForNavigation(),
      page.getByRole("button", { name: "Save changes" }).first().click(),
    ]);
    const product = {
      kind: "product",
      id: "browser-product",
      title: "Browser product",
      titleAf: "Toetsproduk",
      published: true,
      meta: {
        cents: "1500",
        stock: "5",
        variants: "Small,Large",
        shipping: "4500",
      },
    };
    assert.equal((await api({ action: "save", entry: product })).status(), 200);
    await page.goto(base + "/af/shop");
    await page.getByLabel("Grootte / kleur").selectOption("Large");
    await page.getByRole("button", { name: "Voeg by mandjie" }).click();
    await page.getByRole("heading", { name: "Winkelmandjie" }).waitFor();
    await page.reload();
    assert.equal(await page.getByLabel("Hoeveelheid").inputValue(), "1");
    await page.getByLabel("Hoeveelheid").fill("0");
    assert.equal(
      await page.getByRole("heading", { name: "Winkelmandjie" }).count(),
      0,
    );
    await page.goto(base + "/admin");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByText("Private sign-in").waitFor();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS desktop, tablet, mobile, mobile navigation, bilingual routes, SEO, login and unauthorized writes",
  );
} finally {
  await browser.close();
}
