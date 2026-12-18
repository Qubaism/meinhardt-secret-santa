import assert from 'node:assert/strict';
import test from 'node:test';
import app from './app.mjs';
import { openDatabase } from './database.mjs';

test('verifies registrations, exposes names, and retries the same private draw', async () => {
  const DB = openDatabase(':memory:');
  const emails = [];
  let fail = true;
  const env = {
    DB,
    PUBLIC_ORIGIN: 'https://example.com/santa/',
    DRAW_AT: new Date(Date.now() + 3600000).toISOString(),
    MAIL_FROM: 'santa@example.com',
    EMAIL: {
      send(email) {
        if (fail && email.subject.includes('match') && email.to.startsWith('alex@')) throw Error('Test failure');
        emails.push(email);
      },
    },
  };
  const api = async (path, payload) => {
    const result = await app.fetch(new Request(new URL('/api/' + path, env.PUBLIC_ORIGIN), payload ? {
      method: 'POST', headers: { Origin: new URL(env.PUBLIC_ORIGIN).origin }, body: JSON.stringify(payload),
    } : {}), env);
    return { status: result.status, body: await result.json() };
  };
  try {
    assert.equal((await api('register', {name: 'Alex', email: 'alex@example.com'})).status, 400);
    const registrations = [
      {name: 'Alex', email: 'Alex@MeinhardtGroup.com'},
      {name: 'Sam', email: 'sam@meinhardtgroup.com'},
    ];
    for (const person of registrations) assert.equal((await api('register', person)).status, 202);
    assert.deepEqual((await api('participants')).body.participants, []);
    assert.equal((await api('register', registrations[0])).status, 409);
    for (const email of emails.slice()) {
      const link = new URL(email.text.split('\n').at(-1));
      assert.equal(link.pathname, '/santa/');
      const token = new URLSearchParams(link.hash.slice(1)).get('verify');
      assert.equal((await api('verify', {token})).status, 200);
      assert.equal((await api('verify', {token})).status, 410);
    }
    const duplicate = await api('register', registrations[0]);
    assert.equal(duplicate.body.message, 'This email is already added.');
    const list = await api('participants');
    assert.deepEqual(list.body.participants, ['Alex', 'Sam']);
    assert.ok(!JSON.stringify(list.body).includes('@'));

    await app.scheduled(null, env);
    assert.equal(emails.length, 2);
    const old = Math.floor(Date.now() / 1000) - 120;
    DB.prepare('UPDATE participants SET verified_at = ?').bind(old).run();
    env.DRAW_AT = new Date((old + 60) * 1000).toISOString();
    assert.equal((await api('register', registrations[0])).status, 410);
    await Promise.all([app.scheduled(null, env), app.scheduled(null, env)]);
    assert.equal(emails.length, 3);
    assert.equal(emails[2].to, 'sam@meinhardtgroup.com');
    assert.match(emails[2].text, /shopping for Alex/);
    const assignments = DB.prepare('SELECT giver, recipient FROM assignments ORDER BY giver').all();
    DB.prepare('UPDATE assignments SET next_attempt = 0 WHERE sent_at IS NULL').bind().run();
    fail = false;
    await app.scheduled(null, env);
    await app.scheduled(null, env);
    assert.equal(emails.length, 4);
    assert.equal(emails[3].to, 'alex@meinhardtgroup.com');
    assert.match(emails[3].text, /shopping for Sam/);
    assert.deepEqual(DB.prepare('SELECT giver, recipient FROM assignments ORDER BY giver').all(), assignments);
  } finally {
    DB.close();
  }
});

