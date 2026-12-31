import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const fallback = process.env.HF_STATIC === '1';
const surface = fallback ? '.wire-stage img' : '.wire-stage canvas';
const browser = await chromium.launch({ args: fallback ? ['--disable-webgl'] : [] });
const page = await browser.newPage({ reducedMotion: 'reduce' });
// Chromium's --disable-webgl flag still permits WebGL on OffscreenCanvas.
if (fallback) await page.addInitScript(() => { delete window.OffscreenCanvas; });
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/*', route => {
  const url = new URL(route.request().url());
  if (url.origin !== 'https://finder.test') return route.abort();
  const path = resolve('dist', url.pathname === '/' ? 'index.html' : '.' + url.pathname);
  return route.fulfill({ path });
});

const next = page.getByRole('button', { name: 'Next', exact: true });
const option = name => page.getByRole('radio', { name });
const clickText = text => page.getByText(text, { exact: true }).click();
const headingFocused = name => page.getByRole('heading', { name }).evaluate(el => el === document.activeElement);
async function chooseFirstWithKeyboard() {
  const radios = page.getByRole('radiogroup').getByRole('radio');
  const tabStops = () => radios.evaluateAll(nodes => nodes.flatMap((node, i) => node.tabIndex === 0 ? [i] : []));
  assert.deepEqual(await tabStops(), [0]);
  await radios.first().press('ArrowLeft');
  assert.ok(await radios.last().isChecked());
  assert.deepEqual(await tabStops(), [await radios.count() - 1]);
  await page.keyboard.press('ArrowDown');
  assert.ok(await radios.first().isChecked());
  assert.ok(await radios.first().evaluate(el => el === document.activeElement));
  assert.deepEqual(await tabStops(), [0]);
}

async function checkTransparent(selector) {
  const elements = page.locator(selector);
  assert.ok(await elements.count(), selector);
  assert.ok(await elements.evaluateAll(items => items.every(el => {
    const style = getComputedStyle(el);
    return style.backgroundImage === 'none' && style.backgroundColor === 'rgba(0, 0, 0, 0)';
  })), selector);
}

// Labels must sit inside the photo and clear of each other, or the marker points at nothing.
async function checkMarkers(photo) {
  const problems = await photo.evaluate(el => {
    const frame = el.querySelector('img').getBoundingClientRect();
    const labels = [...el.querySelectorAll('.camera-tag, .photo-marker, .photo-marker > span')]
      .map(node => ({ node, box: node.getBoundingClientRect() }));
    const outside = labels.filter(({ box }) => box.left < frame.left - 1 || box.right > frame.right + 1
      || box.top < frame.top - 1 || box.bottom > frame.bottom + 1);
    const overlapping = labels.filter(({ node, box }) => labels.some(other => other.node !== node
      && !other.node.contains(node) && !node.contains(other.node)
      && box.left < other.box.right && box.right > other.box.left && box.top < other.box.bottom && box.bottom > other.box.top));
    return [...outside, ...overlapping].map(({ node }) => node.textContent);
  });
  assert.deepEqual(problems, []);
}

// Names the boxes in a photo, nearest to the marker first.
const namedBoxes = photo => photo.evaluate(el => {
  const center = node => {
    const box = node.getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const [x, y] = center(el.querySelector('.photo-marker'));
  return [...el.querySelectorAll('.camera-tag')]
    .map(tag => ({ name: tag.textContent, distance: Math.hypot(center(tag)[0] - x, center(tag)[1] - y) }))
    .sort((a, b) => a.distance - b.distance).map(({ name }) => name);
});

async function checkCameraPhotos() {
  const installed = page.locator('.installed-camera');
  const photo = installed.locator('.camera-photo');
  const cars = installed.getByRole('radio');
  const shown = () => photo.locator('img').getAttribute('src');
  const reference = page.locator('.lkas-reference');
  assert.ok(await reference.evaluate(async image => {
    await image.decode();
    return image.getBoundingClientRect().bottom <= document.querySelector('.camera-photo').getBoundingClientRect().top;
  }));
  assert.ok(await installed.getByRole('radiogroup').isHidden());
  await clickText('See other examples');
  assert.ok(await cars.first().isChecked());
  assert.match(await shown(), /sonata\.webp$/);
  assert.equal(await cars.count(), 9);
  assert.equal(await photo.locator('.photo-marker').innerText(), 'Unplug this');

  const sources = new Set();
  for (const width of [320, 390, 694, 1100]) {
    await page.setViewportSize({ width, height: 844 });
    // The step trail fits on one line. Phones show a short label instead.
    assert.equal(new Set(await page.locator('.breadcrumb-item').evaluateAll(steps => steps.map(el => el.offsetTop))).size, 1);
    assert.ok(await cars.evaluateAll(items => items.every(item => item.scrollWidth <= item.clientWidth)));
    for (const car of await cars.all()) {
      await car.click();
      // Both manual images have a small border outside the centered 4:3 frame.
      assert.ok(await photo.locator('img').evaluate(async image => {
        await image.decode();
        if (image.src.endsWith('/elantra.jpg')) return image.naturalWidth === 542 && image.naturalHeight === 411;
        if (image.src.endsWith('/ioniq5.jpg')) return image.naturalWidth === 320 && image.naturalHeight === 245;
        return image.naturalWidth * 3 === image.naturalHeight * 4;
      }));
      sources.add(await shown());
      const alt = await photo.locator('img').getAttribute('alt');
      assert.ok(alt.startsWith(await car.getAttribute('aria-label')));
      assert.ok((await photo.getAttribute('aria-label')).includes(alt));
      // Some cars also have a dash cam in a silver box. The marker must point at the camera.
      const dashCam = alt.includes('dash cam');
      assert.deepEqual(await namedBoxes(photo), dashCam ? ['LKAS camera', 'Dash cam'] : ['LKAS camera']);
      await checkMarkers(photo);
      assert.match(await installed.locator('figcaption a').getAttribute('href'), /^https:/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await photo.click();
      const enlarged = page.getByRole('dialog');
      assert.equal(await enlarged.locator('img').getAttribute('src'), await shown());
      assert.equal(await enlarged.locator('.photo-marker').count(), await photo.locator('.photo-marker').count());
      if (alt.includes('G80')) {
        assert.deepEqual(await enlarged.locator('.camera-tag').allTextContents(), ['LKAS camera', 'Dash cam', 'Mirror', 'Rain sensor']);
      }
      await checkMarkers(enlarged);
      await page.keyboard.press('Escape');
      await page.locator('dialog').waitFor({ state: 'detached' });
      assert.ok(await photo.evaluate(el => el === document.activeElement));
    }
  }
  assert.equal(sources.size, await cars.count());
  assert.ok(sources.has('/images/setup/installed/ioniq5.jpg'));

  // Hiding the markers applies to every photo, including the enlarged one.
  await installed.getByRole('button', { name: 'Hide markers' }).click();
  await cars.first().click();
  assert.equal(await page.locator('.photo-marker, .camera-tag').count(), 0);
  await photo.click();
  assert.equal(await page.getByRole('dialog').locator('.photo-marker, .camera-tag').count(), 0);
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  await installed.getByRole('button', { name: 'Show markers' }).click();
  assert.ok(await photo.locator('.photo-marker').isVisible());
  await page.setViewportSize({ width: 390, height: 800 });
  await cars.nth(1).click();
}

async function start() {
  await page.goto('https://finder.test/');
  await page.waitForSelector('astro-island:not([ssr])');
  await page.getByText('Get Started').click();
  assert.ok(await headingFocused('Before you begin'));
  await page.getByRole('checkbox').check();
  await page.getByText('Continue').click();
  await next.click();
  await next.click();
}

// Compare the SVG, WebGL and fallback pixels against the original wiring diagrams. Reading
// each image independently catches mirrored assets and stale renders.
async function checkPositions(img, letter, side) {
  const { expected, actual } = await img.evaluate(async (render, { letter, side }) => {
    const original = new Image();
    original.src = '/images/connectors/wiring/hyundai-' + letter.toLowerCase() + '.png';
    await Promise.all([original.decode(), render.decode?.()]);
    const populated = 0x00ff00;
    const optional = [199, 255, 199];
    function colorAt(rgba, k) {
      if (rgba[k + 3] !== 255) return 0;
      const rgb = (rgba[k] << 16) | (rgba[k + 1] << 8) | rgba[k + 2];
      if (rgb === populated) return 1;
      if (rgb === 0xffffff) return 3;
      // Allow mild antialiasing adjacent to the printed question mark.
      return Math.abs(rgba[k] - optional[0]) <= 4 &&
        Math.abs(rgba[k + 1] - optional[1]) <= 4 &&
        Math.abs(rgba[k + 2] - optional[2]) <= 4 ? 2 : 0;
    }
    const states = ['', 'populated', 'optional', 'empty'];
    function readPixels(image) {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth ?? image.width;
      canvas.height = image.naturalHeight ?? image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height);
    }

    // Sample the cap, right-hand curve and dot. The opposite side of the
    // hook must stay open when the connector is turned around.
    function checkMark({ data, width }, x, y, size) {
      function light(dx, dy) {
        const center = Math.round(y + dy * size) * width + Math.round(x + dx * size);
        for (let row = -1; row <= 1; row++) {
          for (let col = -1; col <= 1; col++) {
            const k = (center + row * width + col) * 4;
            if (data[k + 3] === 255 && Math.min(data[k], data[k + 1], data[k + 2]) > 225) return true;
          }
        }
        return false;
      }
      if (!light(0, -0.34) || !light(0.17, -0.09) || light(-0.17, -0.09) || !light(0, 0.3)) {
        throw new Error(`${letter} has a missing or reversed question mark at ${x}, ${y}`);
      }
    }

    // Find the contiguous, opaque fills instead of assuming a fixed grid.
    // Under perspective both the row slopes and the column pitches change.
    function renderedCells(pixels) {
      const { width, height, data: rgba } = pixels;
      const mask = new Uint8Array(width * height);
      for (let p = 0; p < mask.length; p++) {
        mask[p] = colorAt(rgba, p * 4);
      }

      const fills = mask.slice();
      const cells = [];
      for (let p = 0; p < mask.length; p++) {
        const color = mask[p];
        if (!color) continue;
        const queue = [p];
        mask[p] = 0;
        let x = 0, y = 0;
        for (const index of queue) {
          x += index % width;
          y += Math.floor(index / width);
          for (const adjacent of [index - 1, index + 1, index - width, index + width]) {
            if (mask[adjacent] === color) {
              mask[adjacent] = 0;
              queue.push(adjacent);
            }
          }
        }
        // Ignore isolated anti-aliasing pixels. A filled cell must cover
        // its center and all four quadrants, including the smaller far end.
        if (queue.length < 500) continue;
        x = Math.round(x / queue.length);
        y = Math.round(y / queue.length);
        if (color === 2) {
          checkMark(pixels, x, y, render instanceof HTMLCanvasElement ? (side ? 34 : 49) : (side ? 40 : 60));
        } else {
          for (const [dx, dy] of [[0, 0], [-10, -10], [10, -10], [-10, 10], [10, 10]]) {
            if (fills[(y + dy) * width + x + dx] !== color) {
              throw new Error(`${letter} has an incomplete fill near ${x}, ${y}`);
            }
          }
        }
        cells.push({ x, y, state: states[color] });
      }
      return cells.sort((a, b) => a.y - b.y);
    }

    const diagram = readPixels(original);
    const flat = render instanceof SVGSVGElement;
    const cells = flat ? await diagramCells(render) : renderedCells(readPixels(render));

    // Rasterize the actual SVG at a fixed scale to check the fills and symbol
    // independently of the device's pixel ratio and the width of the card.
    async function diagramCells(svg) {
      const scale = 6;
      const box = svg.viewBox.baseVal;
      const copy = svg.cloneNode(true);
      copy.setAttribute('width', box.width * scale);
      copy.setAttribute('height', box.height * scale);
      const image = new Image();
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
      await image.decode();
      const pixels = readPixels(image);
      const { width, height, data } = pixels;
      for (const corner of [0, width - 1, width * (height - 1), width * height - 1]) {
        if (data[4 * corner + 3]) throw new Error(letter + ' has a background');
      }
      const cells = Array.from(svg.querySelectorAll('rect'), rect => {
        const bounds = rect.getBBox();
        const x = Math.round((bounds.x + bounds.width / 2 - box.x) * scale);
        const y = Math.round((bounds.y + bounds.height / 2 - box.y) * scale);
        const color = colorAt(data, 4 * (y * width + x - Math.round(bounds.width * scale * 0.28)));
        if (color === 2) checkMark(pixels, x, y, (bounds.width - 1.7) * scale);
        return { x, y, state: states[color] };
      });
      if (cells.length !== 12) throw new Error(letter + ' must have twelve openings');
      return cells.sort((a, b) => a.y - b.y);
    }
    const wide = 'BCDEFGHI'.includes(letter);
    const [start, pitch, top, bottom] = (wide
      ? [[56, 57.6, 147, 201], [632, 57.7, 147, 201]]
      : letter === 'J'
        ? [[135, 48.5, 222, 291], [715, 48.4, 201, 270]]
        : [[137, 49.8, 192, 241], [728, 43.2, 187, 234]])[side];

    const expected = [], actual = [];
    const columns = wide ? 8 : 6;
    for (const [i, y] of [top, bottom].entries()) {
      for (let j = 0; j < columns; j++) {
        if (wide && i === 0 && j >= 2 && j <= 5) continue;
        const k = 4 * (y * diagram.width + Math.round(start + pitch * j));
        const [r, g, b] = diagram.data.subarray(k, k + 3);
        expected.push(g - Math.max(r, b) < 20 ? 'empty' : r > 100 ? 'optional' : 'populated');
      }
      const row = cells.splice(0, i === 0 ? 12 - columns : columns).sort((a, b) => a.x - b.x);
      if (row.length < 4 || (!flat && row.at(-1).y - row[0].y < 20)) {
        throw new Error(`${letter} row ${i + 1} is incomplete or missing its tilt`);
      }
      actual.push(...row.map(cell => cell.state));
    }
    if (cells.length) throw new Error(`${letter} has extra filled cells`);
    return { actual, expected };
  }, { letter, side });
  assert.deepEqual(actual, expected, letter + (side ? ' plug side' : ' wire side'));
  return expected;
}

async function checkDiagrams(card, letter) {
  const sides = card.locator('.diagram-pair > span');
  assert.deepEqual(await sides.allTextContents(), ['Wire side', 'Plug side']);
  for (const side of [0, 1]) {
    const drawing = sides.nth(side).locator('svg.wire-diagram');
    await checkPositions(drawing, letter, side);
  }
}

async function checkResult(letter) {
  assert.ok(await page.locator('.vehicle-check .vehicle-list a').first().isVisible());
  const result = page.locator('.result-card');
  const model = result.locator(surface);
  await model.waitFor();
  await result.getByRole('button', { name: 'Wire side' }).click();
  await checkPositions(model, letter, 0);
  await result.getByRole('button', { name: 'Plug side' }).click();
  await checkPositions(model, letter, 1);
  await result.getByRole('button', { name: 'Diagrams' }).click();
  await checkDiagrams(result, letter);
  assert.equal(await page.locator('.result-card .optional').count(), Number('CDFH'.includes(letter)));
}

async function checkSwapGuide(heading) {
  const guide = page.locator('.swap-guide');
  assert.equal(await guide.count(), 1);
  const video = guide.locator('video');
  await video.waitFor();
  assert.match(await guide.innerText(), /Unplug the comma adapter/);
  assert.match(await guide.innerText(), /Never modify the car’s factory wiring/);
  assert.equal(await guide.locator('h3').innerText(), heading);
  const thread = page.locator('.step-hint').getByRole('link', { name: 'CAN pin swap', exact: true });
  assert.ok(await thread.isVisible());
  assert.match(await thread.getAttribute('href'), /^https:\/\/community\.sunnypilot\.ai\/t\/.*\/2276$/);
  assert.equal(await thread.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await thread.evaluate(a => a.getClientRects().length), 1);
  assert.equal(await guide.getByRole('link').count(), 0);
  assert.ok((await guide.locator('h3').boundingBox()).y < (await guide.locator('p').boundingBox()).y);
  assert.match(await video.getAttribute('src'), /^https:\/\/cdn-community\.sunnypilot\.ai\/.*\.mp4$/);
  assert.ok(await video.evaluate(v => v.muted && v.controls && v.playsInline && !v.autoplay && v.preload === 'none'));
  await video.dispatchEvent('error');
  await guide.getByText(/Video unavailable/).waitFor();
  assert.equal(await video.count(), 0);
  assert.equal(await guide.getByRole('link').getAttribute('href'), await thread.getAttribute('href'));
  assert.ok(await thread.isVisible());
}

async function checkPurchase(letter) {
  const links = page.locator('.hf-content a[href*="/shop/"]');
  assert.equal(await links.count(), letter ? 3 : 0);
  for (const href of await links.evaluateAll(nodes => nodes.map(link => link.href))) {
    assert.equal(new URL(href).searchParams.get('harness'), 'Hyundai ' + letter);
  }
}

async function searchResult(term) {
  await page.getByRole('searchbox', { name: 'Find your car' }).fill(term);
  await page.locator('.vehicle-check [aria-busy="false"]').waitFor();
  return (await page.locator('.vehicle-check h3').first().innerText()).replaceAll('\u00a0', ' ').trim();
}

// Every result can check a car. The answer never changes what to buy.
async function checkVehicleSearch(letter, order = letter) {
  const search = page.getByRole('searchbox', { name: 'Find your car' });
  const example = (await search.getAttribute('placeholder')).replace('e.g. ', '');
  assert.equal(await searchResult(example), 'Listed under Hyundai ' + letter);
  assert.ok(await page.locator('.vehicle-check .vehicle-list a').first().isVisible());
  assert.ok(await page.locator('.vehicle-check > .list-date').isVisible());
  assert.equal(await searchResult('unlisted'), 'No match for “unlisted”');
  assert.ok(await page.locator('.vehicle-check').getByRole('link', { name: 'Ask the community' }).isVisible());
  await checkPurchase(order);
  await search.fill('');
  assert.ok(await page.getByText('Vehicle examples', { exact: true }).isVisible());
}

async function checkStandardResult(alternate) {
  assert.ok(await page.locator('.result-harness-name + .result-cta > .referral-tag:first-child + .result-buy-link').isVisible());
  const mission = page.locator('.referral-disclosure');
  assert.match((await mission.innerText()).replaceAll('\u00a0', ' '), /GPUs and RAM to train our own driving models/);
  assert.ok(await mission.evaluate(el => el.offsetHeight <= 2 * parseFloat(getComputedStyle(el).lineHeight) + 1));
  assert.equal(await page.locator('.swap-guide').count(), 0);
  const swap = page.locator('.result-disclaimer a');
  assert.equal(await swap.count(), Number(Boolean(alternate)));
  if (alternate) {
    assert.equal(await swap.innerText(), 'CAN pin swap');
    assert.match(await swap.getAttribute('href'), /\/2276$/);
    assert.ok((await page.locator('.result-disclaimer').innerText()).replaceAll('\u00a0', ' ').includes('Hyundai ' + alternate));
  }
}

// No HDA2 car is listed with O wiring. Suggest the swap and ask for a report.
async function checkUnlistedHDA2(advice) {
  const hint = page.locator('.step-hint').filter({ hasText: 'No HDA2 car is listed with this wire pattern.' });
  assert.match((await hint.innerText()).replaceAll('\u00a0', ' '), advice);
  const report = new URL(await hint.getByRole('link', { name: 'report your car on the forum' }).getAttribute('href'));
  assert.equal(report.origin + report.pathname, 'https://community.sunnypilot.ai/new-topic');
  assert.equal(report.searchParams.get('category_id'), '11');
  assert.equal(report.searchParams.get('title'), 'HDA2 car with a Hyundai O plug');
  assert.match(report.searchParams.get('body'), /^Model and year:\nTrim:\n[^]*Did Hyundai O need a CAN pin swap\?$/);
  await checkSwapGuide('For reference, here’s what a pin swap looks like');
}

async function checkUncertain(letter, variant) {
  const help = page.getByRole('heading', { name: 'How can I check?' });
  assert.ok(await help.isVisible());
  assert.ok(await page.getByText('Highway Lane Change Assist', { exact: true }).isVisible());
  assert.ok(await page.getByText('Sold without HDA2 outside the US?', { exact: true }).isVisible());
  // A newly published openDBC entry should appear without rebuilding the site.
  const feed = 'https://raw.githubusercontent.com/sunnypilot/opendbc/master/opendbc/car/hyundai/values.py';
  if (letter === 'K') {
    const rows = Array.from({ length: 101 }, (_, i) =>
      '    HyundaiCarDocs("Kia New Model ' + i + ' 2029", car_parts=CarParts.common([CarHarness.hyundai_k])),');
    for (const letter of 'abcdefghijklmnopqr') {
      rows.push('    HyundaiCarDocs("Kia Test ' + letter + ' 2020", car_parts=CarParts.common([CarHarness.hyundai_' + letter + '])),');
    }
    await page.route(feed, route => route.fulfill({
      headers: { 'access-control-allow-origin': '*' }, body: rows.join('\n'),
    }));
  }
  const unsure = option(/^Not sure/);
  assert.equal(await page.getByRole('radio').count(), 3);
  await option(/^No\b/).click();
  await page.keyboard.press('ArrowRight');
  assert.ok(await unsure.isChecked());
  assert.ok(await next.isEnabled());
  await next.click();
  const comparison = page.locator('.hda-comparison');
  const choices = comparison.locator('.harness-card');
  if (letter === 'K') {
    await choices.first().locator('.vehicle-more').filter({ hasText: /Show all 1\d\d examples/ }).waitFor();
    await page.unroute(feed);
    assert.equal(await choices.first().locator('li').count(), 3);
    await choices.first().locator('.vehicle-more').click();
    assert.ok(await choices.first().getByText('Kia New Model 100', { exact: true }).isVisible());
    await choices.first().locator('.vehicle-more').click();
    assert.equal(await choices.first().locator('li').count(), 3);
    assert.ok(await choices.last().getByText('Hyundai IONIQ 5', { exact: true }).isVisible());
  }
  const letters = [letter, variant].filter(Boolean);
  assert.deepEqual(await choices.locator('h3').allTextContents(), letters.map(id => 'Hyundai ' + id));
  assert.equal(await page.locator('.result-harness-name').count(), 0);
  await checkPurchase(letter);
  // The buy button comes last, so people read the comparison first.
  assert.ok(await page.locator('.result-card + .result-cta:last-child').isVisible());
  const oneAdapter = 'MNO'.includes(letter);
  for (const choice of await choices.all()) {
    assert.ok(await choice.locator('.vehicle-list a[href^="https://"]').count());
  }
  if (!variant) {
    assert.equal((await comparison.locator('h2').innerText()).replaceAll('\u00a0', ' '), 'We’d lean toward Hyundai O');
    await checkUnlistedHDA2(/If yours has HDA2, it may need a CAN pin swap, so please report your car on the forum\.$/);
  } else {
    assert.equal(await comparison.locator('.preferred h3').innerText(), 'Hyundai ' + letter);
    const title = (await comparison.locator('h2').innerText()).replaceAll('\u00a0', ' ');
    const hint = (await comparison.locator('.step-hint').innerText()).replaceAll('\u00a0', ' ');
    assert.ok(hint.includes('Hyundai ' + variant));
    if ('ST'.includes(variant)) {
      assert.equal(title, 'Buy Hyundai ' + letter + ' for either layout');
      assert.match(hint, /isn’t sold by comma/);
      assert.ok(hint.includes('only need a CAN pin swap if your car uses ' + variant + ' wiring'));
    } else {
      assert.equal(title, 'We’d lean toward Hyundai ' + letter);
      assert.match(hint, /comfortable with a little DIY/);
      assert.ok(hint.includes('convert Hyundai ' + letter + ' to Hyundai ' + variant + ' with a reversible CAN pin swap'));
    }
    if (letter === 'K') await page.setViewportSize({ width: 320, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await checkSwapGuide('For reference, here’s what a pin swap looks like');
    if (letter === 'K') await page.setViewportSize({ width: 1100, height: 900 });
  }
  const search = comparison.getByRole('searchbox', { name: 'Find your car' });
  async function filterVehicles(term) {
    await search.fill(term);
    await comparison.locator('.search-advice[aria-busy="false"]').waitFor();
  }
  assert.ok(await search.isVisible());
  assert.match(await search.getAttribute('placeholder'), /^e\.g\. 20\d\d /);
  const adviceBox = await comparison.locator('.search-advice').boundingBox();
  const searchBox = await search.boundingBox();
  assert.ok(searchBox.y + searchBox.height < adviceBox.y);
  assert.ok(adviceBox.y + adviceBox.height < (await choices.first().boundingBox()).y);
  const match = { K: 'GV80', M: 'ioniq9', N: '2027 sportage hybrid', A: 'EV 9', O: 'Kona', L: '2024 G80' }[letter];
  if (letter === 'K') await page.setViewportSize({ width: 390, height: 844 });
  const inputTop = () => search.evaluate(el => el.getBoundingClientRect().top - el.closest('.hda-comparison').getBoundingClientRect().top);
  const topBeforeSearch = await inputTop();
  await filterVehicles(match);
  assert.equal(await choices.count(), 1);
  assert.equal(await choices.locator('h3').innerText(), 'Hyundai ' + (variant ?? letter));
  const buyLetter = oneAdapter ? letter : variant;
  await checkPurchase(buyLetter);
  assert.equal(await comparison.locator('.swap-guide').count(), Number(!!variant && 'ST'.includes(variant)));
  if (variant) {
    assert.ok((await comparison.locator('h2').innerText()).replaceAll('\u00a0', ' ').includes('Hyundai ' + variant));
    assert.ok((await page.locator('.result-buy-link').innerText()).replaceAll('\u00a0', ' ').includes('Hyundai ' + buyLetter));
  }
  if (letter === 'K') {
    assert.ok(Math.abs(await inputTop() - topBeforeSearch) < 1);
    for (const term of ['2025 Genesis GV80', 'GV 80 genesus 2025', 'genesis 2025 gv80']) {
      await filterVehicles(term);
      assert.equal(await choices.count(), 1);
      assert.equal(await choices.locator('h3').innerText(), 'Hyundai Q');
      await checkPurchase('Q');
    }
    await filterVehicles('2023 Ioniq 5');
    assert.equal(await comparison.locator('h2').innerText(), 'Both layouts match');
    assert.ok(Math.abs(await inputTop() - topBeforeSearch) < 1);
    assert.match(await comparison.locator('.step-hint').innerText(), /converts to Q with a reversible CAN pin swap/);
    assert.equal(await choices.count(), 2);
    await checkPurchase('K');
    await filterVehicles('Kia New Model 100');
    assert.ok(await choices.getByText('Kia New Model 100', { exact: true }).isVisible());
    await checkPurchase('K');
    await page.setViewportSize({ width: 1100, height: 900 });
  }
  assert.match(await comparison.locator('.list-date').innerText(), /^Last updated \d\d\/\d\d\/20\d\d$/);
  if (letter === 'A') {
    for (const term of ['20 sonata', '2021 sonata', 'sonata limited 22']) {
      await filterVehicles(term);
      assert.deepEqual(await choices.locator('li').allInnerTexts().then(rows => rows.map(row => row.replace(/\s+/g, ' '))),
        ['2020–23 Hyundai Sonata', '2020–23 Hyundai Sonata Hybrid']);
      await checkPurchase('A');
    }
  } else {
    // The car belongs to another harness. Show which one, and don’t sell this one.
    await filterVehicles('20 sonata');
    assert.equal((await comparison.locator('h2').innerText()).replaceAll('\u00a0', ' '), 'That car is listed under Hyundai A');
    assert.equal(await choices.count(), 1);
    // A is the one harness that also comes in red.
    assert.deepEqual(await choices.locator('.housing').evaluateAll(list => list.map(img => img.src.split('/').pop())),
      letter === 'N' ? [] : ['compact-black-face.webp', 'compact-red-face.webp']);
    assert.ok(await comparison.locator('.list-date').isVisible());
    assert.ok(await page.getByRole('heading', { name: 'The plug you picked' }).isVisible());
    assert.ok(!(await comparison.innerText()).includes('lean toward'));
    await checkPurchase(null);
    for (const width of [320, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await choices.first().evaluate(card => [...card.querySelectorAll('.housing')].every(plug =>
        plug.getBoundingClientRect().right < card.getBoundingClientRect().right)));
    }
  }
  await filterVehicles('2015 palisade');
  assert.match(await comparison.locator('.search-advice').innerText(), /That year isn’t listed\. Try just the model\./);
  const missing = 'unlisted car';
  await filterVehicles(missing);
  assert.equal(await choices.count(), 0);
  assert.equal(await comparison.locator('h2').innerText(), 'No match for “' + missing + '”');
  const hint = (await comparison.locator('.search-advice').innerText()).replaceAll('\u00a0', ' ');
  assert.ok(hint.includes('We’d lean toward Hyundai ' + letter));
  assert.ok(hint.includes(variant ? 'converted to ' + variant + ' wiring' : 'If yours has HDA2, it may need a CAN pin swap, so please report your car on the forum.'));
  assert.match(await comparison.getByRole('link', { name: /sunnypilot forum/ }).getAttribute('href'), /^https:\/\/community\.sunnypilot\.ai\/c\/vehicle-talk\/hyundai-kia-genesis\//);
  assert.ok(await comparison.getByRole('button', { name: 'Check the wiring again' }).isVisible());
  assert.equal(await page.locator('.swap-guide').count(), 0);
  await checkPurchase(oneAdapter ? letter : null);
  await comparison.getByRole('button', { name: 'Clear vehicle search' }).click();
  assert.equal(await search.inputValue(), '');
  assert.ok(await search.evaluate(el => document.activeElement === el));
  assert.equal(await choices.count(), letters.length);
  await checkPurchase(letter);
  await page.getByRole('button', { name: 'Change HDA answer' }).click();
  assert.ok(await unsure.isChecked());
}

async function dragModel(model, degrees) {
  await model.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await model.boundingBox();
  await page.mouse.move(x + width * 0.2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * (0.2 + degrees / 280), y + height / 2, { steps: 3 });
  await page.mouse.up();
}

async function checkNotchDiagrams() {
  const drawings = page.locator('[role=radio] .notch-diagram');
  assert.equal(await drawings.count(), 10);
  await checkTransparent('.notch-diagram, .notch-reference');
  const silhouettes = await drawings.evaluateAll(nodes => nodes.map(svg => svg.querySelector('path').getAttribute('d')));
  assert.equal(new Set(silhouettes).size, 9); // Red has the black plug's keys.
  for (const drawing of await drawings.all()) {
    const pixels = await drawing.evaluate(async svg => {
      const canvas = document.createElement('canvas');
      canvas.width = 180;
      canvas.height = 110;
      const ctx = canvas.getContext('2d');
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await img.decode();
      ctx.drawImage(img, 0, 0, 180, 110);
      const sample = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
      return {
        corners: [[0, 0], [179, 0], [0, 109], [179, 109]].map(([x, y]) => sample(x, y)[3]),
        slots: Array.from(svg.querySelectorAll('rect'), rect => {
          const { x, y, width, height } = rect.getBBox();
          return sample(x + width / 2, y + height / 2);
        }),
      };
    });
    assert.deepEqual(pixels.corners, [0, 0, 0, 0]);
    assert.equal(pixels.slots.length, 12);
    for (const slot of pixels.slots) assert.deepEqual(slot, [255, 255, 255, 255]);
  }
}

// Hold model requests so even a fast local load exercises the pending layout.
async function nextWithSlowModels() {
  if (fallback) return next.click();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const hold = async route => { await gate; await route.fallback(); };
  await page.route('**/*.glb', hold);
  const viewer = page.locator('.plug-viewer').first();
  const bounds = () => viewer.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [x, y, width, height];
  });
  let before;
  try {
    await next.click();
    await page.locator('.plug-loading').first().waitFor();
    assert.equal(await page.locator('.notch-still, .wire-stage img').count(), 0);
    before = await bounds();
  } finally {
    release();
    await page.unroute('**/*.glb', hold);
  }
  await viewer.locator('canvas').waitFor();
  assert.deepEqual(await bounds(), before);
}

// The side each model faces, from the description of its picture.
const shownSides = models => models.locator('canvas').evaluateAll(list => list.map(el => el.getAttribute('aria-label').split(', ').pop()));

async function checkNotchRotation() {
  const models = page.locator('.notch-grid .plug-viewer:not(.plug-loading)');
  const preset = name => page.getByRole('button', { name, exact: true });
  assert.equal(await preset('Plug side').getAttribute('aria-pressed'), 'true');
  if (!fallback) {
    await models.nth(4).waitFor();
    await dragModel(models.first(), 90);
    assert.deepEqual(await shownSides(models), Array(5).fill('side view'));
    await dragModel(models.first(), 90);
    assert.deepEqual(await shownSides(models), Array(5).fill('Wire side'));
    assert.ok(await next.isDisabled());
  } else {
    await preset('Wire side').click();
    assert.ok(await page.locator('.notch-grid img').evaluateAll(list => list.length === 5 && list.every(img => img.src.endsWith('-back.webp'))));
  }
  await preset('Diagrams').click();
  assert.equal(await models.count(), 0);
  assert.equal(await page.locator('.notch-diagram').count(), 5);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await preset('Plug side').click();
}

async function checkRotation() {
  const models = page.locator('.plug-viewer:not(.plug-loading)');
  await models.first().waitFor();
  assert.equal(await models.count(), 2);
  await dragModel(models.last(), 107); // From the 17° preset to a side profile.
  await dragModel(models.last(), 73);
  assert.ok(await next.isDisabled(), 'Dragging must not choose a pattern');
  assert.equal(await page.getByRole('button', { name: 'Plug side', exact: true }).getAttribute('aria-pressed'), 'true');
  const wire = page.getByRole('button', { name: 'Wire side' });
  await wire.click();
  const before = await models.first().screenshot();
  await wire.press('ArrowRight');
  assert.ok(!before.equals(await models.first().screenshot()));
  await wire.click();
  await models.last().click();
  assert.equal(await page.locator('.wire-option').last().getAttribute('aria-checked'), 'true');
}

try {
  await page.setViewportSize({ width: 360, height: 800 });
  await start();
  await checkTransparent('.color-chip .housing, .nearby-grid .housing');
  const lookalikes = [
    ['Mirror', 'mirror plug', '2 rows of 5'],
    ['Rain / light sensor', 'rain sensor', '1 row of 3'],
    ['Defog sensor', 'defog sensor', '1 row of 6'],
  ];
  // Back undoes the detour, while Try again starts over at color.
  await clickText('Mirror');
  await page.locator('.nav-back').click();
  assert.ok(await option('White').isVisible());
  assert.ok(await next.isDisabled());
  await option('Black').click();
  await clickText('Rain / light sensor');
  await page.locator('.nav-back').click();
  assert.ok(await option('Black').isChecked());
  await next.click();
  await clickText('Single tab on the right');
  await page.locator('.nav-back').click();
  assert.ok(await page.getByText('Match the notch pattern', { exact: true }).isVisible());
  assert.equal(await page.locator('.notch-grid .lookalike strong').innerText(), 'Single tab on the right');
  assert.ok(await next.isDisabled());
  await clickText('Check another color');

  const visiblePlugs = () => page.locator('.nearby-grid button > span:last-child, .notch-grid .lookalike strong').allTextContents();
  const shapes = {
    Mirror: 'Tall center latch',
    'Rain / light sensor': 'Single tab on the right',
    'Defog sensor': 'Low profile with a center latch',
  };
  const allPlugs = lookalikes.map(([name]) => name);
  assert.deepEqual(await visiblePlugs(), allPlugs);
  for (const [color, expected] of [
    ['Blue', []], ['Gray', []], ['Red', []], ['Black', ['Rain / light sensor']],
    ['White', ['Mirror', 'Defog sensor']], [/Not sure/, allPlugs],
  ]) {
    await option(color).click();
    assert.deepEqual(await visiblePlugs(), expected);
    assert.equal(await page.locator('.nearby').count(), Number(expected.length > 0));
    await next.click();
    assert.deepEqual(await visiblePlugs(), expected.map(name => shapes[name]));
    if (color === 'Blue') {
      await clickText('Show all colors');
      assert.ok(await headingFocused('Match the notch pattern'));
      assert.deepEqual(await visiblePlugs(), Object.values(shapes));
      const nearby = page.locator('.notch-grid .lookalike');
      if (!fallback) {
        await nearby.locator('canvas').nth(2).waitFor();
        await checkTransparent('.lookalike canvas');
        await dragModel(nearby.locator('.plug-viewer').nth(1), 90);
        assert.deepEqual(await shownSides(page.locator('.notch-grid .plug-viewer')), Array(13).fill('side view'));
        assert.ok(await next.isDisabled());
        await dragModel(page.locator('.notch-grid .plug-viewer').first(), 90);
        assert.deepEqual(await shownSides(nearby), Array(3).fill('Wire side'));
      } else {
        await clickText('Wire side');
        assert.deepEqual(await nearby.locator('img').evaluateAll(images => images.map(img => img.src.split('/').pop())),
          ['mirror-back.webp', 'rain-back.webp', 'defog-back.webp']);
      }
      await clickText('Diagrams');
      assert.equal(await nearby.locator('canvas').count(), 0);
      assert.deepEqual(await nearby.locator('svg').evaluateAll(items => items.map(svg => svg.querySelectorAll('rect').length)), [10, 3, 6]);
    }
    await clickText('Check another color');
  }
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [name, device, pattern] of lookalikes) {
      await option(device === 'rain sensor' ? 'Black' : 'White').click();
      await clickText(name);
      assert.equal(await page.locator('.result-buy-link').count(), 0);
      assert.match(await page.locator('.breadcrumb-mobile').innerText(), /Camera plug/);
      const title = page.getByRole('heading', { name: 'Nope, that’s likely the ' + device });
      await title.waitFor();
      assert.ok(await title.evaluate(el => el === document.activeElement));
      assert.ok(await title.evaluate(el => el.offsetHeight <= 2 * parseFloat(getComputedStyle(el).lineHeight) + 1));
      assert.ok(await title.locator('.wrong-plug-icon[aria-hidden="true"]').isVisible());
      assert.equal(await page.locator('.plug-clue > span').innerText(), pattern);
      assert.equal(await page.locator('.lkas-reference').count(), 0);
      const unit = page.locator('.wrong-unit');
      assert.ok(await unit.locator('svg').isVisible());
      assert.equal(await unit.locator('img').getAttribute('src'), '/images/setup/installed/g80.webp');
      assert.ok(await unit.locator('img').evaluate(async (img, device) => {
        await img.decode();
        return img.alt.includes(device.split(' ')[0]);
      }, device));
      const hint = await page.locator('.step-subtitle').textContent();
      assert.equal(hint, 'Use the 12-hole plug on the LKAS camera unit (silver box).');
      assert.ok(await page.locator('.camera-photo').isVisible());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const retry = page.getByRole('button', { name: 'Try again', exact: true });
      assert.equal(await retry.count(), 2);
      assert.ok((await retry.first().boundingBox()).y < (await page.locator('.camera-photo').boundingBox()).y);
      if (width === 360) await retry.last().click();
      else await retry.first().press('Enter');
      assert.equal(await page.locator('.color-selector [aria-checked=true]').count(), 0);
      assert.equal(await retry.count(), 0);
      assert.ok(await next.isDisabled());
    }
  }

  await option('White').click();
  await nextWithSlowModels();
  await checkNotchRotation();
  await checkTransparent('.notch-grid .housing, .notch-grid canvas');
  await page.locator('.notch-grid button').first().click();
  await clickText('Find the LKAS unit');
  assert.ok(await page.getByText('Find the silver metal box').isVisible());
  await next.click();
  await option('White').click();
  await next.click();
  await clickText('Tall center latch');
  await page.locator('.plug-retry').click();
  assert.ok(await next.isDisabled());
  // Going back shows the silver box, not the plug that was just ruled out.
  await page.locator('.nav-back').click();
  assert.ok(await page.getByText('Find the silver metal box').isVisible());
  assert.ok(await page.locator('.plug-clue').isHidden());
  await page.locator('.nav-back').click();
  assert.doesNotMatch(await page.locator('.step-content').innerText(), /silver/i);
  assert.equal(await page.locator('.instructional-images figcaption').count(), 4);
  assert.match(await page.locator('.zoomable img').last().getAttribute('src'), /trim-remove-2\.jpg$/);
  await page.locator('.zoomable').first().press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  await next.click();
  await checkCameraPhotos();
  await next.click();
  assert.ok(await page.getByRole('heading', { name: 'What color is the plug from the LKAS unit?' }).isVisible());
  assert.ok(await next.isDisabled());

  // Rejection clears the answer and every dependent answer, even on mobile.
  await page.emulateMedia({ forcedColors: 'active' });
  await chooseFirstWithKeyboard();
  assert.equal(await option('White').evaluate(el => getComputedStyle(el).borderStyle), 'dashed');
  await next.click();
  const compact = page.locator('.notch-grid button').first();
  await chooseFirstWithKeyboard();
  await next.click();
  const wiring = page.locator('.wire-option');
  await chooseFirstWithKeyboard();
  await next.click();
  await chooseFirstWithKeyboard();
  await page.emulateMedia({ forcedColors: 'none' });
  await next.click();
  assert.equal(await page.locator('.result-harness-name').innerText(), 'Hyundai Q');
  await page.locator('.nav-back').click();
  assert.ok(await option(/^Yes\b/).isChecked());
  await page.locator('.nav-back').click();
  assert.ok(await wiring.first().isChecked());
  await wiring.last().click();
  await next.click();
  assert.ok(await next.isDisabled());
  await option(/^Yes\b/).click();
  await next.click();
  assert.equal(await page.locator('.result-harness-name').innerText(), 'Buy Hyundai O');
  assert.ok(await page.locator('.result-disclaimer + .result-cta:last-child').isVisible());
  await checkPurchase('O');
  await checkUnlistedHDA2(/Yours may need a CAN pin swap\. Please report your car on the forum\.$/);
  // The listed Kona has no HDA2, so question that answer.
  assert.equal(await searchResult('2022 kona'), 'Listed under Hyundai O');
  assert.ok(await page.getByText('It’s listed with HDA1 or no HDA.').isVisible());
  assert.equal(await page.getByRole('button', { name: 'Change HDA answer' }).count(), 1);
  assert.equal(await searchResult('2022 ioniq 5'), 'That car is listed under other harnesses');
  assert.equal(await page.getByRole('button', { name: 'Check the wiring again' }).count(), 1);
  await checkPurchase('O');
  await page.getByRole('searchbox').fill('');
  await clickText('Check the wiring again');
  assert.equal(await page.locator('.wire-option[aria-checked=true]').count(), 0);
  await wiring.last().click();
  await next.click();
  assert.ok(await next.isDisabled());
  await option(/^No\b/).click();
  await next.click();
  assert.equal(await page.locator('.result-harness-name').innerText(), 'Hyundai O');
  await page.locator('.nav-back').click();
  await page.locator('.nav-back').click();
  await clickText('Try another plug shape');
  await clickText('Low profile with a center latch');
  await clickText('See other examples');
  assert.ok(await page.locator('.camera-cars').getByRole('radio').nth(1).isChecked());
  assert.equal(await page.locator('.result-buy-link').count(), 0);
  await page.locator('.plug-retry').click();
  assert.ok(await next.isDisabled());
  await option('White').click();
  await next.click();
  assert.ok(await next.isDisabled());
  await compact.click();
  await next.click();
  assert.ok(await next.isDisabled());
  await wiring.first().click();
  await clickText('Try another plug shape');
  assert.equal(await page.locator('.notch-grid button').count(), 5);
  assert.ok(await next.isDisabled());
  await compact.click();
  await clickText('Show all colors');
  assert.equal(await page.locator('.notch-grid button').count(), 13);
  assert.ok(await next.isDisabled());
  await compact.click();
  await next.click();
  await clickText('Try another plug shape');
  await clickText('Single tab on the right');
  assert.ok(await page.locator('.plug-clue').isVisible());
  await page.locator('.plug-retry').click();
  await option('Black').click();
  await next.click();
  await clickText('Check another color');
  assert.ok(await next.isDisabled());

  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('.nav-back').click();
  for (const width of [640, 641, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    await next.click();
    await option('White').click();
    await next.click();
    assert.ok(await page.locator('.notch-grid .lookalike').first().isVisible());
    await page.locator('.nav-back').click();
    await page.locator('.nav-back').click();
    assert.ok(await page.getByRole('heading', { name: 'Find the silver metal box' }).isVisible());
    assert.equal(await page.locator('.camera-cars [role=radiogroup]').isVisible(), width > 640);
  }
  await next.click();
  await option(/Not sure/).click();
  await next.click();
  const groups = page.locator('.notch-grid [role=radio]');
  assert.equal(await groups.count(), 10);
  await checkNotchDiagrams();
  const variants = { M: 'S', A: 'R', N: 'T', K: 'Q', L: 'P' };
  const results = [];
  for (const group of await groups.all()) {
    if (await group.locator('.notch-diagram[fill="#c23a46"]').count()) continue; // Checked with the red path below.
    await group.click();
    await next.click();
    const cards = page.locator('.wire-option, .wire-confirm');
    const single = await cards.count() === 1;
    const hasOptional = (await cards.locator('.wire-count strong').allInnerTexts()).some(text => text.includes(' or '));
    const hint = page.locator(':is(.wire-grid, .wire-confirm) + .wire-hint:has(+ .help-actions)');
    assert.equal(await hint.innerText(), hasOptional ? 'It’s OK if the slot marked “?” is empty.'
      : (single ? '' : 'Pick the closest match. ') + 'It’s OK if one wire is missing.');
    const confirm = page.getByRole('button', { name: 'It matches', exact: true });
    if (single) {
      assert.ok(await confirm.isEnabled());
      assert.equal(await page.getByRole('radio').count(), 0);
      const forum = page.getByRole('link', { name: 'Ask the community', exact: true });
      assert.ok(await forum.isVisible());
      assert.match(await forum.getAttribute('href'), /^https:\/\/community\.sunnypilot\.ai\//);
      await checkPurchase(null);
      await clickText('Try another plug shape');
      assert.ok(await next.isDisabled());
      await group.click();
      await next.click();
    } else {
      assert.ok(await next.isDisabled());
    }
    for (const card of await cards.all()) {
      const img = card.locator(surface);
      const letter = (await img.getAttribute(fallback ? 'alt' : 'aria-label')).split(' ')[1];
      assert.equal(single, 'MLJ'.includes(letter));
      const expected = await checkPositions(img, letter, 0);
      const count = expected.filter(state => state === 'populated').length;
      const total = expected.includes('optional') ? count + ' or ' + (count + 1) : String(count);
      assert.equal(await card.locator('.wire-count strong').innerText(), total + ' wires');
      if (!single) await card.click();
      const active = single ? '.wire-confirm' : '.wire-option.selected';
      await checkTransparent(active + ' .wire-stage, ' + active + ' ' + surface);
      await page.getByRole('button', { name: 'Plug side', exact: true }).click();
      await checkPositions(img, letter, 1);
      await page.getByRole('button', { name: 'Diagrams', exact: true }).click();
      await checkTransparent(active + ' .diagram-pair, ' + active + ' .wire-diagram');
      await checkDiagrams(card, letter);
      await page.getByRole('button', { name: 'Wire side', exact: true }).click();
      if (!single) assert.equal(await card.getAttribute('aria-checked'), 'true');
      await (single ? confirm : next).click();
      if ('AKLMNO'.includes(letter)) {
        await checkUncertain(letter, variants[letter]);
        await option(/^No\b/).click();
        await next.click();
      } else {
        assert.ok(await page.getByText('HDA Level', { exact: true }).isHidden());
        assert.match(await page.locator('.breadcrumb-mobile').textContent(), /Step 6 of 6/);
      }
      assert.equal(await page.locator('.result-harness-name').innerText(), 'Hyundai ' + letter);
      await checkStandardResult(variants[letter]);
      await checkPurchase(letter);
      await checkVehicleSearch(letter);
      await checkTransparent('.result-card .wire-stage');
      await checkResult(letter);
      if ('KLM'.includes(letter)) {
        const source = page.getByRole('link', { name: 'View source for this market note' });
        assert.ok(await source.locator('svg').isVisible());
        assert.equal(await source.textContent(), '');
        assert.match(await source.getAttribute('href'), /^https:\/\/github\.com\//);
      }
      assert.ok(await page.getByRole('link', { name: 'Wiring diagram (PDF)' }).isVisible());
      results.push(letter);
      if (letter in variants) {
        await clickText('Change HDA answer');
        await option(/^Yes\b/).click();
        await next.click();
        const variant = variants[letter];
        const order = 'ST'.includes(variant) ? letter : variant;
        assert.equal(await page.locator('.result-harness-name').innerText(), ('ST'.includes(variant) ? 'Buy ' : '') + 'Hyundai ' + order);
        await checkPurchase(order);
        await checkVehicleSearch(variant, order);
        await checkResult(order);
        assert.equal(await page.locator('.market-source').count(), 0);
        if ('ST'.includes(variant)) {
          const hint = await page.locator('.result-harness-name + .step-hint').innerText();
          assert.ok(hint.replaceAll('\u00a0', ' ').includes('You need Hyundai ' + variant + ', but comma doesn’t sell it. Convert Hyundai ' + order + ' with a CAN pin swap'));
          assert.ok(await page.locator('.result-disclaimer + .result-cta:last-child').isVisible());
          await checkSwapGuide('Converting ' + order + ' to ' + variant + ' wiring');
        } else {
          await checkStandardResult(letter);
        }
        results.push(variant);
      }
      await page.locator('.nav-back').click();
      if ('AKLMNO'.includes(letter)) {
        assert.ok(await page.locator('.hda-step').isVisible());
        await page.locator('.nav-back').click();
        if (single) {
          await clickText('Try another plug shape');
          await group.click();
          await next.click();
          await confirm.click();
          assert.ok(await next.isDisabled(), 'Rejecting a pattern must clear the earlier HDA answer');
          await page.locator('.nav-back').click();
        }
      }
      assert.ok(await page.locator('.wiring-step').isVisible());
    }
    await page.getByText('Notch Pattern', { exact: true }).click();
  }
  assert.equal(results.sort().join(''), 'ABCDEFGHIJKLMNOPQRST');

  // A search that points to another harness leads back to the right plug.
  await start();
  async function searchFrom(color, term, wires) {
    await option(color).click();
    await next.click();
    await page.locator('.notch-grid [role=radio]').first().click();
    await next.click();
    await page.locator('.wire-grid [role=radio]').nth(wires).click();
    await next.click();
    await option(/^Not sure/).click();
    await next.click();
    await page.getByRole('searchbox').fill(term);
    await page.locator('.search-advice[aria-busy="false"]').waitFor();
    return (await page.locator('.search-advice h2').innerText()).replaceAll('\u00a0', ' ');
  }
  assert.equal(await searchFrom('White', '20 sonata', 0), 'That car is listed under Hyundai A');
  await page.getByRole('button', { name: 'Check the plug again' }).click();
  await page.getByRole('heading', { name: /What color is the plug/ }).waitFor();
  assert.equal(await page.getByRole('radio', { checked: true }).count(), 0);
  assert.equal(await searchFrom('Black', '20 sonata', 1), 'That car is listed under Hyundai A');
  await page.getByRole('button', { name: 'Check the wiring again' }).click();
  await page.locator('.wire-grid [role=radio]').first().click();
  await next.click();
  await option(/^Not sure/).click();
  await next.click();
  await page.getByRole('searchbox').fill('20 sonata');
  await page.getByRole('heading', { name: /lean toward Hyundai.A/ }).waitFor();
  await page.locator('.harness-card').getByText('Hyundai Sonata', { exact: true }).waitFor();
  await checkPurchase('A');
  // With several harnesses, one on another plug means checking the plug first.
  await page.getByRole('searchbox').fill('elantra');
  await page.getByText('Add the year to narrow it down.').waitFor();
  assert.ok(await page.getByRole('button', { name: 'Check the plug again' }).isVisible());

  // Confirmed results offer the same search. It points back to the answer that doesn’t fit the car.
  await start();
  await option('White').click();
  await next.click();
  await page.locator('.notch-grid [role=radio]').first().click();
  await next.click();
  await page.locator('.wire-grid [role=radio]').first().click();
  await next.click();
  await option(/^No\b/).click();
  await next.click();
  assert.equal(await searchResult('2023 ioniq 5'), 'Listed under Hyundai K');
  await page.getByText('Some versions use Hyundai Q.').waitFor();
  assert.equal(await searchResult('2022 elantra'), 'Listed under Hyundai K');
  assert.equal(await page.getByText(/^Some versions/).count(), 0);
  // A make alone filters the list without a verdict.
  await page.getByRole('searchbox').fill('kia');
  await page.getByText('Add the model to check your car.').waitFor();
  assert.equal(await page.locator('.vehicle-check h3').count(), 0);
  // A regional exception agrees with the note above the search.
  assert.equal(await searchResult('2023 ioniq 5 europe'), 'That car is listed under Hyundai Q');
  assert.equal(await page.getByText('It’s listed with HDA2.').count(), 0);
  // A long list for another harness stays in one column.
  await searchResult('tucson');
  await page.locator('.vehicle-more').first().click();
  assert.equal(await page.locator('.harness-card .vehicle-list').first().evaluate(el => getComputedStyle(el).display), 'block');
  assert.equal(await searchResult('2022 ioniq 5 hda2'), 'That car is listed under Hyundai Q');
  assert.equal(await searchResult('2025 gv80'), 'That car is listed under Hyundai Q');
  await page.getByText('It’s listed with HDA2.').waitFor();
  await checkPurchase('K');
  await clickText('Change HDA answer');
  await option(/^Yes\b/).click();
  await next.click();
  assert.equal(await searchResult('2025 gv80'), 'Listed under Hyundai Q');
  assert.equal(await searchResult('2022 elantra'), 'That car is listed under Hyundai K');
  await page.getByText('It’s listed with HDA1 or no HDA.').waitFor();
  assert.equal(await searchResult('20 sonata'), 'That car is listed under Hyundai A');
  await checkPurchase('Q');
  assert.ok(await page.getByText('The plug you picked').isVisible());
  assert.equal(await page.getByText('Change HDA answer').count(), 0);
  await page.getByRole('button', { name: 'Check the plug again' }).click();
  await page.getByRole('heading', { name: /What color is the plug/ }).waitFor();
  assert.equal(await page.getByRole('radio', { checked: true }).count(), 0);

  // A red plug has the black plug's keys and A wiring, and stays red through to the result.
  const looksRed = model => model.evaluate(async el => {
    await el.decode?.();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 100;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(el, 0, 0, 100, 100);
    const { data } = ctx.getImageData(0, 0, 100, 100);
    let red = 0, opaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      // The fixed renders are very slightly translucent.
      if (data[i + 3] < 250) continue;
      opaque++;
      if (data[i] > 1.8 * Math.max(data[i + 1], data[i + 2])) red++;
    }
    return red > opaque / 3;
  });
  await start();
  await option('Red').click();
  await next.click();
  const shape = page.locator('.notch-grid [role=radio]');
  const outline = () => shape.filter({ hasText: 'Two wide outer notches' }).locator('.notch-diagram path').first().getAttribute('d');
  const redOutline = await outline();
  assert.equal(await shape.count(), 1);
  assert.ok(await looksRed(shape.locator(fallback ? '.housing' : 'canvas')));
  await shape.click();
  await next.click();
  assert.equal(await page.locator('.wire-option').count(), 0);
  await checkPositions(page.locator('.wire-confirm ' + surface), 'A', 0);
  // Red has one shape, so trying another one opens every color.
  await clickText('Try another plug shape');
  assert.equal(await page.locator('.notch-grid button').count(), 13);
  assert.equal(await outline(), redOutline);
  // Red is one of them, and leads to the same place as choosing it by color.
  await shape.filter({ hasText: 'Two wide outer notches' }).last().click();
  assert.equal(await page.locator('.notch-grid [aria-checked=true]').count(), 1);
  await next.click();
  assert.ok(await looksRed(page.locator('.wire-confirm ' + surface)));
  await page.locator('.nav-back').click();
  assert.ok(await shape.filter({ hasText: 'Two wide outer notches' }).last().isChecked());
  await clickText('Check another color');
  await option('Red').click();
  await next.click();
  await shape.click();
  await next.click();
  await page.getByRole('button', { name: 'It matches', exact: true }).click();
  await option(/^No\b/).click();
  await next.click();
  assert.equal(await page.locator('.result-harness-name').innerText(), 'Hyundai A');
  assert.ok(await looksRed(page.locator('.result-card ' + surface)));
  await checkResult('A');
  await checkPurchase('A');
  // A car listed under N or T has a wire pattern that red doesn’t offer, so show every pattern.
  assert.equal(await searchResult('2024 tucson'), 'That car is listed under Hyundai N');
  await clickText('Check the wiring again');
  assert.equal(await page.locator('.wire-option').count(), 2);
  await page.locator('.wire-option').first().click();
  await next.click();

  // The current lists can drop every car a harness has, like R’s. Its result still works.
  const { updated, ...saved } = JSON.parse(await readFile('src/data/opendbc-vehicles.json', 'utf8'));
  const withoutR = Object.values(saved).flat().filter(([, letter]) => letter !== 'R').map(([name, letter]) =>
    `HyundaiCarDocs("${name}", car_parts=CarParts.common([CarHarness.hyundai_${letter.toLowerCase()}])),`).join('\n');
  const feeds = 'https://raw.githubusercontent.com/**';
  await page.route(feeds, route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: withoutR }));
  await option(/^Yes\b/).click();
  await next.click();
  await page.getByText('Vehicle examples', { exact: true }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.result-harness-name').innerText(), 'Hyundai R');
  assert.equal(await searchResult('2024 tucson'), 'That car is listed under Hyundai N');
  await checkPurchase('R');
  await page.unroute(feeds);

  // The green reference key is the default even when system contrast changes.
  await page.emulateMedia({ contrast: 'more', forcedColors: 'active' });
  await page.setViewportSize({ width: 320, height: 800 });
  await start();
  await option('White').click();
  await next.click();
  await page.locator('.notch-grid button').nth(1).click();
  await nextWithSlowModels();
  if (!fallback) await checkRotation();
  const swatches = () => page.locator('.wire-key > span').evaluateAll(items =>
    items.map(item => getComputedStyle(item, '::before').backgroundColor));
  assert.deepEqual(await swatches(), ['rgb(0, 255, 0)', 'rgb(199, 255, 199)', 'rgb(255, 255, 255)']);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: 'Diagrams', exact: true }).click();
  await checkDiagrams(page.locator('.wire-option').last(), 'C');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // A model that never arrives gives way to the fixed picture.
  if (!fallback) {
    await page.route('**/*.glb', () => {});
    await page.clock.install();
    await start();
    await option('White').click();
    await next.click();
    await page.locator('.plug-loading').first().waitFor();
    await page.clock.fastForward(8000);
    await page.locator('.notch-still').first().waitFor();
    assert.equal(await page.locator('.plug-loading').count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log('Camera photos, lookalikes, housing choices, wiring diagrams and A–T results passed.');
} finally {
  await browser.close();
}
