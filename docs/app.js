const get = id => document.getElementById(id);
const form = get('register');
const feedback = get('feedback');
const publicKey = 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEA56L28EVMX7SlIgANG8JHdr593Ggy+haCnn4Y5U+onWaPd/oDPBUR/WGGJl+6bo4j/aXGC5i11whU5efg+9OT/2SLMwotwfxrnnb+XBxA/U2SWQaOq0XXlxCsP2vXTuUf765zcyA6THGVdJtx/O7ilqINmbUsSkacY5tJJgdukSl5SwfqOoKm5SVCQdZEtzrOgJM9U4dC6R6aSgmUnAUr2kjGgK/N4TPpvggASCfcJLtycHLaKck03AXQySCOt1cPiwmA2FTNJNiNJItrZkzjFhKMxYoqOWLhXhgkoJtECj/LyVDw0fYTwsSmMtucPrJylLuDchp5hlZtr8gFuhvI8e+JMQIv9E5cImZltXXv8x6Z36eHRRBdwCD9cra52C2x/xCRo9lRN7Ls9gZGnC4eRWtSxU3h0mueGGkqRZ410B72UWwny61QVNlwn/UZKLyEX/2QvtrrURKYd9f9DT9YX5dJhUfLxdE5DwSvAEcH1MqyviUxT4YEWnHN2sAaA9FXV9HMrBzSXR36TE6Yb5/Boi8ObKwNm1Qm1yTcI2kXEg1QiBRK/Qb/AZ+C6chrF8QWiUvLSv9P8IDWKXUuBWAVSnllzOgO106k/VI9FC4Y47mQiTz77ceqWIw6V1EQ0FjLd7F2k1yxoDS44WeqRpimJ2lm9szd2KA25g1LObCyCcUCAwEAAQ==';
async function request(body) {
  const sources = [
    './endpoint.json',
    'https://api.github.com/repos/qubaism/meinhardt-secret-santa/contents/docs/endpoint.json',
    'https://raw.githubusercontent.com/Qubaism/meinhardt-secret-santa/main/docs/endpoint.json'
  ];
  const tried = new Set();
  for (const source of sources) {
    try {
      const config = await fetch(source + '?t=' + Date.now(), {headers:{Accept:'application/vnd.github.raw+json'}, cache:'no-store', signal:AbortSignal.timeout(8000)});
      const url = await config.json();
      if (!/^https:\/\/[a-z0-9.]+\.lhr\.life$/.test(url)) continue;
      if (tried.has(url)) continue;
      tried.add(url);
      const response = await fetch(url + '/register', {
        method:'POST', body, signal:AbortSignal.timeout(body === 'list' ? 12000 : 75000), referrerPolicy:'no-referrer'
      });
      if (response.status >= 500) continue;
      const data = await response.json();
      if (!Array.isArray(data.names)) continue;
      if (!Array.isArray(data.fresh)) continue;
      return data;
    } catch {
      // A rotating address can expire while Pages is rebuilding.
    }
  }
  throw new Error('Registration service unavailable');
}
const end=Date.parse('2026-12-21T18:30:00+04:00');
let action,busy=false,version=0;
function display(d){
 for(const [id,count] of [['fresh','count'],['names','total']]){
 get(count).textContent='('+d[id].length+')';
 get(id).replaceChildren(...d[id].map(name=>{const li=document.createElement('li');li.textContent=name;return li}));
 }
 get('empty').hidden=!!d.fresh.length;
 get('health').textContent='';
 get('actions').hidden=d.closed;
 if(d.closed)get('deadline').textContent='Registration and withdrawals are closed.';
}
function mode(a){
 if(busy)return;
 action=a;form.hidden=false;feedback.textContent='';
 get('who').hidden=a!=='join';get('name').required=a==='join';
 get('otp').hidden=a!=='confirm';get('code').required=a==='confirm';get('code').value='';
 get('email').readOnly=a==='confirm';
 get('submit').textContent={join:'Register',withdraw:'Email me a withdrawal code',confirm:'Confirm withdrawal'}[a];
}
get('join').onclick=()=>mode('join');
get('leave').onclick=()=>mode('withdraw');
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 busy=true;version++;get('submit').disabled=true;feedback.textContent='Please wait…';
 try{
 const email=get('email').value.trim(),name=get('name').value.trim();
    const key = await crypto.subtle.importKey('spki', Uint8Array.from(atob(publicKey), c => c.charCodeAt(0)),
      {name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
    const bytes = new TextEncoder().encode(JSON.stringify({email,name,action,code:get("code").value}));
    const encrypted = await crypto.subtle.encrypt({name:'RSA-OAEP'},key,bytes);
    const data = await request(btoa(String.fromCharCode(...new Uint8Array(encrypted))));
 display(data);busy=false;
 if(data.step==='done'){form.reset();form.hidden=true}
 if(data.step==='code')mode('confirm');
 if(data.step==='reset')mode('withdraw');
 feedback.textContent=data.message;
 }catch{feedback.textContent='Could not confirm your request. Please check the list and retry.'}
 finally{busy=false;get('submit').disabled=false}
};
async function refresh(){
 if(busy)return;
 const v=++version;
 try{
 const d=Date.now()>=end?await (await fetch('./final21.json',{cache:'no-store'})).json():await request('list');
 if(v===version)display(d);
 }catch{
 if(v!==version)return;
 if(Date.now()>=end){get('actions').hidden=true;get('deadline').textContent='Registration and withdrawals are closed.'}
 get('health').textContent=Date.now()>=end?'Final list pending.':'Live list unavailable. Retrying shortly…';
 }
}
refresh();setInterval(refresh,30000);
