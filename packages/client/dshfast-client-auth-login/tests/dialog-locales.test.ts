import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dialogCopy } from '../src/client/dialog-locales.ts';
import { LOGIN_LOCALE_IDS, loginCopy } from '../src/client/locales.ts';
import { LOGIN_REQUEST_EVENT, requestLogin } from '../src/client/request.ts';

test('all dialog states and unavailable providers are explained in every official language', () => {
  const baseline = dialogCopy('en');
  for (const locale of LOGIN_LOCALE_IDS) {
    const words = dialogCopy(locale);
    assert.deepEqual(Object.keys(words), Object.keys(baseline));
    for (const value of Object.values(words)) assert.ok(value.trim());
    if (locale !== 'en') assert.notEqual(words.unavailable, baseline.unavailable);
    const brand = 'Studio $&'
    const form = loginCopy(locale, brand);
    for (const message of [dialogCopy(locale, brand).intro, form.createTitle, form.signInTitle, form.signInIntro]) {
      assert.ok(message.includes(brand), `${locale}: literal published site identity`);
      assert.doesNotMatch(message, /DshFast|\{brand\}/u);
    }
    assert.ok(dialogCopy(locale, 'DshFast').intro.includes('DshFast'), 'base deployment keeps its own identity');
    assert.doesNotMatch(words.intro, /DshFast|\{brand\}/u);
  }
  assert.deepEqual(dialogCopy('zh-CN'), dialogCopy('zh'));
});

test('a login request only publishes UI intent and preserves the requested return path', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const target = new EventTarget();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
  try {
    const events: unknown[] = [];
    target.addEventListener(LOGIN_REQUEST_EVENT, event => events.push((event as CustomEvent).detail));
    requestLogin(); requestLogin({ mode: 'register', next: '/zh/?panel=plugins' });
    assert.deepEqual(events, [{}, { mode: 'register', next: '/zh/?panel=plugins' }]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
