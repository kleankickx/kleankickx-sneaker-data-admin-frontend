import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../lib/auth-context";
import { apiError } from "../lib/jobs";
import {
  bankPairs, batchAction, cedis, getBank, getBatch, getBatches, getBuyers, getEconomics, getFractions, getLot, getLots,
  getOutputs, getStock, GRADES, lotAction, MATERIALS, newBatch, newBuyer, newLot, routePair, sellOutput,
} from "../lib/kicksctrl";
import type { BankedPair, Batch, Buyer, Economics, Fraction, Lot, Output, Stock } from "../lib/kicksctrl";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "bank", label: "Bank pairs" },
  { key: "lots", label: "Lots" },
  { key: "batches", label: "Process batches" },
  { key: "buyers", label: "Buyers & sales" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const input = "rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm";
const btn = "rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40";
const btnGhost = "rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-900 disabled:opacity-40";
const card = "rounded-2xl border border-gray-200 bg-white p-4";
const label = (m: string) => m.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/**
 * Kicks CTRL: pairs handed over for reuse or recycling, the lots they travel in, what each
 * lot broke down into, the process batches (mass balanced) and the buyers of the output.
 */
export default function KicksCtrlPage() {
  const { can } = useAuth();
  const canRun = can("manage_kicksctrl");
  const [tab, setTab] = useState<Tab>("overview");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const run: Run = useCallback(async (action, done) => {
    try {
      const r = await action();
      setError("");
      if (done) setNote(typeof done === "function" ? done(r) : done);
      return r;
    } catch (err) {
      setError(apiError(err, "That didn't work. Try again."));
      setNote("");
      return undefined;
    }
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Kicks CTRL</h1>
        <p className="mt-1 text-sm text-gray-500">
          Pairs that can't be worn again, from hand-over to recycled material sold to a buyer.
        </p>
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Kicks CTRL sections">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => { setTab(t.key); setError(""); setNote(""); }}
              aria-current={tab === t.key ? "page" : undefined}
              className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tab === t.key ? "bg-gray-900 text-white" : "bg-white text-gray-700 border border-gray-200"}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {note && <p className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">{note}</p>}
        <div className="mt-6">
          {tab === "overview" && <Overview run={run} />}
          {tab === "bank" && <BankTab run={run} canRun={canRun} />}
          {tab === "lots" && <LotsTab run={run} canRun={canRun} />}
          {tab === "batches" && <BatchesTab run={run} canRun={canRun} />}
          {tab === "buyers" && <BuyersTab run={run} canRun={canRun} />}
        </div>
      </main>
    </div>
  );
}

type Run = <T>(action: () => Promise<T>, done?: string | ((r: T) => string)) => Promise<T | undefined>;

function Stat({ label: l, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={card}>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{l}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{value}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function Overview({ run }: { run: Run }) {
  const [econ, setEcon] = useState<Economics | null>(null);
  const [stock, setStock] = useState<Stock | null>(null);
  useEffect(() => {
    run(() => Promise.all([getEconomics(), getStock()])).then((r) => {
      if (r) { setEcon(r[0]); setStock(r[1]); }
    });
  }, [run]);
  if (!econ || !stock) return <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />;
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pairs handed over" value={String(econ.pairs_banked)}
          hint={`${econ.pairs_by_route.reuse ?? 0} reuse · ${econ.pairs_by_route.review ?? 0} review · ${econ.pairs_by_route.feedstock ?? 0} feedstock`} />
        <Stat label="Feedstock received" value={`${econ.received_kg} kg`} hint={`${econ.sold_kg} kg sold as material`} />
        <Stat label="Recovery" value={econ.recovery_pct == null ? "—" : `${econ.recovery_pct}%`} hint="Output ÷ input, closed batches" />
        <Stat label="Margin per kg" value={cedis(econ.margin_per_kg_pesewas)}
          hint={`${cedis(econ.gate_fees_pesewas)} gate fees + ${cedis(econ.sales_pesewas)} sales − ${cedis(econ.process_cost_pesewas)} cost`} />
      </div>
      <section className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-gray-900">Material bank</h2>
          <p className="text-sm text-gray-500">
            Estimates come from each pair's material map. Accuracy after break-down:{" "}
            <b>{stock.avg_estimate_accuracy_pct == null ? "no lots broken down yet" : `${stock.avg_estimate_accuracy_pct}%`}</b>
          </p>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-gray-500">
              <tr><th className="py-2">Material</th><th>Estimated (not broken down)</th><th>Weighed fractions in stock</th><th>Output not sold</th></tr>
            </thead>
            <tbody>
              {stock.rows.map((r) => (
                <tr key={r.material} className="border-t border-gray-100 tabular-nums">
                  <td className="py-2 font-medium">{label(r.material)}</td>
                  <td>{r.estimated_kg} kg</td><td>{r.fractions_kg} kg</td><td>{r.output_unsold_kg} kg</td>
                </tr>
              ))}
              {stock.rows.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-gray-500">Nothing in the bank yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function BankTab({ run, canRun }: { run: Run; canRun: boolean }) {
  const [ids, setIds] = useState("");
  const [route, setRoute] = useState("");
  const [rows, setRows] = useState<BankedPair[]>([]);
  const [filter, setFilter] = useState("review");
  const load = useCallback(() => run(() => getBank(filter)).then((r) => r && setRows(r)), [run, filter]);
  useEffect(() => { load(); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const list = ids.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    const r = await run(() => bankPairs(list, route), (res) =>
      `${res.banked.length} handed over.` + (res.already_banked.length ? ` Already handed over before: ${res.already_banked.join(", ")}.` : ""));
    if (r) {
      setIds("");
      load();
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      {canRun && (
        <form onSubmit={submit} className={`${card} space-y-3`}>
          <h2 className="text-base font-semibold text-gray-900">Hand pairs to Kicks CTRL</h2>
          <p className="text-sm text-gray-500">
            Each pair is handed over once. Its condition decides the route: good or better to reuse, fair to a hand check, poor to feedstock.
          </p>
          <label className="block text-sm font-medium text-gray-700" htmlFor="kc-ids">Pair IDs</label>
          <textarea id="kc-ids" rows={5} value={ids} onChange={(e) => setIds(e.target.value)} className={`${input} w-full`}
            placeholder="KKX-PAIR-00000123, KKX-PAIR-00000124" />
          <label className="block text-sm font-medium text-gray-700" htmlFor="kc-route">Route</label>
          <select id="kc-route" value={route} onChange={(e) => setRoute(e.target.value)} className={`${input} w-full`}>
            <option value="">By condition (recommended)</option>
            <option value="reuse">Reuse</option><option value="review">Hand check</option><option value="feedstock">Feedstock</option>
          </select>
          <button type="submit" className={btn} disabled={!ids.trim()}>Hand over</button>
        </form>
      )}
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-gray-900">Handed-over pairs</h2>
          <select aria-label="Show route" value={filter} onChange={(e) => setFilter(e.target.value)} className={input}>
            <option value="review">Waiting for a hand check</option><option value="feedstock">Feedstock</option>
            <option value="reuse">Reuse</option><option value="">All</option>
          </select>
        </div>
        <ul className="mt-3 divide-y divide-gray-100">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <b>{[p.brand, p.model].filter(Boolean).join(" ") || p.pair_id}</b>
                <span className="text-gray-500"> · {p.pair_id} · {label(p.condition)} · {p.lot ?? label(p.route)}</span>
              </span>
              {canRun && p.route === "review" && (
                <span className="flex gap-2">
                  <button type="button" className={btnGhost} onClick={() => run(() => routePair(p.id, "reuse"), "Sent to reuse.").then(load)}>Reuse</button>
                  <button type="button" className={btnGhost} onClick={() => run(() => routePair(p.id, "feedstock"), "Added to the open lot.").then(load)}>Feedstock</button>
                </span>
              )}
            </li>
          ))}
          {rows.length === 0 && <li className="py-6 text-center text-sm text-gray-500">No pairs here.</li>}
        </ul>
      </section>
    </div>
  );
}

function LotsTab({ run, canRun }: { run: Run; canRun: boolean }) {
  const [lots, setLots] = useState<Lot[]>([]);
  const [open, setOpen] = useState<Lot | null>(null);
  const [form, setForm] = useState<Record<string, string>>({ material: "rubber", grade: "b" });
  const load = useCallback(() => run(() => getLots()).then((r) => r && setLots(r)), [run]);
  useEffect(() => { load(); }, [load]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function act(action: "seal" | "receive" | "fractions", body: object, done: string) {
    if (!open) return;
    const r = await run(() => lotAction(open.id, action, body), done);
    if (r) { setOpen(r); load(); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section className={card}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Feedstock lots</h2>
          {canRun && <button type="button" className={btnGhost} onClick={() => run(() => newLot(), "New lot open.").then(load)}>New lot</button>}
        </div>
        <ul className="mt-3 space-y-2">
          {lots.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => run(() => getLot(l.id)).then((r) => r && setOpen(r))}
                className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${open?.id === l.id ? "border-gray-900" : "border-gray-200"}`}>
                <b>{l.code}</b> · {l.status_label}
                <span className="block text-xs text-gray-500">{l.pairs} pairs{l.extra_pairs ? ` + ${l.extra_pairs} uncaptured` : ""}{l.received_kg ? ` · ${l.received_kg} kg` : ""}</span>
              </button>
            </li>
          ))}
          {lots.length === 0 && <li className="py-6 text-center text-sm text-gray-500">No lots yet. Handing over a feedstock pair opens one.</li>}
        </ul>
      </section>

      {open ? (
        <section className={`${card} space-y-4`}>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{open.code}</h2>
            <p className="text-sm text-gray-500">{open.status_label} · from {open.source} · gate fee {cedis(open.gate_fee_pesewas)}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Estimated materials</h3>
              <ul className="mt-1 text-sm tabular-nums">
                {Object.entries(open.estimate).map(([m, v]) => <li key={m}>{label(m)}: {v} kg</li>)}
              </ul>
            </div>
            {open.accuracy && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Estimate vs weighed · {open.accuracy.accuracy_pct}% accurate</h3>
                <ul className="mt-1 text-sm tabular-nums">
                  {open.accuracy.rows.map((r) => <li key={r.material}>{label(r.material)}: {r.estimated_kg} → {r.actual_kg} kg</li>)}
                </ul>
              </div>
            )}
          </div>

          {canRun && open.status === "open" && (
            <button type="button" className={btn} onClick={() => act("seal", {}, "Sealed. Ready to send.")}>Seal lot</button>
          )}
          {canRun && (open.status === "open" || open.status === "sealed") && (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("receive", {
              received_kg: form.received_kg, extra_pairs: form.extra_pairs || 0, extra_kg: form.extra_kg || 0,
              gate_fee_pesewas: form.gate_fee ? Math.round(Number(form.gate_fee) * 100) : undefined }, "Received and weighed."); }}>
              <Field id="rk" label="Weighed (kg)"><input id="rk" required inputMode="decimal" className={`${input} w-28`} onChange={set("received_kg")} /></Field>
              <Field id="ep" label="Uncaptured pairs"><input id="ep" inputMode="numeric" className={`${input} w-24`} onChange={set("extra_pairs")} /></Field>
              <Field id="ek" label="Their kg"><input id="ek" inputMode="decimal" className={`${input} w-24`} onChange={set("extra_kg")} /></Field>
              <Field id="gf" label="Gate fee (₵)"><input id="gf" inputMode="decimal" className={`${input} w-24`} onChange={set("gate_fee")} /></Field>
              <button type="submit" className={btn}>Receive</button>
            </form>
          )}
          {canRun && (open.status === "received" || open.status === "broken_down") && (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("fractions", {
              material: form.material, grade: form.grade, kg: form.kg }, "Fraction weighed in."); }}>
              <Field id="fm" label="Material"><select id="fm" value={form.material} onChange={set("material")} className={input}>{MATERIALS.map((m) => <option key={m} value={m}>{label(m)}</option>)}</select></Field>
              <Field id="fg" label="Grade"><select id="fg" value={form.grade} onChange={set("grade")} className={input}>{GRADES.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</select></Field>
              <Field id="fk" label="kg"><input id="fk" required inputMode="decimal" className={`${input} w-24`} onChange={set("kg")} /></Field>
              <button type="submit" className={btn}>Add fraction</button>
            </form>
          )}

          {open.fractions && open.fractions.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Fractions</h3>
              <ul className="mt-1 text-sm tabular-nums">
                {open.fractions.map((f) => <li key={f.id}>{f.code} · {label(f.material)} {f.grade.toUpperCase()} · {f.kg} kg ({f.left_kg} kg left)</li>)}
              </ul>
            </div>
          )}
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-gray-700">{open.pair_list?.length ?? 0} pairs in this lot</summary>
            <ul className="mt-2 text-sm text-gray-600">
              {open.pair_list?.map((p) => <li key={p.id}>{p.pair_id} · {[p.brand, p.model].filter(Boolean).join(" ")}</li>)}
            </ul>
          </details>
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center text-sm text-gray-500">Pick a lot.</p>
      )}
    </div>
  );
}

function Field({ id, label: l, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-gray-600">{l}</label>
      {children}
    </div>
  );
}

function BatchesTab({ run, canRun }: { run: Run; canRun: boolean }) {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [open, setOpen] = useState<Batch | null>(null);
  const [fractions, setFractions] = useState<Fraction[]>([]);
  const [form, setForm] = useState<Record<string, string>>({ material: "rubber", grade: "b", process: "shred and sort" });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const load = useCallback(() => {
    run(() => Promise.all([getBatches(), getFractions()])).then((r) => { if (r) { setBatches(r[0]); setFractions(r[1]); } });
  }, [run]);
  useEffect(() => { load(); }, [load]);

  async function act(action: "inputs" | "outputs" | "close", body: object, done: string) {
    if (!open) return;
    const r = await run(() => batchAction(open.id, action, body), done);
    if (r) { setOpen(r); load(); }
  }
  const mb = open?.mass_balance;

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section className={card}>
        <h2 className="text-base font-semibold text-gray-900">Process batches</h2>
        {canRun && (
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => newBatch(form.process), "Batch started.").then((b) => { if (b) { setOpen(b); load(); } }); }}>
            <label htmlFor="bp" className="sr-only">Process</label>
            <input id="bp" value={form.process} onChange={set("process")} className={`${input} min-w-0 flex-1`} />
            <button type="submit" className={btnGhost}>Start</button>
          </form>
        )}
        <ul className="mt-3 space-y-2">
          {batches.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => run(() => getBatch(b.id)).then((r) => r && setOpen(r))}
                className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${open?.id === b.id ? "border-gray-900" : "border-gray-200"}`}>
                <b>{b.code}</b> · {b.process} · {b.status === "closed" ? "closed" : "open"}
                <span className="block text-xs text-gray-500">{b.mass_balance.input_kg} kg in · {b.mass_balance.output_kg} kg out</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {open && mb ? (
        <section className={`${card} space-y-4`}>
          <h2 className="text-lg font-semibold text-gray-900">{open.code} · {open.process}</h2>
          <div className={`rounded-xl px-4 py-3 text-sm ${mb.balanced ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}>
            <b>Mass balance:</b> {mb.input_kg} kg in = {mb.output_kg} out + {mb.residue_kg} residue + {mb.loss_kg} loss
            {" "}· gap {mb.gap_kg} kg ({mb.gap_pct}%, limit {mb.tolerance_pct}%)
            {mb.recovery_pct != null && <> · recovery {mb.recovery_pct}%</>}
          </div>
          {canRun && open.status === "open" && (
            <>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("inputs", { fraction_id: form.fraction, kg: form.in_kg }, "Input added."); }}>
                <Field id="bf" label="Fraction in">
                  <select id="bf" required value={form.fraction ?? ""} onChange={set("fraction")} className={input}>
                    <option value="">Choose…</option>
                    {fractions.map((f) => <option key={f.id} value={f.id}>{f.code} · {label(f.material)} {f.grade.toUpperCase()} · {f.left_kg} kg left</option>)}
                  </select>
                </Field>
                <Field id="bk" label="kg"><input id="bk" required inputMode="decimal" className={`${input} w-24`} onChange={set("in_kg")} /></Field>
                <button type="submit" className={btnGhost}>Add input</button>
              </form>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("outputs", { material: form.material, grade: form.grade, kg: form.out_kg }, "Output recorded."); }}>
                <Field id="om" label="Output material"><select id="om" value={form.material} onChange={set("material")} className={input}>{MATERIALS.map((m) => <option key={m} value={m}>{label(m)}</option>)}</select></Field>
                <Field id="og" label="Grade"><select id="og" value={form.grade} onChange={set("grade")} className={input}>{GRADES.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</select></Field>
                <Field id="ok" label="kg"><input id="ok" required inputMode="decimal" className={`${input} w-24`} onChange={set("out_kg")} /></Field>
                <button type="submit" className={btnGhost}>Add output</button>
              </form>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("close", {
                residue_kg: form.residue || 0, loss_kg: form.loss || 0, cost_pesewas: form.cost ? Math.round(Number(form.cost) * 100) : undefined }, "Batch closed."); }}>
                <Field id="cr" label="Residue (kg)"><input id="cr" inputMode="decimal" className={`${input} w-24`} onChange={set("residue")} /></Field>
                <Field id="cl" label="Loss (kg)"><input id="cl" inputMode="decimal" className={`${input} w-24`} onChange={set("loss")} /></Field>
                <Field id="cc" label="Cost (₵)"><input id="cc" inputMode="decimal" className={`${input} w-24`} onChange={set("cost")} /></Field>
                <button type="submit" className={btn}>Close batch</button>
              </form>
            </>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">In</h3>
              <ul className="mt-1 text-sm tabular-nums">{open.inputs?.map((i, n) => <li key={n}>{i.fraction} ({i.lot}) · {label(i.material)} · {i.kg} kg</li>)}</ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Out</h3>
              <ul className="mt-1 text-sm tabular-nums">{open.outputs?.map((o) => <li key={o.id}>{o.code} · {label(o.material)} {o.grade.toUpperCase()} · {o.kg} kg{o.buyer ? ` · sold to ${o.buyer}` : ""}</li>)}</ul>
            </div>
          </div>
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center text-sm text-gray-500">Pick or start a batch.</p>
      )}
    </div>
  );
}

function BuyersTab({ run, canRun }: { run: Run; canRun: boolean }) {
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [form, setForm] = useState<Record<string, string>>({});
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const load = useCallback(() => {
    run(() => Promise.all([getBuyers(), getOutputs()])).then((r) => { if (r) { setBuyers(r[0]); setOutputs(r[1]); } });
  }, [run]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <h2 className="text-base font-semibold text-gray-900">Buyers</h2>
        {canRun && (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => newBuyer({ name: form.name, contact_name: form.contact, phone: form.phone }), "Buyer added.").then(load); }}>
            <Field id="bn" label="Company"><input id="bn" required className={input} onChange={set("name")} /></Field>
            <Field id="bc" label="Contact"><input id="bc" className={input} onChange={set("contact")} /></Field>
            <Field id="bph" label="Phone"><input id="bph" className={`${input} w-32`} onChange={set("phone")} /></Field>
            <button type="submit" className={btnGhost}>Add</button>
          </form>
        )}
        <ul className="divide-y divide-gray-100 text-sm">
          {buyers.map((b) => (
            <li key={b.id} className="py-2">
              <b>{b.name}</b> <span className="text-gray-500">· {b.purchases} purchase{b.purchases === 1 ? "" : "s"}</span>
              <span className="block break-all text-xs text-gray-500">Traceability link: <a className="underline" href={b.link} target="_blank" rel="noreferrer">{b.link}</a></span>
            </li>
          ))}
        </ul>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold text-gray-900">Output lots</h2>
        <p className="text-sm text-gray-500">Only outputs from closed, mass-balanced batches can be sold.</p>
        <ul className="mt-3 divide-y divide-gray-100 text-sm">
          {outputs.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><b>{o.code}</b> · {label(o.material)} {o.grade.toUpperCase()} · {o.kg} kg · {o.batch}</span>
              {o.buyer ? (
                <span className="text-gray-500">{o.buyer} · {cedis(o.price_pesewas)}</span>
              ) : canRun ? (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => sellOutput(o.id, form[`b${o.id}`], Math.round(Number(form[`p${o.id}`] || 0) * 100), ""), "Sold.").then(load); }}>
                  <label className="sr-only" htmlFor={`b${o.id}`}>Buyer</label>
                  <select id={`b${o.id}`} required className={input} onChange={set(`b${o.id}`)} defaultValue="">
                    <option value="">Buyer…</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <label className="sr-only" htmlFor={`p${o.id}`}>Price in cedis</label>
                  <input id={`p${o.id}`} placeholder="₵" inputMode="decimal" className={`${input} w-20`} onChange={set(`p${o.id}`)} />
                  <button type="submit" className={btnGhost}>Sell</button>
                </form>
              ) : null}
            </li>
          ))}
          {outputs.length === 0 && <li className="py-6 text-center text-gray-500">No output yet.</li>}
        </ul>
      </section>
    </div>
  );
}
