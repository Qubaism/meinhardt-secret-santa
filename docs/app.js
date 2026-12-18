const get = id => document.getElementById(id);
const form = get('register');
const feedback = get('feedback');
const subject = 'Meinhardt Secret Santa 2026 Registration';
const organizer = 'ismail.qubais@meinhardtgroup.com';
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
form.onsubmit = event => {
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
  const body = 'Name: ' + name + '\r\nEmail: ' + email;
  feedback.style.whiteSpace = 'pre-line';
  feedback.style.overflowWrap = 'anywhere';
  feedback.textContent = 'Send the draft to finish. If it did not open, email ' + organizer + ' with subject “' + subject + '” and these two lines:\n' + body;
  location.href = 'mailto:' + organizer + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
};
async function refresh() {
  closed();
  try {
    const response = await fetch('./names.json', {cache:'no-store'});
    const names = await response.json();
    get('participants').textContent = 'Participants (' + names.length + ')';
    get('empty').hidden = names.length > 0;
    get('empty').textContent = 'No confirmed participants yet.';
    get('names').replaceChildren(...names.map(name => {
      const item = document.createElement('li');
      item.textContent = name;
      return item;
    }));
  } catch {
    get('empty').textContent = 'Participant list temporarily unavailable.';
  }
}
void refresh();
setInterval(refresh, 30000);
