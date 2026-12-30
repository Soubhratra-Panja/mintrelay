'use strict';
const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  { createServer } = require('node:http'),
  { pathToFileURL } = require('node:url'),
  { chromium } = require('playwright');
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' };
const server = createServer((req, res) => {
  const file = req.url === '/' ? 'index.html' : req.url.slice(1).split('?')[0];
  if (!/^[a-z]+\.(js|css|html|svg)$/.test(file) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': mime[file.split('.')[1]] + '; charset=UTF-8' });
  res.end(fs.readFileSync(file));
});
async function run() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ acceptDownloads: true }),
      p = await ctx.newPage(),
      errors = [],
      external = [];
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:')) external.push(r.url());
    });
    const loc = (s) => p.locator(s),
      el = (id) => loc('#' + id),
      click = (id) => el(id).click(),
      nav = (tab) => loc('nav [data-page="' + tab + '"]').click(),
      fill = (id, v) => el(id).fill(String(v)),
      txt = (id) => el(id).innerText();
    const wait = (selector, text) => loc(selector).getByText(text).first().waitFor();
    const download = async (id, name) => {
      const [d] = await Promise.all([p.waitForEvent('download'), click(id)]);
      await d.saveAs('build/' + name);
    };
    const size = async (width) => {
      await p.setViewportSize({ width, height: 950 });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over < 2, 'Overflow at ' + width + ': ' + over);
    };
    await p.goto('http://127.0.0.1:' + server.address().port + '/');
    assert.equal(await txt('ticker'), 'HLX');
    assert.equal(await el('coin').locator('svg').count(), 1);
    for (const width of [320, 360, 390, 760, 945, 946, 1024, 1366]) {
      await size(width);
      if (width === 360 || width === 1366)
        await p.screenshot({ path: 'build/studio-' + width + '.png', fullPage: true });
    }
    await fill('supply', 0);
    assert.ok(await el('create').isDisabled());
    await click('example');
    await click('add');
    assert.equal(await loc('.entry').count(), 5);
    await loc('[data-remove="4"]').click();
    await click('brief');
    await fill('briefInput', 'Name: Missing');
    await click('applyBrief');
    assert.match(await txt('modalError'), /Include/);
    await fill(
      'briefInput',
      'Name: Orbit Credit; Symbol: ORB; Supply: 230,000; Decimals: 8; Validators: 7; Fee: 0.10%; Theme: jade; Split: Treasury 50%, Users 30%, Build 20%',
    );
    await click('applyBrief');
    assert.equal(await txt('ticker'), 'ORB');
    await download('svg', 'orb.svg');
    assert.ok(fs.readFileSync('build/orb.svg', 'utf8').includes('ORB'));
    await click('create');
    await el('send').waitFor();
    console.log('PASS responsive studio, input, brief, artwork and genesis');
    await fill('delay', 2);
    await click('send');
    await wait('#networkBody', /Queue · 1/);
    const step = async (i, mode) => {
      await el('scenario').selectOption(mode);
      await click('step');
      await wait('#networkBody', new RegExp('Round ' + i + ' · '));
    };
    await step(1, 'partition');
    assert.match(await txt('networkBody'), /Finality stalled/);
    await step(2, 'rival');
    assert.match(await txt('networkBody'), /Discarded/);
    assert.match(await txt('networkBody'), /100 → Build at block 3/);
    await loc('[data-node="2"]').click();
    await wait('#networkBody', /6 \/ 7 online/);
    await step(3, 'normal');
    await click('restore');
    await wait('#networkBody', /7 \/ 7 online/);
    await step(4, 'normal');
    assert.doesNotMatch(await txt('networkBody'), /100 → Build at block 3/);
    await click('propose');
    await wait('#networkBody', /Queue · 1/);
    await step(5, 'normal');
    await click('yes');
    await wait('#networkBody', /Queue · 1/);
    await el('voter').selectOption('1');
    await click('yes');
    await wait('#networkBody', /Queue · 2/);
    await step(6, 'normal');
    assert.match(await txt('networkBody'), /Last proposal accepted/);
    await p.screenshot({ path: 'build/network.png', fullPage: true });
    await size(320);
    await size(1290);
    console.log('PASS transfers, network split, rival candidates, catch-up, time lock and approval');
    await nav('explorer');
    await click('verify');
    await wait('#explorerBody', /Verified 5 blocks/);
    await download('proof', 'proof.json');
    const upload = async (button, file) => {
      const [picker] = await Promise.all([p.waitForEvent('filechooser'), click(button)]);
      await picker.setFiles('build/' + file);
    };
    await upload('review', 'proof.json');
    await wait('dialog', /Proof replay passed/);
    await click('close');
    await size(360);
    await size(1280);
    await nav('export');
    await size(320);
    await size(1366);
    await el('include').check();
    await download('zip', 'download.zip');
    await download('config', 'orb.json');
    await download('sol', 'ClientToken.sol');
    assert.match(fs.readFileSync('build/ClientToken.sol', 'utf8'), /Orbit Credit/);
    await nav('studio');
    await click('example');
    await nav('export');
    assert.equal(await el('include').count(), 0);
    await upload('load', 'orb.json');
    await wait('#studio', /^ORB$/);
    console.log('PASS proof replay, client export and reimport');
    await ctx.setOffline(true);
    await p.goto(pathToFileURL('build/MintRelay.html').href);
    await click('create');
    await el('send').waitFor();
    await step(1, 'normal');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS offline portable app with no external requests');
  } finally {
    await browser.close();
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
