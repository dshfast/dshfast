/** Loopback-only browser origins with real TLS, native navigation headers and a certificate trusted only by this Chromium instance. */
import { createHash, X509Certificate } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer as createHttpsServer } from 'node:https';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { Readable } from 'node:stream';

function browserProxy() {
  if (process.env.DSH_ACCEPTANCE_BROWSER_PROXY) return process.env.DSH_ACCEPTANCE_BROWSER_PROXY;
  if (process.platform !== 'darwin') return undefined;
  // Chrome applies an explicit bypass list only to a manual proxy. Preserve the system HTTPS proxy
  // for the real SDK and route only our two synthetic origins to their loopback test server.
  const settings = execFileSync('/usr/sbin/scutil', ['--proxy'], { encoding: 'utf8' });
  const host = settings.match(/HTTPSProxy : (\S+)/u)?.[1];
  const port = settings.match(/HTTPSPort : (\d+)/u)?.[1];
  return /HTTPSEnable : 1/u.test(settings) && host && port ? 'http://' + host + ':' + port : undefined;
}

export async function serveOrigins(hostnames, dispatch) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-browser-tls-'));
  const keyFile = join(dir, 'key'), certFile = join(dir, 'cert');
  const servers = [];
  async function stop() {
    for (const server of servers) {
      const closing = once(server, 'close');
      server.close(); server.closeAllConnections();
      await closing;
    }
    rmSync(dir, { recursive: true, force: true });
  }
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=' + hostnames[0],
      '-keyout', keyFile, '-out', certFile], { stdio: 'ignore' });
    const cert = readFileSync(certFile);
    const pin = createHash('sha256').update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
    async function handle(incoming, outgoing) {
      try {
        const url = new URL(incoming.url, (incoming.socket.encrypted ? 'https://' : 'http://') + incoming.headers.host);
        if (![...hostnames, 'localhost'].includes(url.hostname)) { outgoing.writeHead(400).end(); return; }
        const chunks = [];
        for await (const chunk of incoming) chunks.push(chunk);
        const request = new Request(url, { method: incoming.method, headers: incoming.headers, body: chunks.length ? Buffer.concat(chunks) : undefined, redirect: 'manual' });
        const response = await dispatch(request);
        const headers = Object.fromEntries(response.headers);
        // The fetch client already decoded the response body.
        delete headers['transfer-encoding']; delete headers['content-encoding']; delete headers['content-length'];
        if (response.headers.getSetCookie().length) headers['set-cookie'] = response.headers.getSetCookie();
        outgoing.writeHead(response.status, headers);
        if (!response.body) return outgoing.end();
        const body = Readable.fromWeb(response.body);
        body.on('error', () => outgoing.destroy());
        outgoing.on('close', () => body.destroy());
        body.pipe(outgoing);
      } catch (error) {
        console.error('local analytics fixture:', error.message);
        outgoing.writeHead(500).end('fixture_error');
      }
    }
    const secure = createHttpsServer({ key: readFileSync(keyFile), cert }, handle);
    const local = createHttpServer(handle);
    for (const server of [secure, local]) {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      servers.push(server);
    }
    const proxy = browserProxy();
    return {
      stop, local: 'http://localhost:' + local.address().port,
      browserArgs: [
        '--ignore-certificate-errors-spki-list=' + pin,
        '--host-resolver-rules=' + hostnames.map(name => 'MAP ' + name + ' 127.0.0.1:' + secure.address().port).join(','),
        ...(proxy ? ['--proxy-server=' + proxy] : []),
        '--proxy-bypass-list=' + hostnames.join(';'),
      ],
    };
  } catch (error) { await stop(); throw error; }
}
