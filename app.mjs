const domain = '@meinhardtgroup.com';
const reply = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const message = (text, status) => reply({ message: text }, status);
const textEncoder = new TextEncoder();
const hash = async token => {
  const bytes = await crypto.subtle.digest('SHA-256', textEncoder.encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
};

function deadline(env) {
  const time = Date.parse(env.DRAW_AT);
  if (!env.PUBLIC_ORIGIN || !env.MAIL_FROM || !Number.isFinite(time)) return null;
  return Math.floor(time / 1000);
}

async function register(body, env, cutoff) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!name || name.length > 100 || /[\x00-\x1f\x7f@]/.test(name)) {
    return message('Enter your name without an email address.', 400);
  }
  const mailbox = email.slice(0, -domain.length);
  if (!email.endsWith(domain) || mailbox.length > 64 || !/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/.test(mailbox)) {
    return message('Use your @meinhardtgroup.com email address.', 400);
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  const tokenHash = await hash(token);
  const result = await env.DB.prepare(`
    INSERT INTO participants (email, name, token_hash, requested_at)
    SELECT ?, ?, ?, unixepoch() WHERE unixepoch() < ?
    ON CONFLICT(email) DO UPDATE SET name = excluded.name,
      token_hash = excluded.token_hash, requested_at = excluded.requested_at
    WHERE participants.verified_at IS NULL AND participants.requested_at <= unixepoch() - 300
  `).bind(email, name, tokenHash, cutoff).run();
  if (!result.meta.changes) {
    if (Date.now() >= cutoff * 1000) return message('Registration has closed.', 410);
    const existing = await env.DB.prepare(
      'SELECT verified_at FROM participants WHERE email = ?'
    ).bind(email).first();
    return existing?.verified_at
      ? message('This email is already added.', 409)
      : message('This email is already awaiting verification. Check your inbox. You can request a new link after five minutes.', 409);
  }

  try {
    const link = new URL(env.PUBLIC_ORIGIN);
    link.hash = 'verify=' + token;
    await env.EMAIL.send({
      from: env.MAIL_FROM, to: email, subject: 'Confirm your Meinhardt Secret Santa registration',
      text: 'Confirm your registration before the draw deadline by opening this link and clicking Confirm registration.\n\n' + link.href,
    });
  } catch {
    await env.DB.prepare('DELETE FROM participants WHERE email = ? AND token_hash = ? AND verified_at IS NULL')
      .bind(email, tokenHash).run();
    return message('Could not send the verification email. Please try again.', 503);
  }
  return message('Check your work inbox to confirm your registration.', 202);
}

async function verify(body, env, cutoff) {
  if (typeof body.token !== 'string' || !/^[0-9a-f-]{72}$/.test(body.token)) {
    return message('This verification link is invalid.', 400);
  }
  const result = await env.DB.prepare(`
    UPDATE participants SET verified_at = unixepoch(), token_hash = NULL
    WHERE token_hash = ? AND verified_at IS NULL AND unixepoch() < ?
  `).bind(await hash(body.token), cutoff).run();
  return result.meta.changes
    ? message('You’re registered for Secret Santa!')
    : message('This link has already been used, has been replaced, or the draw has closed.', 410);
}

async function runDraw(env, cutoff) {
  const saved = await env.DB.prepare('SELECT giver FROM assignments LIMIT 1').first();
  if (!saved) {
    const { results } = await env.DB.prepare(
      'SELECT email FROM participants WHERE verified_at < ? ORDER BY random()'
    ).bind(cutoff).all();
    if (results.length < 2) return;
    const pairs = results.map(({ email }, index) => [email, results[(index + 1) % results.length].email]);
    await env.DB.prepare(`
      INSERT INTO assignments (giver, recipient)
      SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]')
      FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM assignments)
    `).bind(JSON.stringify(pairs)).run();
  }

  const { results } = await env.DB.prepare(`
    SELECT a.giver, g.name AS giver_name, p.name AS recipient_name FROM assignments a
    JOIN participants g ON g.email = a.giver
    JOIN participants p ON p.email = a.recipient
    WHERE a.sent_at IS NULL AND a.next_attempt <= unixepoch()
    ORDER BY a.next_attempt LIMIT 30
  `).all();
  for (const row of results) {
    const claim = await env.DB.prepare(`
      UPDATE assignments SET next_attempt = unixepoch() + 600
      WHERE giver = ? AND sent_at IS NULL AND next_attempt <= unixepoch()
    `).bind(row.giver).run();
    if (!claim.meta.changes) continue;
    try {
      await env.EMAIL.send({
        from: env.MAIL_FROM, to: row.giver, subject: 'Your Meinhardt Secret Santa match',
        text: [
          'Hi ' + row.giver_name + ',',
          '',
          'Your Meinhardt Secret Santa match is ready!',
          'You’re shopping for ' + row.recipient_name + '.',
          '',
          'Gift exchange: 23 December',
          'Minimum gift budget: AED 50',
          '',
          'Please keep your match a secret until the exchange.',
          '',
          'Happy gifting!',
          'Meinhardt Secret Santa',
        ].join('\n'),
      });
      await env.DB.prepare('UPDATE assignments SET sent_at = unixepoch() WHERE giver = ?')
        .bind(row.giver).run();
    } catch {
      console.error('Secret Santa email delivery attempt failed.');
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cutoff = deadline(env);
    if (request.method === 'GET' && url.pathname === '/api/participants') {
      const { results } = await env.DB.prepare(
        'SELECT name FROM participants WHERE verified_at IS NOT NULL ORDER BY name COLLATE NOCASE'
      ).all();
      return reply({
        participants: results.map(row => row.name),
        deadline: cutoff === null ? null : new Date(cutoff * 1000).toISOString(),
        open: cutoff !== null && Date.now() < cutoff * 1000,
      });
    }
    if (request.method !== 'POST' || !['/api/register', '/api/verify'].includes(url.pathname)) {
      return message('Page not found.', 404);
    }
    if (cutoff === null) return message('Registration is awaiting setup.', 503);
    if (Date.now() >= cutoff * 1000) return message('Registration has closed.', 410);
    if (request.headers.get('Origin') !== new URL(env.PUBLIC_ORIGIN).origin) {
      return message('Open the official registration link.', 403);
    }
    let body;
    try { body = await request.json(); } catch { return message('Invalid request.', 400); }
    if (!body || typeof body !== 'object') return message('Invalid request.', 400);
    return url.pathname === '/api/register' ? register(body, env, cutoff) : verify(body, env, cutoff);
  },
  async scheduled(_event, env) {
    const cutoff = deadline(env);
    if (cutoff !== null && Date.now() >= cutoff * 1000) await runDraw(env, cutoff);
  },
};

