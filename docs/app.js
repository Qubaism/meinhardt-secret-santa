const get = id => document.getElementById(id);
const api = document.querySelector('meta[name="api-base"]').content.replace(/\/$/, '');
const form = get('register');
const join = get('join');
let expanded = false;
const confirm = get('confirm');
const feedback = get('feedback');
let token = new URLSearchParams(location.hash.slice(1)).get('verify');

async function refresh() {
  if (!api && location.hostname.endsWith('.github.io')) {
    get('deadline').textContent = 'Registration opens soon. Match emails are planned for 22 December at 6:30 PM Dubai time.';
    get('empty').textContent = 'The participant list will appear when registration opens.';
    return;
  }
  try {
    const response = await fetch(api + '/api/participants');
    if (!response.ok) throw new Error();
    const data = await response.json();
    let deadlineText = 'Registration will open once the draw is scheduled.';
    if (data.deadline) {
      const formatted = new Intl.DateTimeFormat('en-GB', {
        day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
        hour12: true, timeZone: 'Asia/Dubai',
      }).format(new Date(data.deadline)).replace(/\b(?:am|pm)\b/g, period => period.toUpperCase());
      deadlineText = data.open ? 'Registration closes on ' + formatted + ' (Dubai time). We’ll email each participant their Secret Santa match at that time.' : 'Registration is closed.';
    }
    get('deadline').textContent = deadlineText;
    const canJoin = data.open && !token;
    form.hidden = !canJoin || !expanded;
    join.hidden = !canJoin || expanded;
    join.setAttribute('aria-expanded', String(canJoin && expanded));
    confirm.hidden = !data.open || !token;
    get('participants').textContent = 'Participants (' + data.participants.length + ')';
    get('empty').hidden = data.participants.length > 0;
    get('empty').textContent = 'No verified participants yet.';
    get('names').replaceChildren(...data.participants.map(name => {
      const item = document.createElement('li');
      item.textContent = name;
      return item;
    }));
  } catch {
    get('deadline').textContent = 'Registration details are unavailable.';
    get('empty').hidden = false;
    get('empty').textContent = 'Could not load the participant list.';
  }
}

async function post(path, payload, button) {
  button.disabled = true;
  feedback.textContent = 'Please wait…';
  try {
    const response = await fetch(api + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    feedback.textContent = data.message;
    return response.ok;
  } catch {
    feedback.textContent = 'Could not complete the request. Please try again.';
    return false;
  } finally {
    button.disabled = false;
  }
}

join.addEventListener('click', () => {
  expanded = true;
  join.setAttribute('aria-expanded', 'true');
  join.hidden = true;
  form.hidden = false;
  get('name').focus();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (await post('/api/register', Object.fromEntries(new FormData(form)), form.querySelector('button'))) {
    form.reset();
  }
});

confirm.addEventListener('click', async () => {
  if (await post('/api/verify', { token }, confirm)) {
    token = null;
    history.replaceState(null, '', location.pathname + location.search);
    await refresh();
  }
});

void refresh();
setInterval(refresh, 30000);

