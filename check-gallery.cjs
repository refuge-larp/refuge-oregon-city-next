// Run with Playwright installed: node check-gallery.cjs <preview URL>
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const url = new URL(process.argv[2]);
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 623, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 892 }, reducedMotion: 'reduce' });
      await page.route(/^https?:/, route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
      assert((await page.goto(url.href)).ok());
      const tile = page.locator('.tile').nth(1);
      const dialog = page.getByRole('dialog', { name: 'Photo viewer' });
      const photo = page.locator('#photo-large');
      const sources = await page.locator('.tile img').evaluateAll(images => images.map(image => image.src));
      const open = async () => {
        await tile.click();
        await photo.evaluate(image => image.decode());
      };
      const assertPhoto = async (index, message) => {
        assert(await dialog.isVisible(), `${message}: viewer closed`);
        assert.equal(await photo.evaluate(image => image.src), sources[index], message);
      };
      const mouseClick = async (name, side) => {
        const button = dialog.getByRole('button', { name });
        const { x, y, width: w, height: h } = await button.boundingBox();
        const point = side === 'left' ? x + 1 : x + w - 1;
        assert(point >= 0 && point < width, `${name} corner is off-screen at ${width}px`);
        await page.mouse.click(point, y + 1);
      };

      await open();
      await mouseClick('Previous photo', 'left');
      await assertPhoto(0, `${width}px: previous corner`);
      await mouseClick('Next photo', 'right');
      await assertPhoto(1, `${width}px: next corner`);
      await page.keyboard.press('ArrowRight');
      await assertPhoto(2, `${width}px: keyboard next`);
      await page.keyboard.press('ArrowLeft');
      await assertPhoto(1, `${width}px: keyboard previous`);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert(await tile.evaluate(el => el === document.activeElement));

      await open();
      await mouseClick('Close photo', 'right');
      await dialog.waitFor({ state: 'hidden' });
      await open();
      await page.mouse.click(1, 1);
      await dialog.waitFor({ state: 'hidden' });
      console.log(`PASS gallery hit targets, arrow keys, Escape and backdrop at ${width}px`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
