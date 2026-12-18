const get = id => document.getElementById(id);
const form = get('register');
const feedback = get('feedback');
const publicKey = 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEA56L28EVMX7SlIgANG8JHdr593Ggy+haCnn4Y5U+onWaPd/oDPBUR/WGGJl+6bo4j/aXGC5i11whU5efg+9OT/2SLMwotwfxrnnb+XBxA/U2SWQaOq0XXlxCsP2vXTuUf765zcyA6THGVdJtx/O7ilqINmbUsSkacY5tJJgdukSl5SwfqOoKm5SVCQdZEtzrOgJM9U4dC6R6aSgmUnAUr2kjGgK/N4TPpvggASCfcJLtycHLaKck03AXQySCOt1cPiwmA2FTNJNiNJItrZkzjFhKMxYoqOWLhXhgkoJtECj/LyVDw0fYTwsSmMtucPrJylLuDchp5hlZtr8gFuhvI8e+JMQIv9E5cImZltXXv8x6Z36eHRRBdwCD9cra52C2x/xCRo9lRN7Ls9gZGnC4eRWtSxU3h0mueGGkqRZ410B72UWwny61QVNlwn/UZKLyEX/2QvtrrURKYd9f9DT9YX5dJhUfLxdE5DwSvAEcH1MqyviUxT4YEWnHN2sAaA9FXV9HMrBzSXR36TE6Yb5/Boi8ObKwNm1Qm1yTcI2kXEg1QiBRK/Qb/AZ+C6chrF8QWiUvLSv9P8IDWKXUuBWAVSnllzOgO106k/VI9FC4Y47mQiTz77ceqWIw6V1EQ0FjLd7F2k1yxoDS44WeqRpimJ2lm9szd2KA25g1LObCyCcUCAwEAAQ==';
async function request(body) {
  const sources = [
    './endpoint.json',
    'https://raw.githubusercontent.com/Qubaism/meinhardt-secret-santa/main/docs/endpoint.json'
  ];
  for (const source of sources) {
    try {
      const config = await fetch(source + '?t=' + Date.now(), {cache:'no-store', signal:AbortSignal.timeout(8000)});
      const url = await config.json();
      if (!/^https:\/\/[a-z0-9.]+\.lhr\.life$/.test(url)) continue;
      const response = await fetch(url + '/register', {
        method:'POST', body, signal:AbortSignal.timeout(body === 'list' ? 12000 : 75000), referrerPolicy:'no-referrer'
      });
      if (response.status >= 500) continue;
      const data = await response.json();
      if (!Array.isArray(data.names)) continue;
      display(data.names, true);
      return data;
    } catch {
      // A rotating address can expire while Pages is rebuilding.
    }
  }
  throw new Error('Registration service unavailable');
}
function display(names, live = false) {
  if (!Array.isArray(names) || (!live && lastLiveCount >= 0)) return;
  if (live) lastLiveCount = names.length;
  get('participants').textContent = 'Participants (' + names.length + ')';
  if (live) unavailable = false;
  showStatus();
  get('empty').hidden = names.length > 0;
  get('empty').textContent = 'No participants yet.';
  get('names').replaceChildren(...names.map(name => {
    const item = document.createElement('li');
    item.textContent = name;
    return item;
  }));
}
function closed() {
  const late = Date.now() >= Date.parse('2026-12-18T19:00:00+04:00');
  get('deadline').textContent = late ? 'Registration closed on 18 December at 7 PM Dubai time.' :
    'Registration closes and private match emails begin on 18 December at 7:00 PM Dubai time.';
  get('join').hidden = late || !form.hidden;
  if (late) form.hidden = true;
  return late;
}
get('join').onclick = () => {
  if (closed()) return;
  form.hidden = false;
  get('join').hidden = true;
  get('name').focus();
};
form.onsubmit = async event => {
  event.preventDefault();
  if (closed()) return;
  const email = get('email').value.trim().toLowerCase();
  const name = get('name').value.trim().replace(/\s+/g, ' ');
  if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*@meinhardtgroup\.com$/.test(email)) {
    feedback.textContent = 'Use your @meinhardtgroup.com email.';
    return;
  }
  if (!/^[\p{L}\p{M} .’'-]+$/u.test(name) || !/\p{L}/u.test(name)) {
    feedback.textContent = 'Enter your full name using letters, spaces, periods, apostrophes or hyphens.';
    return;
  }
  const button = form.querySelector('button');
  button.disabled = true;
  feedback.textContent = 'Registering…';
  try {
    const key = await crypto.subtle.importKey('spki', Uint8Array.from(atob(publicKey), c => c.charCodeAt(0)),
      {name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
    const bytes = new TextEncoder().encode(JSON.stringify({email,name}));
    const encrypted = await crypto.subtle.encrypt({name:'RSA-OAEP'},key,bytes);
    const data = await request(btoa(String.fromCharCode(...new Uint8Array(encrypted))));
    feedback.textContent = data.message;
    if (data.message.startsWith('You’re')) form.reset();
  } catch {
    feedback.textContent = 'Could not confirm registration. Please retry with the same email.';
  } finally {
    button.disabled = false;
  }
};
let lastLiveCount = -1;
let unavailable = false;
function showStatus() {
  const offline = unavailable && !closed();
  get('join').disabled = offline;
  get('list-status').textContent = offline
    ? 'Registration is temporarily offline. Showing the last saved list. Please contact the organizer to join.'
    : lastLiveCount < 0 ? 'Last saved list' : '';
}
async function liveList() {
  if (document.hidden || closed()) return;
  try {
    await request('list');
  } catch {
    lastLiveCount = -1;
    unavailable = true;
    showStatus();
  }
}
async function refresh() {
  showStatus();
  const sources = [
    'https://raw.githubusercontent.com/Qubaism/meinhardt-secret-santa/main/docs/names.json',
    './names.json'
  ];
  for (const source of sources) {
    try {
      const response = await fetch(source + '?t=' + Date.now(), {cache:'no-store',signal:AbortSignal.timeout(8000)});
      if (!response.ok) continue;
      display(await response.json());
      return;
    } catch {
      // Try the Pages snapshot if the repository is unreachable.
    }
  }
  if (!get('names').childElementCount) get('empty').textContent = 'Updating participant list…';
}
void refresh();
void liveList();
setInterval(refresh, 30000);
setInterval(liveList, 180000);


