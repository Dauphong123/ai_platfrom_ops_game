import fs from 'node:fs';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { watchPage } from './watch-page.mjs';

const FONT_LINK = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans" />';

async function problemsOn(page, testInfo, html) {
  const file = testInfo.outputPath('page.html');
  fs.writeFileSync(file, `<!DOCTYPE html><title>probe</title>${html}`);
  const problems = await watchPage(page);
  await page.goto(pathToFileURL(file).href);
  return problems;
}

test('an uncaught page error is a problem', async ({ page }, testInfo) => {
  const problems = await problemsOn(page, testInfo, '<script>throw new Error("boom")</script>');
  await expect.poll(() => problems.join('\n')).toContain('Page error: boom');
});

test('a console error is a problem', async ({ page }, testInfo) => {
  const problems = await problemsOn(page, testInfo, '<script>console.error("bad state")</script>');
  await expect.poll(() => problems.join('\n')).toContain('Console error: bad state');
});

test('a missing local file is a problem and is named', async ({ page }, testInfo) => {
  const problems = await problemsOn(page, testInfo, '<script src="js/not-there.js"></script>');
  await expect.poll(() => problems.join('\n')).toMatch(/Failed request: file:.*js\/not-there\.js/);
});

test('a request to the internet is blocked and is a problem', async ({ page }, testInfo) => {
  const problems = await problemsOn(page, testInfo, '<img src="https://example.com/tracker.png" />');
  await expect.poll(() => problems.join('\n')).toContain('Failed request: https://example.com/tracker.png');
});

test('Google Fonts are blocked without being a problem', async ({ page }, testInfo) => {
  const fontResponse = page.waitForResponse(/fonts\.googleapis\.com/);
  const problems = await problemsOn(page, testInfo, FONT_LINK);
  expect(await (await fontResponse).text(), 'the real stylesheet was never fetched').toBe('');
  expect(problems).toEqual([]);
});

test('a WebSocket is blocked and is a problem', async ({ page }, testInfo) => {
  const server = http.createServer();
  let connections = 0;
  server.on('upgrade', (request, socket) => { connections += 1; socket.destroy(); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `ws://127.0.0.1:${server.address().port}/`;

  const problems = await problemsOn(page, testInfo, `<script>new WebSocket("${url}").onclose = () => { document.title = "closed"; }</script>`);
  await expect(page).toHaveTitle('closed');
  server.close();

  expect(problems.join('\n')).toContain(`Blocked WebSocket: ${url}`);
  expect(connections, 'the server was never reached').toBe(0);
});
