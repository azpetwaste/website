// A stand in for the parts of Stripe a one time cleanup touches (once.test.mjs): a card form that saves a card, a hold that
// is taken in part, let go or runs out, a bill that is paid or declined, and keys that keep each request to once.
export function holdStripe(reply) {
  // How a card behaves: 'good', 'no' (every try is declined) or 'holdonly' (a hold works, a bill is declined).
  const S = { n: 0, cus: {}, pm: {}, cs: {}, seti: {}, pi: {}, ii: [], inv: {}, keys: {}, calls: [], nextCard: 'good', nextFunding: 'credit', down: false };
  const nid = (p) => p + '_' + (++S.n);
  const meta = (f) => Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v]));
  const newPm = (kind, funding) => { const id = nid('pm'); S.pm[id] = { id, type: 'card', kind, card: { funding: funding || 'credit', brand: 'visa', last4: String(4000 + S.n).slice(-4) } }; return id; };
  const pmOut = (id) => { const p = S.pm[id]; return p ? { id: p.id, type: 'card', card: p.card, metadata: p.metadata || {} } : null; };
  function stripe(m, url, init) {
    const u = new URL(url), p = u.pathname.slice(4), q = u.searchParams, f = new URLSearchParams(m === 'GET' ? '' : String(init.body || '')), key = (init.headers || {})['idempotency-key'];
    S.calls.push({ m, p, q, f, key });
    if (S.down && /^payment_intents/.test(p)) return reply({ error: { type: 'api_error', message: 'Stripe is down' } }, 500);
    if (key && S.keys[key]) { const k = S.keys[key]; if (k.body !== String(init.body || '')) return reply({ error: { type: 'idempotency_error', message: 'Keys for idempotent requests can only be used with the same parameters' } }, 400); const again = reply(k.out, k.status); again.headers.set('idempotent-replayed', 'true'); return again; }
    const keep = (out, status = 200) => { if (key) S.keys[key] = { body: String(init.body || ''), out: JSON.parse(JSON.stringify(out)), status }; return reply(out, status); };
    const bad = (message) => keep({ error: { type: 'invalid_request_error', message } }, 400);
    let x;
    if (p === 'customers' && m === 'POST') { const c = { id: nid('cus'), invoice_settings: { default_payment_method: null } }; S.cus[c.id] = c; return reply(c); }
    if ((x = /^customers\/(\w+)$/.exec(p))) { const c = S.cus[x[1]]; if (!c) return reply({ error: { code: 'resource_missing', message: 'No such customer' } }, 400); if (f.get('invoice_settings[default_payment_method]')) c.invoice_settings.default_payment_method = f.get('invoice_settings[default_payment_method]'); return reply(c); }
    if (p === 'customers') return reply({ data: [], has_more: false });
    if (p === 'subscriptions') return reply({ data: [], has_more: false });
    if (p === 'prices' && m === 'GET') return reply({ data: [...q.entries()].filter(([k]) => k.startsWith('lookup_keys')).map(([, v]) => ({ id: 'price_' + v, lookup_key: v, unit_amount: Number(v.split('_').pop()) })) });
    if (p === 'checkout/sessions' && m === 'POST') {
      const si = nid('seti'), pm = newPm(S.nextCard, S.nextFunding), id = nid('cs_test');
      S.seti[si] = { id: si, status: 'succeeded', payment_method: pm };
      S.cs[id] = { id, object: 'checkout.session', created: Math.floor(Date.now() / 1000), mode: f.get('mode'), status: 'open', client_reference_id: f.get('client_reference_id'), customer: f.get('customer'), setup_intent: si, metadata: meta(f), form: f };
      return reply({ id, client_secret: id + '_secret' });
    }
    if (p === 'checkout/sessions') return reply({ data: [] });
    if ((x = /^checkout\/sessions\/(\w+)$/.exec(p))) { const s = S.cs[x[1]]; if (!s) return reply({ error: { code: 'resource_missing', message: 'No such session' } }, 404); return reply(Object.assign({}, s, { form: undefined, setup_intent: Object.assign({}, S.seti[s.setup_intent], { payment_method: pmOut(S.seti[s.setup_intent].payment_method) }) })); }
    if ((x = /^setup_intents\/(\w+)$/.exec(p))) return reply(Object.assign({}, S.seti[x[1]], { payment_method: pmOut(S.seti[x[1]].payment_method) }));
    if ((x = /^payment_methods\/(\w+)\/detach$/.exec(p))) return reply({ id: x[1] });
    if ((x = /^payment_methods\/(\w+)$/.exec(p))) { if (m === 'POST') { S.pm[x[1]].metadata = Object.assign({}, S.pm[x[1]].metadata, meta(f)); return keep(pmOut(x[1])); } return reply(pmOut(x[1])); }
    if (p === 'payment_intents' && m === 'GET') return reply({ data: Object.values(S.pi).filter((i) => i.customer === q.get('customer')) });
    if (p === 'payment_intents') {
      if (S.pm[f.get('payment_method')].kind === 'no') return keep({ error: { type: 'card_error', code: 'card_declined', decline_code: 'insufficient_funds', message: 'Your card has insufficient funds.' } }, 402);
      const amount = Number(f.get('amount')), i = { id: nid('pi'), status: 'requires_capture', amount, amount_capturable: amount, amount_received: 0, customer: f.get('customer'), payment_method: f.get('payment_method'), metadata: meta(f),
        latest_charge: { id: nid('ch'), payment_method_details: { card: { capture_before: Math.floor(Date.now() / 1000) + 4.75 * 86400 } } } };
      S.pi[i.id] = i; return keep(i);
    }
    if ((x = /^payment_intents\/(\w+)(?:\/(capture|cancel))?$/.exec(p))) {
      const i = S.pi[x[1]];
      if (x[2] === 'capture') { const a = Number(f.get('amount_to_capture')); if (i.status !== 'requires_capture') return bad('This PaymentIntent could not be captured because it has a status of ' + i.status + '.'); if (a > i.amount_capturable) return bad('You cannot capture more than was held.'); i.status = 'succeeded'; i.amount_received = a; i.amount_capturable = 0; return keep(i); }
      if (x[2] === 'cancel') { if (i.status !== 'requires_capture') return bad('You cannot cancel this PaymentIntent because it has a status of ' + i.status + '.'); i.status = 'canceled'; i.amount_capturable = 0; return keep(i); }
      return reply(i);
    }
    if (p === 'invoiceitems' && m === 'GET') return reply({ data: S.ii.filter((l) => l.customer === q.get('customer') && !l.invoice) });
    if (p === 'invoiceitems') { const l = { id: nid('ii'), customer: f.get('customer'), amount: Number(f.get('amount')), description: f.get('description'), metadata: meta(f), invoice: null }; S.ii.push(l); return keep(l); }
    if (p === 'invoices' && m === 'GET') return reply({ data: Object.values(S.inv).filter((i) => i.customer === q.get('customer') && (!q.get('status') || i.status === q.get('status'))) });
    if (p === 'invoices') { const id = nid('in'), lines = S.ii.filter((l) => l.customer === f.get('customer') && !l.invoice); lines.forEach((l) => { l.invoice = id; }); const total = lines.reduce((a, l) => a + l.amount, 0); S.inv[id] = { id, status: 'draft', customer: f.get('customer'), collection_method: f.get('collection_method'), metadata: meta(f), amount_due: total, amount_remaining: total, amount_paid: 0, lines }; return keep(Object.assign({}, S.inv[id], { lines: undefined })); }
    if ((x = /^invoices\/(\w+)(?:\/(finalize|pay))?$/.exec(p))) {
      const i = S.inv[x[1]], out = () => Object.assign({}, i, { lines: undefined });
      if (!i) return reply({ error: { code: 'resource_missing', message: 'No such invoice' } }, 404);
      if (x[2] === 'finalize') { i.status = 'open'; return keep(out()); }
      if (x[2] === 'pay') { if (i.status !== 'open') return bad('Invoice is already ' + i.status); if (S.pm[f.get('payment_method') || S.cus[i.customer].invoice_settings.default_payment_method].kind !== 'good') return keep({ error: { type: 'card_error', code: 'card_declined', decline_code: 'insufficient_funds', message: 'Your card has insufficient funds.' } }, 402); i.status = 'paid'; i.amount_paid = i.amount_due; i.amount_remaining = 0; return keep(out()); }
      if (m === 'POST') { Object.assign(i.metadata, meta(f)); return keep(out()); }
      return reply(out());
    }
    return reply({ error: { message: 'unmocked stripe ' + m + ' ' + p } }, 500);
  }
  return { S, stripe, newPm };
}
