/** Authenticated static-bundle stream seam for the unchanged official client-hmr plugin. */
import type { WireStreamInvocation, WireStreamRegistry } from '@dshfast/cloudflare-worker-wire-rpc';
import { createHostCall } from './host-call.ts';
import { SessionRpcFault } from './remote-contract.ts';
import { argsOf } from './remote.ts';

async function* followStaticPluginEvents(invocation: WireStreamInvocation): AsyncIterable<never> {
  if (typeof invocation.user?.id !== 'string' || invocation.user.id.trim() === '') {
    throw new SessionRpcFault('remote-access/denied', 'Authentication is required', { action: 'pluginEvents/follow', reason: 'unauthenticated' });
  }
  const signal = invocation.request.signal;
  if (signal.aborted) return;
  await createHostCall(invocation)('runtimeInfo');
  if (signal.aborted) return;
  // Workers deploys an immutable static client graph without runtime HMR bundle
  // rebuilds; hold the authenticated stream open until cancelled without
  // emitting a synthetic graph replacement.
  await new Promise<void>(resolve => {
    if (signal.aborted) resolve();
    else signal.addEventListener('abort', () => resolve(), { once: true });
  });
}

export function registerPluginEventsStreamEndpoint(registry: WireStreamRegistry): () => void {
  return registry.register('pluginEvents/follow', (payload, invocation) => {
    const args = argsOf(payload, 'pluginEvents/follow');
    if (Object.keys(args).length !== 0) throw new SessionRpcFault('gateway/bad-request', 'pluginEvents/follow takes no arguments', {});
    return followStaticPluginEvents(invocation);
  });
}
