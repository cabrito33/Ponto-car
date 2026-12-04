const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function checkLayout(page) {
  const { viewport, documentWidth, overflowing } = await page.evaluate(() => {
    const viewport = innerWidth;
    const documentWidth = document.documentElement.scrollWidth;
    const range = document.createRange();
    const overflowing = documentWidth > viewport ? [...document.querySelectorAll('body *')]
      .map(element => {
        let right = element.getBoundingClientRect().right;
        for (const node of element.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
          range.selectNodeContents(node);
          right = Math.max(right, ...Array.from(range.getClientRects(), rect => rect.right));
        }
        return { element, right: Math.round(right + scrollX) };
      })
      .filter(({ right }) => right > viewport)
      .sort((a,b) => b.right-a.right).slice(0,8)
      .map(({ element, right }) => `${element.tagName}.${element.getAttribute('class') ?? ''} @${right}`) : [];
    return { viewport, documentWidth, overflowing };
  });
  assert.ok(documentWidth <= viewport, `Largura do documento ${documentWidth} em viewport ${viewport}. ${overflowing.join(', ')}`);
}

async function swipe(locator, dx, dy) {
  await locator.evaluate((element, [x, y]) => {
    const point = (clientX, clientY) => new Touch({ target: element, identifier: 1, clientX, clientY });
    const start = point(110, 110);
    element.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [start], changedTouches: [start] }));
    element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [point(110 + x, 110 + y)] }));
  }, [dx, dy]);
}

async function galleryBrowser(page, url, count, directory, primaryAlt) {
  fs.mkdirSync(directory, { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal((await page.goto(url)).status(), 200);
    const gallery = page.getByRole('region', { name: 'Galeria de fotografias' });
    const opener = gallery.getByRole('button', { name: /^Ampliar fotografia · / });
    await opener.locator('img').evaluate(el => el.decode());
    if (primaryAlt) assert.equal(await opener.locator('img').getAttribute('alt'), primaryAlt);
    await checkLayout(page);
    await gallery.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(directory, width + '-galeria-publica.png') });
    const thumbnails = gallery.getByRole('group', { name: 'Miniaturas' });
    if (count > 1) {
      assert.equal(await thumbnails.getByRole('button').count(), count);
      await swipe(thumbnails, -85, 0);
      assert.equal(await thumbnails.getByRole('button').first().getAttribute('aria-pressed'), 'true');
      await swipe(opener, -85, 105);
      assert.equal(await thumbnails.getByRole('button').first().getAttribute('aria-pressed'), 'true');
      await swipe(opener, -85, 0);
      await thumbnails.locator('button:nth-child(2)[aria-pressed=true]').waitFor();
      assert.equal(await thumbnails.getByRole('button').nth(1).getAttribute('aria-pressed'), 'true');
    }
    await opener.focus();
    await opener.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Fotografias da viatura' });
    await dialog.waitFor();
    assert.ok(await dialog.evaluate(el => el.matches(':modal') && el.contains(document.activeElement)));
    if (count > 1) {
      await dialog.press('ArrowLeft');
      await dialog.getByText('1 / ' + count, { exact: true }).waitFor();
    }
    await dialog.locator('img').evaluate(el => el.decode());
    await page.screenshot({ path: path.join(directory, width + '-galeria-ampliada.png') });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.ok(await opener.evaluate(el => el === document.activeElement));
  }
}

module.exports = { galleryBrowser, checkLayout };
