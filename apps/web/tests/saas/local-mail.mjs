import assert from 'node:assert/strict';

/** Read only the isolated Miniflare mailbox. Sending never contacts a mail provider. */
export async function localMessages(mf) {
  const url = new URL('/cdn-cgi/local/explorer/api/local/email/sending', await mf.ready);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  async function read(endpoint) {
    const response = await fetch(endpoint, {redirect: 'error'});
    assert.equal(response.status, 200);
    const envelope = await response.json();
    assert.equal(envelope.success, true);
    return envelope.result;
  }
  const rows = await read(url);
  return Promise.all(rows.map(row => {
    const detail = new URL(url);
    detail.searchParams.set('email_id', row.messageId);
    if (row.worker) detail.searchParams.set('worker', row.worker);
    return read(detail);
  }));
}
