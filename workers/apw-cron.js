// Evening run and morning text flush for Arizona Pet Waste.
// Cron times are UTC. Arizona is always seven hours behind, with no daylight saving time.
//   30 0 * * *  = 5:30 PM Arizona, night before texts
//   30 1 * * *  = 6:30 PM Arizona, night before texts again if any are left
//   5 15 * * *  = 8:05 AM Arizona, send texts that waited overnight, and catch up a missed evening run
const NIGHT = 'https://arizonapetwaste.com/api/office/night-before';
const FLUSH = 'https://arizonapetwaste.com/api/office/sms-flush';

async function callUntilDone(url, env) {
  if (!env.CRON_SECRET) { console.log('CRON_SECRET missing, nothing sent'); return; }
  for (let i = 1; i <= 30; i++) {
    let r, t = '';
    try {
      r = await fetch(url, { method: 'POST', headers: { 'x-cron-secret': env.CRON_SECRET, 'content-type': 'application/json', 'user-agent': 'apw-cron' }, body: '{}' });
      t = await r.text();
    } catch (e) { console.log('call ' + i + ' failed: ' + e); throw e; }
    console.log('call ' + i + ': ' + r.status + ' ' + t.slice(0, 300));
    if (r.status !== 200) throw new Error(url + ' answered ' + r.status);
    let left = 0;
    try {
      const d = JSON.parse(t);
      left = d.left || (d.flushed && d.flushed.left) || (d.catchUp && d.catchUp.left) || 0;
    } catch (e) {}
    if (!left) return;
    await new Promise((res) => setTimeout(res, 2000));
  }
  console.log('texts still left after 30 calls');
}

export default {
  async scheduled(event, env, ctx) {
    console.log('cron ' + event.cron);
    if (event.cron === '5 15 * * *') return callUntilDone(FLUSH, env);
    return callUntilDone(NIGHT, env);
  }
};
