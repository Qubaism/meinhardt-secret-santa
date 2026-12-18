# Meinhardt Secret Santa

The public page collects a name and a Meinhardt work email. It shows only
verified participant names. The private service stores registrations, pairs
participants after the deadline, and emails matches individually.

## Configuration

1. Put this project in GitHub. For GitHub Pages, publish the contents of
   `public/` at the site root, and set `api-base` in `public/index.html` to the
   HTTPS URL of the private Node service. The private service can also serve
   the page directly.
2. Run the service on an always-on Node 24 host with a persistent volume.
   Install dependencies using `npm install` and start with `npm start`.
   Configure the variables in `.env.example` using the host's private settings.
3. Set `PUBLIC_ORIGIN` to the full public page URL, including the GitHub Pages
   repository path if applicable. With direct hosting, use the service URL.
4. Set `DRAW_AT=2026-12-22T18:30:00+04:00`. Registration closes at
   6:30 PM Dubai time on 22 December, and the service starts sending matches.
5. Set `MAIL_FROM` and `SMTP_URL` using an approved sender and keep SMTP
   credentials private. Place `DB_PATH` on the persistent volume. Use a single
   service instance. Keep the same deadline and database after the draw.

The service checks the deadline each minute and draws once when at least two
people have verified. Failed sends are retried after ten minutes. If the email
provider accepts a message just before the service crashes, a retry may send
the same assignment again. Monitor the sender for bounces and confirm a real
test message reaches a Meinhardt inbox before sharing the link.

## Status

Implemented and tested with SQLite and a simulated mail sender. The automated
test covers domain checks, duplicate handling, private data exposure, email
verification, registration closure, private delivery, and retrying the saved
draw. GitHub publishing, production hosting, and live email delivery are pending.

