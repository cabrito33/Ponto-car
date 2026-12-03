const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
module.exports = async function adminBrowser(site, account, admin, staff) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: "pt-PT" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("dialog", (d) => d.accept());
    await page.goto(site + "/admin/login");
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Palavra-passe").fill(account.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL(site + "/admin");
    await page.getByRole("link", { name: "Adicionar viatura" }).click();
    for (const [name, value] of Object.entries({
      marca: "Ensaio",
      modelo: "Técnico",
      ano: 2020,
      mes: 1,
      km: 100,
      cor: "Cinza",
      segmento: "QA",
      portas: 4,
      lugares: 4,
      preco: 12000,
      equipment: "Teste técnico",
    })) {
      await page.locator('[name="' + name + '"]').fill(String(value));
    }
    await page.getByRole("button", { name: "Guardar rascunho" }).click();
    await page.waitForURL(/editar\?guardado=1/);
    const id = page.url().split("/").at(-2);
    const row = async () => {
      const r = await admin.from("vehicles").select("*").eq("id", id).single();
      assert.ifError(r.error);
      return r.data;
    };
    const initial = await row();
    assert.equal(initial.publication, "draft");
    assert.equal((await fetch(site + "/stock/" + initial.slug)).status, 404);
    const args = {
      target: id,
      revision: String(initial.revision),
      fields: initial,
      equipment: [],
    };
    assert.ok((await staff.rpc("save_vehicle", args)).error);
    assert.ok(
      (await admin.rpc("save_vehicle", { ...args, target: "invalid" })).error,
    );
    assert.ok(
      (
        await admin.rpc("save_vehicle", {
          ...args,
          fields: { ...initial, km: -1 },
        })
      ).error,
    );
    const save = async () => {
      const previous = await page.locator("[name=revision]").inputValue();
      const requested = await page.locator("[name=publication]").inputValue();
      await Promise.all([
        page.waitForEvent("load"),
        page.getByRole("button", {name:"Guardar alterações"}).click(),
      ]);
      await page.getByRole("status").filter({hasText:"Alterações guardadas"}).waitFor();
      assert.notEqual(await page.locator("[name=revision]").inputValue(),previous);
      assert.equal(await page.locator("[name=publication]").inputValue(),requested);
    };
    await page.locator("[name=preco]").fill("13500");
    await page.locator("[name=publication]").selectOption("published");
    await save();
    assert.equal((await row()).preco, 13500);
    assert.equal((await fetch(site + "/stock/" + initial.slug)).status, 200);
    assert.equal((await admin.rpc("save_vehicle", args)).error?.code, "40001");
    assert.ok((await (await fetch(site)).text()).includes(initial.slug));
    await require('./photo-manager-browser.cjs')({ browser, owner: page, site, account, id, slug: initial.slug });
    await page.locator("[name=estado]").selectOption("Vendido");
    await save();
    assert.ok(!(await (await fetch(site)).text()).includes(initial.slug));
    await page.locator("[name=publication]").selectOption("archived");
    await save();
    await page.locator("[name=publication]").selectOption("draft");
    await save();
    assert.equal((await fetch(site + "/stock/" + initial.slug)).status, 404);
    const history = await admin
      .from("vehicle_activity")
      .select("*")
      .eq("vehicle_id", id);
    assert.ifError(history.error);
    assert.ok(
      history.data.some(
        (a) =>
          a.previous?.preco === 12000 &&
          a.following?.preco === 13500 &&
          a.actor === account.id,
      ),
    );
    assert.ok(
      (await admin.from("vehicle_activity").delete().eq("vehicle_id", id))
        .error,
    );
    assert.ok(
      (
        await admin
          .from("vehicle_activity")
          .insert({ vehicle_id: id, operation: "UPDATE" })
      ).error,
    );
    const featureAudit = await admin
      .from("vehicle_activity")
      .select("following")
      .eq("vehicle_id", id);
    assert.ok(featureAudit.data.some((a) => a.following?.equipamento));
    await page.goto(site + "/admin/viaturas?q=Ensaio&publication=draft");
    assert.equal(await page.locator("article").count(), 1);
    await page.goto(site + "/admin/viaturas?q=Ensaio&publication=published");
    assert.equal(await page.locator("article").count(), 0);
    fs.mkdirSync("admin-capturas", { recursive: true });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [label, path] of Object.entries({
        resumo: "/admin",
        inventario: "/admin/viaturas",
        edicao: "/admin/viaturas/" + id + "/editar",
        atividade: "/admin/atividade",
      })) {
        await page.goto(site + path);
        await page.locator("h1").waitFor();
        await page.keyboard.press("Tab");
        assert.ok(
          await page.evaluate(
            () =>
              document.activeElement !== document.body &&
              document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        const contrast = await page.locator("h1").evaluate((el) => {
          const luminance = (rgb) =>
            rgb
              .match(/\d+/g)
              .slice(0, 3)
              .map(Number)
              .map((v) => v / 255)
              .map((v) =>
                v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
              )
              .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
          return (
            (luminance(getComputedStyle(el).color) + 0.05) /
            (luminance(
              getComputedStyle(document.querySelector(".admin-area"))
                .backgroundColor,
            ) +
              0.05)
          );
        });
        assert.ok(contrast >= 4.5, "contraste do título");
        await page.locator("h1").click();
        await page.screenshot({
          path: "admin-capturas/" + width + "-" + label + ".png",
        });
      }
    }
    await page.getByRole("button", { name: "Terminar sessão" }).click();
    await page.waitForURL(/admin\/login/);
    await page.goto(site + "/admin/viaturas");
    await page.waitForURL(/admin\/login/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
};
