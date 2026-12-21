// A real Postgres with this site's tables, behind a small stand in for PostgREST (filters, embeds, upserts), for tests
// that run the server. Used by once.test.mjs. (desk, signup10 and signup50 each carry their own older copy of this.)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad identifier ' + s); return '"' + s + '"'; };
function splitTop(s) { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; }

// Empties the database at `url`, makes every table from supabase/, and answers PostgREST requests. Returns null when the
// pg package is not installed. `files` are run after schema.sql.
export async function pgRest(url, files = ['crm.sql', 'crm.sql']) {
  let pg;
  try { pg = require('pg'); } catch (e) { return null; }
  pg.types.setTypeParser(1082, (v) => v); // dates as YYYY-MM-DD, like PostgREST
  pg.types.setTypeParser(1182, (v) => (v === '{}' ? [] : v.slice(1, -1).split(','))); // date lists too
  pg.types.setTypeParser(20, (v) => Number(v)); // bigint ids as numbers, like PostgREST
  pg.types.setTypeParser(1700, (v) => Number(v)); // numeric as a number, like PostgREST
  pg.types.setTypeParser(1184, (v) => { let t = v.replace(' ', 'T'); if (/[+-]\d\d$/.test(t)) t += ':00'; return t; }); // timestamps like PostgREST: 2026-11-09T19:08:46.01592+00:00
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query("set timezone = 'UTC'");
  await db.query('drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop schema if exists storage cascade;');
  await db.query(`create schema auth; create schema storage;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text);
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    do $$ begin create role authenticated; exception when duplicate_object then null; end $$;`);
  await db.query(fs.readFileSync(path.join(ROOT, 'supabase/schema.sql'), 'utf8'));
  for (const f of files) await db.query(fs.readFileSync(path.join(ROOT, 'supabase', f), 'utf8'));

  const cols = {};
  for (const r of (await db.query(`select table_name, column_name from information_schema.columns where table_schema = 'public'`)).rows) (cols[r.table_name] ||= new Set()).add(r.column_name);
  const FK = { customers: 'customer_id', routes: 'route_id', staff: 'staff_id', stops: 'stop_id' };
  function selectSql(table, sel, alias) {
    const parts = splitTop(sel || '*').map((p) => p.trim()).filter(Boolean);
    return parts.map((p) => {
      const m = /^(?:([a-z_]+):)?([a-z_]+)\((.*)\)$/s.exec(p);
      if (m) {
        const name = m[1] || m[2], t = m[2], sub = 'e_' + t + '_' + Math.random().toString(36).slice(2, 7);
        const fk = FK[t];
        if (!cols[table].has(fk)) throw new Error('no relation ' + table + ' -> ' + t);
        return `(select row_to_json(x) from (select ${selectSql(t, m[3], sub)} from ${ident(t)} ${sub} where ${sub}.id = ${alias}.${ident(fk)}) x) as ${ident(name)}`;
      }
      if (p === '*') return alias + '.*';
      if (!cols[table].has(p)) throw new Error('no column ' + table + '.' + p);
      return alias + '.' + ident(p);
    }).join(', ');
  }
  function cond(col, expr, vals, alias) {
    const i = expr.indexOf('.');
    const op = expr.slice(0, i), v = decodeURIComponent(expr.slice(i + 1));
    const c = alias + '.' + ident(col);
    const add = (x) => { vals.push(x); return '$' + vals.length; };
    if (op === 'eq') return `${c} = ${add(v)}`;
    if (op === 'neq') return `${c} <> ${add(v)}`;
    if (op === 'lt') return `${c} < ${add(v)}`;
    if (op === 'lte') return `${c} <= ${add(v)}`;
    if (op === 'gt') return `${c} > ${add(v)}`;
    if (op === 'gte') return `${c} >= ${add(v)}`;
    if (op === 'ilike') return `${c}::text ilike ${add(v.replace(/\*/g, '%'))}`;
    if (op === 'is') return `${c} is ${({ null: 'null', true: 'true', false: 'false' })[v]}`;
    if (op === 'not' && v === 'is.null') return `${c} is not null`;
    if (op === 'cs') return `${c} @> ${add(v)}`;
    if (op === 'in') return `${c}::text = any(${add(v.replace(/^\(|\)$/g, '').split(','))})`;
    throw new Error('op ' + op);
  }
  function whereSql(table, params, vals, alias) {
    const w = [];
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
      if (k === 'or') {
        const inner = decodeURIComponent(v).replace(/^\(|\)$/g, '');
        w.push('(' + splitTop(inner).map((p) => { const i = p.indexOf('.'); return cond(p.slice(0, i), p.slice(i + 1), vals, alias); }).join(' or ') + ')');
      } else w.push(cond(k, v, vals, alias));
    }
    return w.length ? ' where ' + w.join(' and ') : '';
  }
  function orderSql(o, alias) {
    if (!o) return '';
    return ' order by ' + o.split(',').map((p) => { const [c, ...mods] = p.split('.'); return alias + '.' + ident(c) + (mods.includes('desc') ? ' desc' : ' asc') + (mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : ''); }).join(', ');
  }
  async function rest(method, rel, body, prefer) {
    const [table, qs] = rel.split('?');
    // Like PostgREST, a raw + in the query string means a space, so an unencoded timestamp fails here too.
    const params = [...new URLSearchParams(qs || '')].map(([k, v]) => [k, encodeURIComponent(v)]);
    const get = (k) => { const p = params.find((x) => x[0] === k); return p ? decodeURIComponent(p[1]) : null; };
    if (!cols[table]) throw new Error('no table ' + table);
    const vals = [];
    const ret = /return=representation/.test(prefer || '');
    if (method === 'GET') {
      const sql = `select ${selectSql(table, get('select'), 't0')} from ${ident(table)} t0${whereSql(table, params, vals, 't0')}${orderSql(get('order'), 't0')}${get('limit') ? ' limit ' + parseInt(get('limit'), 10) : ''}${get('offset') ? ' offset ' + parseInt(get('offset'), 10) : ''}`;
      return (await db.query(sql, vals)).rows;
    }
    if (method === 'POST') {
      const rows = Array.isArray(body) ? body : [body];
      const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      const valuesSql = rows.map((r) => '(' + keys.map((k) => { vals.push(r[k] === undefined ? null : (Array.isArray(r[k]) ? r[k] : r[k])); return '$' + vals.length; }).join(',') + ')').join(',');
      let sql = `insert into ${ident(table)} (${keys.map(ident).join(',')}) values ${valuesSql}`;
      const oc = get('on_conflict');
      if (oc) {
        if (/ignore-duplicates/.test(prefer || '')) sql += ` on conflict (${oc.split(',').map(ident).join(',')}) do nothing`;
        else if (/merge-duplicates/.test(prefer || '')) sql += ` on conflict (${oc.split(',').map(ident).join(',')}) do update set ${keys.map((k) => ident(k) + ' = excluded.' + ident(k)).join(', ')}`;
      }
      const r = await db.query(sql + (ret ? ' returning *' : ''), vals);
      return ret ? r.rows : null;
    }
    if (method === 'PATCH') {
      const keys = Object.keys(body);
      const sets = keys.map((k) => { vals.push(body[k]); return ident(k) + ' = $' + vals.length; }).join(', ');
      const r = await db.query(`update ${ident(table)} t0 set ${sets}${whereSql(table, params, vals, 't0')}${ret ? ' returning t0.*' : ''}`, vals);
      return ret ? r.rows : null;
    }
    if (method === 'DELETE') { await db.query(`delete from ${ident(table)} t0${whereSql(table, params, vals, 't0')}`, vals); return null; }
  }
  return { db, rest };
}
