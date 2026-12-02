/**
 * Deudas entre dos (función pura, testeable).
 *  - byPerson: lo que le debo a cada una y lo que cada una me debe, SIN compensar.
 *  - pairs: lo que se deben dos integrantes entre sí, compensado (neto). Solo entre dos:
 *    nunca se compensan cadenas de tres o más.
 * Montos en centavos (enteros): se suman sin redondeos.
 */
/** Orden binario (igual que Postgres con uuid); localeCompare ignora los guiones en algunos idiomas. */
const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);

export type PendingTransfer = { juntada_id: string; currency: string; from_member: string; to_member: string; amount_cents: number };

export type PersonDebt = { other: string; currency: string; total: number; items: PendingTransfer[] };

/** `dir` = "owe": lo que yo le debo a cada una; "owed": lo que cada una me debe. */
export function byPerson(transfers: PendingTransfer[], me: string, dir: "owe" | "owed"): PersonDebt[] {
  const out = new Map<string, PersonDebt>();
  for (const t of transfers) {
    const mine = dir === "owe" ? t.from_member === me : t.to_member === me;
    if (!mine || t.amount_cents <= 0) continue;
    const other = dir === "owe" ? t.to_member : t.from_member;
    const k = `${other}|${t.currency}`;
    const p = out.get(k) ?? { other, currency: t.currency, total: 0, items: [] };
    p.total += t.amount_cents;
    p.items.push(t);
    out.set(k, p);
  }
  return [...out.values()].sort((a, b) => b.total - a.total);
}

export type Pair = {
  /** Las dos integrantes, en orden fijo (a < b). */
  a: string;
  b: string;
  currency: string;
  /** Todas las deudas entre las dos (las dos direcciones). */
  items: PendingTransfer[];
  aOwesB: number;
  bOwesA: number;
  /** Neto: quién le transfiere a quién (null si es $0). */
  payer: string | null;
  payee: string | null;
  net: number;
};

export function pairs(transfers: PendingTransfer[]): Pair[] {
  const out = new Map<string, Pair>();
  for (const t of transfers) {
    if (t.amount_cents <= 0 || t.from_member === t.to_member) continue;
    const [a, b] = [t.from_member, t.to_member].sort();
    const k = `${a}|${b}|${t.currency}`;
    const p = out.get(k) ?? { a, b, currency: t.currency, items: [], aOwesB: 0, bOwesA: 0, payer: null, payee: null, net: 0 };
    p.items.push(t);
    if (t.from_member === a) p.aOwesB += t.amount_cents;
    else p.bOwesA += t.amount_cents;
    out.set(k, p);
  }
  for (const p of out.values()) {
    const d = p.aOwesB - p.bOwesA;
    p.net = Math.abs(d);
    p.payer = d > 0 ? p.a : d < 0 ? p.b : null;
    p.payee = d > 0 ? p.b : d < 0 ? p.a : null;
    p.items.sort((x, y) => cmp(x.juntada_id, y.juntada_id) || cmp(x.from_member, y.from_member));
  }
  return [...out.values()].sort((x, y) => y.net - x.net);
}

/** Texto que firma las deudas de un par (igual que public.pair_key en la base, antes del md5). */
export function pairKeySource(items: PendingTransfer[]) {
  return [...items]
    .sort((x, y) => cmp(x.juntada_id, y.juntada_id) || cmp(x.from_member, y.from_member))
    .map((i) => `${i.juntada_id}:${i.from_member}:${i.to_member}:${i.amount_cents}`)
    .join(",");
}
