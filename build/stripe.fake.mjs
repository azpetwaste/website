// A stand in for the parts of Stripe a website sign up touches. Shared by signup10.test.mjs and signup50.test.mjs.
// It follows the real order of a free month sign up: the card form (a setup mode Checkout Session) saves a card, then
// the server starts the plan itself with POST /v1/subscriptions. (A sign up with no free month, where Stripe's own
// plan checkout charges the first month, is covered in worker.test.mjs.) Ids are tied together so a test can follow one customer:
// cus_7 gets session cs_sub_7, card pm_7, setup intent seti_7 and plan sub_7.
// What a price costs. A price id carries its plan, its dog count and its amount in cents: price_week_2_9900 is every
// week, 2 dogs, $99 (the server finds it by the key apw_week_2_9900, see priceId in worker.js). The older ids
// (price_week_base, price_week_extra) are what a plan from before November 18, 2026 holds.
const OLD = { week: [10800, 1300], twice: [18900, 1300], eow: [7500, 900] };
export function unitOf(priceId) {
  let m = /^price_(week|twice|eow)_(\d+)_(\d+)$/.exec(priceId);
  if (m) return Number(m[3]);
  m = /^price_(week|twice|eow)_(base|extra)$/.exec(priceId);
  if (m) return OLD[m[1]][m[2] === 'base' ? 0 : 1];
  throw new Error('pretend Stripe: no such price ' + priceId);
}
export function fakeStripe(reply) {
  const st = { cusN: 0, sessions: {}, made: {}, keys: {}, metaOverride: {}, prepaid: new Set(), subItems: {}, status: {}, bills: {}, previews: [], detached: new Set() };
  const meta = (f) => (f ? Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v])) : {});
  const card = (n) => ({ id: 'pm_' + n, type: 'card', card: { funding: st.prepaid.has('sub_' + n) ? 'prepaid' : 'credit' } });
  // The dates are the ones the server sent when it started the plan. With no billing day sent, Stripe lines the bills
  // up on the day the free month ends.
  const dates = (sub) => { const f = st.made[sub]; return f ? { trial_end: Number(f.get('trial_end')), billing_cycle_anchor: Number(f.get('billing_cycle_anchor') || f.get('trial_end')) } : {}; };
  // The price lines of a plan as the server made it: si_7_0 is the first line of sub_7. A test can put its own in st.subItems.
  st.linesOf = (sub) => {
    const f = st.made[sub], out = [];
    for (let i = 0; f && f.get('items[' + i + '][price]'); i++) out.push({ id: 'si_' + sub.slice(4) + '_' + i, price: { id: f.get('items[' + i + '][price]'), unit_amount: unitOf(f.get('items[' + i + '][price]')) }, quantity: Number(f.get('items[' + i + '][quantity]')) });
    return out;
  };
  const plan = (sub) => Object.assign({ id: sub, object: 'subscription', customer: 'cus_' + sub.slice(4), status: st.status[sub] || 'trialing', pause_collection: null, metadata: st.metaOf(sub), items: { data: st.subItems[sub] || st.linesOf(sub) } }, dates(sub));
  // What the plan remembers: what the server saved on it when it started the plan (before that, what rode on the card form).
  st.metaOf = (sub) => Object.assign({}, meta(st.made[sub] || st.sessions[sub]), st.metaOverride[sub] || {});
  // One full month of a plan: every line at its price.
  st.fullMonth = (sub) => {
    const f = st.made[sub];
    let total = 0;
    for (let i = 0; f && f.get('items[' + i + '][price]'); i++) {
      total += unitOf(f.get('items[' + i + '][price]')) * Number(f.get('items[' + i + '][quantity]'));
    }
    return total;
  };
  // The first bill, worked out the way Stripe does it and not the way the server does. With only the day the free
  // month ends, it is every line at full price. The server sends no billing day any more. If one ever came back, this
  // would work out the part month Stripe would charge (line by line, by the second), and the tests that hold the
  // first bill up against one full month would fail.
  st.firstBill = (sub) => {
    const f = st.made[sub];
    if (!f) return null;
    const end = Number(f.get('trial_end')), day = Number(f.get('billing_cycle_anchor') || 0);
    let total = 0;
    for (let i = 0; f.get('items[' + i + '][price]'); i++) {
      const amount = unitOf(f.get('items[' + i + '][price]')) * Number(f.get('items[' + i + '][quantity]'));
      if (!(day > end)) { total += amount; continue; }
      const d = new Date(day * 1000);
      const monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) / 1000;
      total += Math.round(amount * (day - end) / (day - monthStart));
    }
    return total;
  };
  // The event Stripe sends when the customer finishes the card form.
  st.sessionEvt = (sub, uid) => ({ type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), data: { object: {
    id: 'cs_' + sub, object: 'checkout.session', created: Math.floor(Date.now() / 1000), mode: 'setup', status: 'complete', client_reference_id: uid, customer: 'cus_' + sub.slice(4), setup_intent: 'seti_' + sub.slice(4), metadata: meta(st.sessions[sub]) } } });
  // Answers one request, or returns null when the path is not one of these (the test answers the rest).
  st.handle = (m, p, query, f, key) => {
    if (p === 'customers' && m === 'POST') return reply({ id: 'cus_' + (++st.cusN) });
    if (p.startsWith('customers/')) return reply({ id: p.slice(10), invoice_settings: { default_payment_method: m === 'GET' ? card(p.slice(14)) : f.get('invoice_settings[default_payment_method]') } });
    // Every price the server asks for by key is "already in Stripe" here, so nothing is made (making one is covered in worker.test.mjs).
    if (p === 'prices' && m === 'GET') {
      const want = [...new URLSearchParams(query).entries()].filter(([k]) => k.startsWith('lookup_keys')).map(([, v]) => v);
      return reply({ data: want.filter((k) => /^apw_(week|twice|eow)_(\d+_\d+|base|extra)$/.test(k)).map((k) => ({ id: 'price_' + k.slice(4), lookup_key: k, unit_amount: unitOf('price_' + k.slice(4)) })) });
    }
    if (p === 'checkout/sessions' && m === 'POST') { const sub = 'sub_' + f.get('customer').slice(4); st.sessions[sub] = f; return reply({ id: 'cs_' + sub, client_secret: 'cs_' + sub }); }
    if (p.startsWith('checkout/sessions/') && m === 'GET') {
      const sub = p.slice(21), f0 = st.sessions[sub];
      if (!f0) return reply({ error: { message: 'No such checkout session' } }, 404);
      return reply(Object.assign(st.sessionEvt(sub, f0.get('client_reference_id')).data.object, { setup_intent: { id: 'seti_' + sub.slice(4), status: 'succeeded', payment_method: card(sub.slice(4)) } }));
    }
    // Taking a card off the customer (a prepaid card turned away, Joe, Nov 23, 2026). Works once, like Stripe: a second
    // try is a 400. st.detached lists the cards taken off.
    if (m === 'POST' && /^payment_methods\/pm_[A-Za-z0-9_]+\/detach$/.test(p)) {
      const pm = p.slice(16, -7);
      if (st.detached.has(pm)) return reply({ error: { message: 'The payment method you provided is not attached to a customer.' } }, 400);
      st.detached.add(pm);
      return reply({ id: pm, object: 'payment_method', customer: null });
    }
    if (p.startsWith('setup_intents/')) return reply({ id: p.slice(14), status: 'succeeded', payment_method: card(p.slice(19)) });
    if (p === 'subscriptions' && m === 'GET') { const sub = 'sub_' + (new URLSearchParams(query).get('customer') || '').slice(4); return reply({ data: st.made[sub] ? [plan(sub)] : [] }); }
    if (p === 'subscriptions' && m === 'POST') {
      const sub = 'sub_' + f.get('customer').slice(4);
      if (!(key && st.keys[key])) { st.made[sub] = f; if (key) st.keys[key] = sub; }
      return reply(plan(sub));
    }
    if (p.startsWith('subscriptions/') && m === 'GET') return reply(plan(p.slice(14)));
    // The look at a new plan's first bill (it changes nothing).
    if (p === 'invoices/create_preview' && m === 'POST') { const sub = f.get('subscription'); st.previews.push(sub); return st.made[sub] ? reply({ object: 'invoice', amount_due: st.firstBill(sub) }) : reply({ error: { message: 'No upcoming invoices for customer' } }, 404); }
    // One bill, as Stripe has it right now (a test puts it in st.bills).
    if (m === 'GET' && /^invoices\/[A-Za-z0-9_]+$/.test(p)) return st.bills[p.slice(9)] ? reply(st.bills[p.slice(9)]) : reply({ error: { message: 'No such invoice' } }, 404);
    return null;
  };
  return st;
}
