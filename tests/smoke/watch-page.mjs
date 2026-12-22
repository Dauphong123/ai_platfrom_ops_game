const GOOGLE_FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const INTERNET = /^https?:\/\//;

// Collects everything that goes wrong on a page. Call it before opening the page.
// The internet is blocked, so a run never depends on it. Google Fonts are the one expected
// request: they get an empty stylesheet, and the game falls back to system fonts.
export async function watchPage(page) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(`Page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`Console error: ${message.text()}`);
  });
  page.on('requestfailed', (request) => {
    problems.push(`Failed request: ${request.url()} (${request.failure()?.errorText})`);
  });
  await page.route(INTERNET, (route) => (
    GOOGLE_FONTS.test(route.request().url())
      ? route.fulfill({ contentType: 'text/css', body: '' })
      : route.abort()
  ));
  await page.routeWebSocket(/.*/, (socket) => {
    problems.push(`Blocked WebSocket: ${socket.url()}`);
    socket.close();
  });
  return problems;
}
