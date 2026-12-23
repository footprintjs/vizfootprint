/**
 * The live section of the built site, in a real browser. The guide's answers are compared with the
 * flights. Then a person takes over in the middle of one, and nothing may be said about a picture
 * the guide did not make. Run `npm run build` first.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { preview } from 'astro';
import { chromium } from 'playwright-core';
import { neighbors } from './neighbors.browser.mjs';
import { follow } from './support/kitchen.mjs';
import { asksOf } from '../src/gallery/asks.ts';
import { orders } from '../src/gallery/cafe.ts';
import { careBy, ordersWith, steps, things } from '../src/gallery/kitchen.ts';
import { PIECES } from '../src/gallery/list.ts';
import { BEATS, SAYS, T } from '../src/home/journey/script.ts';
import { BEATS as FLOOR_BEATS } from '../src/home/floor/script.ts';
import { AIRPORTS, at, overall, percent, weight, without } from '../src/home/flights.ts';

const A = 'Alaska';
const W = 'America West';
const rate = (share) => percent(share.rate);
const TOTAL = ['Which airline is late less often?', `In total, ${W} is late less often: ${rate(overall(W))} of its flights, against ${rate(overall(A))} for ${A}.`];
const EACH = ['Is that true at every airport?', `No. ${A} is late less often at all five airports. The total said the opposite.`];
const WHY = [
  'Then why does the total say the opposite?',
  `${percent(weight(W, 'Phoenix'), 0)} of ${W}’s flights used Phoenix, where both airlines are late least often. Only ${percent(weight(A, 'Phoenix'), 0)} of ${A}’s did.`,
];
const WITHOUT = ['What if we leave Phoenix out?', `Leave Phoenix out and ${A} is ahead in the total too: ${rate(without(A, 'Phoenix'))}, against ${rate(without(W, 'Phoenix'))} for ${W}.`];
const ALL = [TOTAL, EACH, WHY, WITHOUT];

/** What the story's small chart of the delays says to a screen reader. */
const delays = (bars) => `Share of flights delayed. ${bars.map(([name, share]) => `${name} ${rate(share)}`).join(', ')}.`;
const AT_EACH = delays(AIRPORTS.flatMap((airport) => [A, W].map((airline) => [`${airline} at ${airport}`, at(airline, airport)])));
const WITHOUT_PHOENIX = delays([A, W].map((airline) => [airline, without(airline, 'Phoenix')]));

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 } };

let site;
let browser;
before(async () => {
  site = await preview({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', server: { host: '127.0.0.1', port: 4391 } });
  browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
});
after(async () => {
  await browser?.close();
  await site?.stop();
});

for (const width of [1420, 390, 320]) {
  test(`nearest neighbors work at ${width}px`, t => neighbors(t, browser, site.port, width));
}

/** The live section on a page of its own, closed when the test is over. */
async function open(t, look = DESKTOP) {
  const page = await browser.newPage(look);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/#try`);
  const desk = page.locator('.desk');
  await desk.waitFor();
  const lead = desk.locator('.desk-next .is-next');
  const live = {
    page,
    desk,
    /** Presses the leading button, which has to offer this question. */
    async ask([question]) {
      assert.equal(await lead.textContent(), question);
      await lead.click();
    },
    /** The guide has finished, or has been stopped. */
    settled: () => page.locator('.desk[data-busy="false"]').waitFor({ timeout: 60_000 }),
    async answer(one) {
      await live.ask(one);
      await live.settled();
    },
    /** Waits until this step is on the list. */
    landed: (did) => desk.locator('.desk-go', { hasText: did }).last().waitFor(),
    steps: () => desk.locator('.desk-go').evaluateAll((cards) => cards.map((card) => [...card.children].slice(1).map((part) => part.textContent).join(': '))),
    notes: () => desk.locator('.desk-step .vzf-words').allInnerTexts(),
    /** Presses a bar, by what it stands for. */
    press: (chart, bar) => desk.locator(`[data-chart="${chart}"]`).getByRole('button', { name: bar }).first().click(),
    focused: () => page.evaluate(() => document.activeElement?.textContent),
    /** Opens the story, and reads its sections: what each is called, what it says, and what its picture shows. */
    async story() {
      await desk.getByRole('button', { name: 'Tell it as a story' }).click();
      const sections = desk.locator('.desk-story li');
      return {
        titles: await sections.locator('h4').allInnerTexts(),
        words: await sections.locator('p').allInnerTexts(),
        pictures: await sections.getByRole('img').evaluateAll((all) => all.map((picture) => picture.getAttribute('aria-label'))),
      };
    },
  };
  return live;
}

for (const [name, look] of [['a desktop', DESKTOP], ['a phone', PHONE], ['a screen with less motion', { ...DESKTOP, reducedMotion: 'reduce' }]]) {
  test(`the guide’s four answers say what the flights say, on ${name}`, async (t) => {
    const live = await open(t, look);
    for (const one of ALL) await live.answer(one);
    const answers = ALL.map(([, answer]) => answer);
    assert.deepEqual(await live.notes(), answers);
    const { titles, words, pictures } = await live.story();
    assert.deepEqual(titles, ['In total', 'At each airport', 'Why they differ', 'Without Phoenix']);
    assert.deepEqual(words, answers);
    assert.deepEqual([pictures[1], pictures[2].split('.')[0], pictures[3]], [AT_EACH, 'Number of flights', WITHOUT_PHOENIX]);
  });
}

for (const [name, first] of [['splits the chart', []], ['picks an airport and splits the chart', [['flown', 'Los Angeles', 'Picked Los Angeles']]]]) {
  test(`a visitor who ${name} gets the same answer, beside the picture it is about`, async (t) => {
    const live = await open(t);
    await live.answer(TOTAL);
    for (const [chart, bar, did] of [...first, ['share', 'By airport', 'Split by airport']]) {
      await live.press(chart, bar);
      await live.landed(did);
    }
    await live.answer(EACH);
    assert.deepEqual(await live.notes(), [TOTAL[1], EACH[1]]);
    // the sentence stands on the step in view, and its linked words lead there
    const card = live.desk.locator('.desk-step[aria-current="step"]');
    assert.equal(await card.locator('.vzf-words').innerText(), EACH[1]);
    const n = await card.locator('.desk-n').textContent();
    await live.desk.locator('.desk-go').first().click();
    await live.desk.getByRole('button', { name: 'at all five airports' }).click();
    await live.desk.locator('.desk-step[aria-current="step"]', { has: live.page.locator('.desk-n', { hasText: new RegExp(`^${n}$`) }) }).waitFor();
    const { titles, words, pictures } = await live.story();
    assert.deepEqual(titles, ['In total', 'At each airport']);
    assert.deepEqual(words, [TOTAL[1], EACH[1]]);
    assert.equal(pictures[1], AT_EACH);
  });
}

test('a visitor who goes back to the total first gets the last answer beside the total without Phoenix', async (t) => {
  const live = await open(t);
  for (const one of [TOTAL, EACH, WHY]) await live.answer(one);
  await live.press('share', 'By airline');
  await live.landed('Back to the total');
  await live.answer(WITHOUT);
  assert.equal((await live.notes()).at(-1), WITHOUT[1]);
  assert.equal((await live.story()).pictures.at(-1), WITHOUT_PHOENIX);
});

test('the keyboard goes on from the next question when an answer ends under it', async (t) => {
  const live = await open(t);
  await live.ask(TOTAL);
  await live.desk.getByRole('button', { name: 'Stop' }).focus();
  await live.settled();
  assert.equal(await live.focused(), EACH[0]);
});

test('Stop ends an answer, and the same question can be asked again', async (t) => {
  const live = await open(t);
  await live.ask(TOTAL);
  await live.desk.getByRole('button', { name: 'Stop' }).click();
  await live.settled();
  assert.deepEqual(await live.notes(), []);
  assert.equal(await live.focused(), TOTAL[0]);
  await live.answer(TOTAL);
  assert.deepEqual(await live.notes(), [TOTAL[1]]);
});

test('a step back while the guide works ends its answer, and no number is told about another picture', async (t) => {
  const live = await open(t);
  for (const one of [TOTAL, EACH, WHY]) await live.answer(one);
  await live.ask(WITHOUT);
  await live.landed('Left out Phoenix');
  await live.desk.getByRole('button', { name: 'Step back' }).click();
  await live.settled();
  assert.deepEqual(await live.notes(), [TOTAL, EACH, WHY].map(([, answer]) => answer));
  await live.answer(WITHOUT);
  assert.deepEqual(await live.notes(), ALL.map(([, answer]) => answer));
});

test('a press of the person’s own ends the answer, and is the last step', async (t) => {
  const live = await open(t);
  await live.answer(TOTAL);
  await live.ask(EACH); // the arrow is on its way to a bar
  await live.press('flown', 'Seattle');
  await live.settled();
  // on a slow machine one more step of the guide's can land before the press; nothing of its lands after
  assert.equal((await live.steps()).at(-1), 'You: Picked Seattle');
  assert.deepEqual(await live.notes(), [TOTAL[1]]);
  // the split never landed, so asked again the guide starts from the total once more
  await live.answer(EACH);
  assert.equal((await live.notes()).at(-1), EACH[1]);
});

test('a question asked again on a second path is answered there too', async (t) => {
  const live = await open(t);
  await live.press('flown', 'Seattle');
  await live.landed('Picked Seattle');
  await live.answer(TOTAL);
  await live.desk.locator('.desk-go').first().click();
  await live.press('flown', 'Los Angeles');
  await live.landed('Picked Los Angeles');
  await live.answer(TOTAL);
  assert.deepEqual(await live.notes(), [TOTAL[1]]);
  assert.deepEqual((await live.story()).titles, ['In total']);
});

test('asked first, a no changes nothing and a yes goes on', async (t) => {
  const live = await open(t);
  await live.desk.getByLabel('Ask me before you change a chart').check();
  await live.ask(TOTAL);
  const yes = live.desk.getByRole('button', { name: 'Yes' });
  await yes.waitFor();
  assert.equal(await live.focused(), 'Yes');
  await live.desk.getByRole('button', { name: 'No', exact: true }).click();
  await live.settled();
  assert.deepEqual(await live.steps(), []);
  assert.equal(await live.focused(), TOTAL[0]);
  await live.ask(TOTAL);
  await yes.click();
  await live.settled();
  assert.deepEqual(await live.notes(), [TOTAL[1]]);
});

test('the chart on the accessibility page is picked and read with the keyboard alone', async (t) => {
  const { page } = await open(t, PHONE);
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/accessibility/`);
  const button = page.locator('summary', { hasText: 'View data table' });
  await button.scrollIntoViewIfNeeded();
  assert.deepEqual(await page.locator('.live [role="button"][aria-label^="select"]').evaluateAll((bars) => bars.map((bar) => bar.getAttribute('aria-label'))), ['select North (8)', 'select West (3)']);
  await button.focus();
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.locator('.live tbody tr').evaluateAll((rows) => rows.map((row) => [...row.cells].slice(0, 2).map((cell) => cell.textContent))), [['North', '8'], ['West', '3']]);
});

test('every page fits a phone, and the features page leads to the demo on this site', async (t) => {
  const { page } = await open(t, PHONE);
  for (const path of ['', 'start/', 'packages/', 'features/', 'how-it-works/', 'accountability/', 'accessibility/', 'frameworks/', 'inside/', 'chain-of-thought/', 'demos/', 'components/', 'components/bar/', 'components/cockpit/', 'components/globe/']) {
    await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/${path}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, path);
  }
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/features/`);
  for (const name of ['History', 'Context Binding', 'Story building']) await page.getByRole('heading', { name, exact: true }).waitFor();
  const record = page.getByRole('group', { name: 'Every step, newest first' });
  await page.locator('#history').scrollIntoViewIfNeeded();
  await record.getByText('mocha waits longest').waitFor();
  await page.getByRole('link', { name: 'Walk two ways' }).click();
  await page.waitForURL(/components\/branches/);
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/components/arrow/`);
  await page.getByRole('button', { name: 'Agent, show me Mocha' }).waitFor();
  assert.match(page.url(), /\/vizfootprint\/components\/arrow\/$/);
});

test('the features page is a road: it walks on, back, and to a stop, and is a plain list with less motion', async (t) => {
  const { page } = await open(t);
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/features/`);
  await page.locator('.road.is-live').waitFor();
  const card = (name) => page.locator('.road-cards li.on').getByText(name, { exact: true }).waitFor();
  const map = page.getByRole('navigation', { name: 'Stops on the road' });
  await map.getByRole('link', { name: 'An agent joins' }).click();
  await card('An agent joins');
  await map.getByRole('link', { name: 'History' }).click();
  await card('History');
  await page.locator('.road-cards li.on a').click();
  await page.waitForURL(/#history$/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  assert.equal(await page.locator('.road-cards li:visible').count(), 11); // the headline and ten cards
  assert.equal(await page.locator('.road canvas:visible').count(), 0);
});

test('each feature’s picture is its clay model on a clear background, so it sits on any room’s colour', async (t) => {
  const { page } = await open(t);
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/features/`);
  const clear = await page.evaluate(async () => Promise.all([...document.querySelectorAll('.feature-mark img')].map(async (img) => {
    const picture = new Image();
    picture.src = img.currentSrc || img.src;
    await picture.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: picture.naturalWidth, height: picture.naturalHeight });
    const draw = canvas.getContext('2d');
    draw.drawImage(picture, 0, 0);
    const { data } = draw.getImageData(0, 0, canvas.width, canvas.height);
    let none = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] === 0) none += 1;
    const corners = [[0, 0], [canvas.width - 1, 0], [0, canvas.height - 1], [canvas.width - 1, canvas.height - 1]].every(([x, y]) => data[(y * canvas.width + x) * 4 + 3] === 0);
    return [img.src.split('/').pop(), none / (data.length / 4), corners];
  })));
  assert.equal(clear.length, 10);
  for (const [name, share, corners] of clear) {
    assert.ok(share > 0.4, `${name}: ${(share * 100).toFixed(0)}% clear`);
    assert.ok(corners, `${name}: its corners are clear`);
  }
});

/** A map can be larger than its frame. Whether the box of this name is whole in the frame. */
const inFrame = (page, name) => page.evaluate((key) => {
  const [around, at] = ['.vzf-net-scroll', `[data-node="${key}"]`].map((one) => document.querySelector(`.exhibit-stage ${one}`).getBoundingClientRect());
  return at.left >= around.left && at.right <= around.right;
}, name);

test('every component draws, fits a phone, and what the agent reads follows a pick by the agent', async (t) => {
  const { page } = await open(t);
  for (const { id, agent } of PIECES) {
    await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/components/${id}/`);
    await page.waitForFunction(() => document.querySelector('.exhibit-stage') && !document.querySelector('.exhibit-wait'));
    assert.equal(await page.getByText('could not be drawn').count(), 0, id);
    const strip = page.getByRole('region', { name: 'What the agent reads' });
    // on a phone every question it has, and on a desktop the first of them once more
    for (const [{ viewport }, asks] of [[PHONE, asksOf(id)], [DESKTOP, asksOf(id).slice(0, 1)]]) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => new Promise((drawn) => { requestAnimationFrame(() => requestAnimationFrame(drawn)); }));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, id);
      if (!agent) continue;
      const tall = () => page.evaluate(() => document.documentElement.scrollHeight);
      const before = await tall();
      for (const { name, reads, intent, act } of asks) {
        await page.getByRole('button', { name: `Let an agent ${name}` }).click();
        await strip.getByText(/^s\d+, by the agent$/).first().waitFor();
        await strip.getByText(reads, { exact: true }).first().waitFor();
        await strip.getByText(intent, { exact: true }).waitFor();
        assert.equal(await tall(), before, `${id} moves the page when an agent does “${name}” at ${viewport.width} pixels`);
        // the box it picked, or asked about
        const box = act.field === 'thing' ? act.value : act.seed;
        if (box) assert.ok(await inFrame(page, box), `${id}: “${name}” can be seen at ${viewport.width} pixels`);
      }
    }
  }
});

test('what the strip said before never adds a line to what it says now', async (t) => {
  const { page } = await open(t);
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/components/layers/`);
  await page.waitForFunction(() => document.querySelector('.exhibit-stage') && !document.querySelector('.exhibit-wait'));
  await page.getByRole('button', { name: 'Let an agent pick Mocha' }).click();
  const strip = page.getByRole('region', { name: 'What the agent reads' });
  // the ranges of both scales, which may take a second line, as no other changed line may
  await strip.locator('dd:has(s):not(.is-changing)').nth(1).waitFor();
  const taller = await strip.evaluate((all) => {
    const lines = [...all.querySelectorAll('dd:has(s)')], taller = [];
    for (const line of lines) {
      const now = line.querySelector('span').textContent, before = line.querySelector('s');
      for (let width = 100; width <= 300; width += 2) {
        line.style.width = `${width}px`;
        const both = line.offsetHeight;
        before.hidden = true;
        if (line.offsetHeight !== both) taller.push(`${now} at ${width} pixels`);
        before.hidden = false;
      }
    }
    return taller;
  });
  assert.deepEqual(taller, []);
});

/** One of the networks on its own page, once it is drawn. */
async function network(t, id) {
  const { page } = await open(t);
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/components/${id}/`);
  const boxes = page.locator('.vzf-net-nodes');
  await boxes.waitFor();
  const strip = page.getByRole('region', { name: 'What the agent reads' });
  return {
    page,
    boxes,
    press: (name) => boxes.getByText(name, { exact: true }).click(),
    /** Waits until the strip says this on the line of this name. */
    says: (line, words) => strip.locator('dl > div').filter({ has: page.locator('dt').getByText(line, { exact: true }) }).locator('dd > span').getByText(words, { exact: true }).first().waitFor(),
  };
}

test('an arrow says how much goes along it and can be picked, and the legend picks a kind', async (t) => {
  const { page, says } = await network(t, 'arrows');
  const [step] = steps;
  const arrow = page.locator('.vzf-net-edge path').first();
  await arrow.scrollIntoViewIfNeeded();
  const middle = await arrow.evaluate((path) => {
    const { x, y } = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
    return [x, y];
  });
  const amount = page.locator('.vzf-network').getByText(step.amount, { exact: true });
  assert.equal(await amount.count(), 0);
  await page.mouse.move(...middle);
  await amount.waitFor();
  await page.mouse.click(...middle);
  await says('filters', `step = ${step.step}`);
  await says('picked', '1 edge');

  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/components/kinds/`);
  await page.getByRole('button', { name: 'select Cold' }).click();
  await says('filters', 'how = cold');
  await says('picked', `${steps.filter(({ how }) => how === 'cold').length} edges`);
});

test('dots and lines say which dot is picked, and two of them are one or the other', async (t) => {
  const { page, says } = await network(t, 'network');
  const dot = (name) => page.locator(`[data-node="${name}"]`);
  await dot('North').click();
  await says('picked', 'North');
  await says('filters', 'shop = North');
  await dot('East').click({ modifiers: ['Shift'] });
  await says('picked', 'North, East');
  await says('filters', 'shop = North or East');
});

test('a box shows its columns and a sign for each state, and the agent is told which columns', async (t) => {
  const { page, says } = await network(t, 'boxes');
  for (const [line, column] of [['subtitle', 'what'], ['status', 'state'], ['tone', 'health'], ['badge', 'what is left']]) await says(line, column);
  for (const tone of ['good', 'warning', 'bad']) assert.equal(await page.locator(`.vzf-net-box-sign.vzf-tone-${tone}`).count(), things.filter(({ health }) => health === tone).length, tone);
});

test('another layout moves the boxes, keeps the pick and adds no step', async (t) => {
  const { page, boxes, press, says } = await network(t, 'layouts');
  await press('Steamer');
  await says('step', 's1, by a person');
  const place = async () => JSON.stringify(await boxes.getByText('Steamer', { exact: true }).boundingBox());
  const seen = new Set([await place()]);
  for (const name of ['In rows', 'In a ring']) {
    await page.getByLabel(name).check();
    await boxes.waitFor();
    seen.add(await place());
    await says('filters', 'thing = Steamer');
    await says('picked', '1 node');
    await says('step', 's1, by a person');
  }
  assert.equal(seen.size, 3);
});

test('what a thing reaches, and what leads to it, is what the steps say, whoever asks', async (t) => {
  const { page, boxes, press, says } = await network(t, 'reach');
  const answer = page.locator('.exhibit-stage .example-note');
  const told = async () => {
    const [seed, names, need] = (await answer.innerText()).split(/[:.] ?/);
    return [seed, names.split(', ').sort(), need];
  };
  const on = follow('Milk'), back = follow('Mocha', 'back');
  const need = (...names) => `${ordersWith(names)} of the ${orders.length} orders need it`;
  await page.getByRole('button', { name: 'What does Milk reach?' }).click();
  await says('filters', `what Milk reaches: ${on.length} things`);
  assert.deepEqual(await told(), ['Milk', on, need('Milk', ...on)]);
  // a drink reaches nothing more, and its own orders still need it
  await press('Tea');
  await page.getByRole('button', { name: 'What does Tea reach?' }).click();
  await says('filters', 'what Tea reaches: 0 things, thing = Tea');
  assert.deepEqual(await told(), ['Tea', ['nothing'], need('Tea')]);
  await press('Mocha');
  await page.getByRole('button', { name: 'What leads to Mocha?' }).click();
  await says('filters', `what leads to Mocha: ${back.length} things, thing = Mocha`);
  assert.deepEqual(await told(), ['Mocha', back, '']);
  // of two that are picked, the buttons ask about the last one
  await boxes.getByText('Tea', { exact: true }).click({ modifiers: ['Shift'] });
  await says('filters', `what leads to Mocha: ${back.length} things, thing = Mocha or Tea`);
  await page.getByRole('button', { name: 'What leads to Tea?' }).waitFor();
  await page.getByRole('button', { name: 'Clear' }).click();
  // on a small phone the map is larger than its frame, and what the agent asks about comes into it
  await page.setViewportSize({ width: 320, height: 800 });
  await boxes.getByText('Cocoa', { exact: true }).scrollIntoViewIfNeeded();
  assert.equal(await inFrame(page, 'Milk'), false);
  await page.getByRole('button', { name: 'Let an agent ask what Milk reaches' }).click();
  await says('step', 's8, by the agent');
  assert.deepEqual(await told(), ['Milk', on, need('Milk', ...on)]);
  assert.equal(await inFrame(page, 'Milk'), true);
});

test('a box opens, and the box inside it. The other chart follows, and the path leads back', async (t) => {
  const { page, press, says } = await network(t, 'inside');
  /** The bars show the care of these things alone. */
  const care = async (field, value) => {
    const inside = things.filter((one) => !field || one[field] === value).map(({ thing }) => thing);
    for (const { category, count } of careBy(({ thing }) => inside.includes(thing))) await page.getByRole('button', { name: `select ${category} (${count})`, exact: true }).waitFor();
  };
  await care();
  await press('Bar');
  await says('open', 'Bar');
  await says('filters', 'area = Bar');
  await care('area', 'Bar');
  await press('Machines');
  await says('open', 'Bar / Machines');
  await says('filters', 'corner = Machines');
  await care('corner', 'Machines');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'All' }).click();
  await says('filters', 'none');
  await care();
});

test('pictures of your own answer the keys as boxes do', async (t) => {
  const { page, says } = await network(t, 'drawn');
  await page.getByRole('application').focus();
  await page.keyboard.press('Home');
  const heavy = page.locator(`[data-node="${things[0].thing}"] text[font-weight="800"]`);
  assert.equal(await heavy.count(), 0);
  await page.keyboard.press('Enter');
  await says('filters', `thing = ${things[0].thing}`);
  assert.equal(await heavy.count(), 1, 'the picked one is drawn heavier');
  assert.equal(await page.locator('.exhibit-stage polygon').count(), steps.length, 'every line has its arrow');
  await page.keyboard.press('Delete');
  await says('filters', 'none');
});

for (const [name, look] of [['a desktop', DESKTOP], ['a phone', PHONE]]) {
  test(`the floor of how it works stops where it says, on ${name}`, async (t) => {
    const { page } = await open(t, look);
    await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/how-it-works/`);
    await page.locator('.floor.is-live').waitFor();
    const stops = page.getByRole('navigation', { name: 'Stops' });
    for (const { name: stop, h } of FLOOR_BEATS) {
      await stops.getByRole('link', { name: stop, exact: true }).click();
      await page.locator('.road-cards li.on').getByRole('heading', { name: h }).waitFor();
      assert.equal(await page.locator('.road-cards li.on').count(), 1);
    }
  });

  test(`the live pipes do what the floor tells, on ${name}`, async (t) => {
    const { page } = await open(t, look);
    await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/how-it-works/#play`);
    const ledger = page.getByRole('region', { name: 'Context ledger' });
    const agent = page.getByRole('region', { name: 'Agent' });
    const picks = page.getByRole('region', { name: 'Picks' });
    await ledger.getByText('0 to 9.8 min').waitFor();
    await picks.getByText('nobody yet').waitFor();
    await agent.getByRole('button', { name: 'What is here?' }).click();
    await agent.getByText('its answer is fresh').waitFor();
    assert.equal(await agent.locator('li').count(), 4);
    // the second chart lights up what is picked in the first
    const shops = page.getByRole('region', { name: 'Dashboard' });
    assert.equal(await shops.locator('h4 em').count(), 0);
    // the data changes: the context follows, and the answer knows that it is old
    await page.getByRole('slider', { name: 'Mocha' }).fill('11.4');
    await ledger.getByText('0 to 11.4 min').waitFor();
    await agent.getByText('its answer is out of date').waitFor();
    // it asks again before it acts, and then picks the longest wait
    await agent.getByRole('button', { name: 'Pick the longest wait' }).click();
    await picks.getByText('it waits longest').waitFor();
    // the context has the step and what was drawn; who took it and why are not in it
    await ledger.getByText(/\bs1$/).waitFor(); // a changed line shows the old value struck through before the new one
    assert.equal(await ledger.getByText('it waits longest').count(), 0);
    await ledger.getByText('fresh', { exact: true }).waitFor();
    await shops.locator('h4 em').getByText('Mocha').waitFor();
    assert.deepEqual((await picks.locator('dd').allInnerTexts()), ['Mocha', 'the agent', 'it waits longest']);
    await agent.getByText('Turn 2').waitFor();
    await agent.getByText('its answer is out of date').waitFor();
    await agent.getByRole('button', { name: 'What changed?' }).click();
    const last = agent.locator('.pl-turn').last();
    await last.getByText('only what changed').waitFor();
    assert.deepEqual(await last.locator('li').allInnerTexts(), ['Mocha 11.4 picked']);
  });
}

test('with less motion the floor is its stops in words', async (t) => {
  const { page } = await open(t, { ...DESKTOP, reducedMotion: 'reduce' });
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/how-it-works/`);
  assert.equal(await page.locator('.road-cards li:visible').count(), FLOOR_BEATS.length);
  assert.equal(await page.locator('.floor canvas:visible').count(), 0);
});

for (const [name, look] of [['a desktop', DESKTOP], ['a phone', PHONE]]) {
  test(`the home film plays, says each beat in its turn and ends with a way in, on ${name}`, async (t) => {
    const { page } = await open(t, look);
    await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/`);
    const film = page.locator('.journey.is-live');
    await film.waitFor();
    await film.getByRole('button', { name: 'Pause' }).waitFor();
    const at = (seconds) => film.evaluate((el, detail) => el.dispatchEvent(new CustomEvent('film:to', { detail })), seconds);
    for (const { id, from } of BEATS) {
      await at(from + 0.6);
      await page.waitForFunction((want) => [...document.querySelectorAll('[data-beat].on')].map((one) => one.classList[0]).join() === want, id, { timeout: 8000 });
    }
    for (const { words, from, to } of SAYS) {
      await at((from + to) / 2);
      // open, with its words, and inside the film
      await page.waitForFunction((said) => {
        const [bubble, ...more] = document.querySelectorAll('.say.on');
        if (!bubble || more.length || bubble.innerText !== said || bubble.getAnimations().length) return false;
        const [a, b] = [bubble, bubble.closest('.journey')].map((el) => el.getBoundingClientRect());
        return a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
      }, words, { timeout: 8000 }).catch(() => assert.fail(`“${words}” is not whole on the screen`));
    }
    await at(T.end);
    await film.getByRole('button', { name: 'Watch again' }).waitFor();
    await film.getByRole('link', { name: 'See the components' }).click();
    await page.waitForURL(/\/components\/$/);
  });
}

test('with less motion the home film waits to be asked, on its headline', async (t) => {
  const { page } = await open(t, { ...DESKTOP, reducedMotion: 'reduce' });
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/`);
  await page.locator('.journey.is-live').getByRole('button', { name: 'Play' }).waitFor();
  const before = await page.locator('.journey-done').getAttribute('style');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.journey-done').getAttribute('style'), before);
  assert.equal(await page.locator('[data-beat].on h1').count(), 1);
});

test('without 3D the home page still opens with its headline, and the demo after it', async (t) => {
  const page = await browser.newPage(PHONE);
  t.after(() => page.close());
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) {
      return String(kind).startsWith('webgl') ? null : get.call(this, kind, ...more);
    };
  });
  await page.goto(`http://127.0.0.1:${site.port}/vizfootprint/`);
  await page.locator('.journey.is-words').waitFor();
  assert.equal(await page.getByRole('heading', { level: 1 }).isVisible(), true);
  assert.equal(await page.locator('.journey').evaluate((el) => el.offsetHeight < innerHeight), true);
});
