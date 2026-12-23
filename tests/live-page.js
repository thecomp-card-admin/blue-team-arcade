// The link test page (link/), both sides.
module.exports = async function (t) {
  const PH = { width: 390, height: 844 }, EC = { width: 1280, height: 752 };
  const e = await t.dev(EC, t.a, 'one@example.com'), p = await t.dev(PH, t.a, 'one@example.com');
  await e.pg.goto(t.url + 'link/?side=echo'); await p.pg.goto(t.url + 'link/?side=phone');
  await t.until(async function () { return /ECHO page size: 1280 x 752/.test(await p.pg.textContent('pre')); }, 6000, 'echo size on the phone');
  t.check('link page: the phone shows the Echo page size', true);
  for (let i = 0; i < 10; i++) { await p.pg.click('.lt-tap'); await t.sleep(80); }
  await t.until(async function () { return /10 of 10 arrived/.test(await p.pg.textContent('pre')); }, 5000, '10 of 10');
  t.check('link page: 10 of 10 taps arrive', /Echo counted 10 taps/.test(await p.pg.textContent('pre')));
  t.sb.dropAll(); await t.sleep(200);
  await t.until(async function () { return /connected/.test(await p.pg.textContent('[data-k=st]')) && /Echo drops: 1/.test(await p.pg.textContent('pre')); }, 8000, 'drop counted');
  t.check('link page: a drop on the Echo is counted and shown on the phone', true);
  await p.pg.click('.lt-tap'); await t.sleep(400);
  if (process.env.SHOTS) { await e.pg.screenshot({ path: process.env.SHOTS + '/link-echo.png' }); await p.pg.screenshot({ path: process.env.SHOTS + '/link-phone.png' }); }
  const o = await p.pg.evaluate(function () { return document.documentElement.scrollWidth - innerWidth; });
  t.check('link page: fits the phone width', o <= 0, o);
  await e.ctx.close(); await p.ctx.close();
};
