// Offline double for the two GA commands emitted by the application.
// Release acceptance loads Google's SDK and exercises its actual transport.
(() => {
  const commands = window.dataLayer.map(args => Array.from(args));
  const config = commands.find(([command]) => command === 'config');
  if (!config) throw new Error('Expected an explicit GA configuration');
  for (const [command, name, page] of commands) {
    if (command !== 'event') continue;
    const fields = new URLSearchParams({
      tid: config[1], cid: config[2].client_id, en: name, dl: page.page_location, dt: page.page_title,
    });
    void fetch('https://www.google-analytics.com/g/collect?' + fields, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
    });
  }
})();
