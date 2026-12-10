import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../lib/auth-context";
import { apiError } from "../lib/jobs";
import {
  activateMethodology, getAccounts, getCertificates, getClaims, getMethodologies, getSummary, issueCertificate,
  newAccount, retireCertificate, sweepClaims, transferCertificate, verifyClaims,
} from "../lib/registry";
import type { Account, Certificate, Claim, Methodology, Totals } from "../lib/registry";

const TABS = [
  { key: "claims", label: "Claims" },
  { key: "certificates", label: "Certificates" },
  { key: "methodologies", label: "Methodologies" },
] as const;
type Tab = (typeof TABS)[number]["key"];
type Run = <T>(action: () => Promise<T>, done?: string | ((r: T) => string)) => Promise<T | undefined>;

const input = "rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm";
const btn = "rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40";
const btnGhost = "rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-900 disabled:opacity-40";
const card = "rounded-2xl border border-gray-200 bg-white p-4";
const KIND: Record<string, string> = { life_extension: "Life extension", material_recovery: "Material recovery" };
const day = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

/**
 * The registry: claims raised from delivered Kleans and sold Kicks CTRL output, signed off by a
 * verifier who didn't raise them, then issued as serial-numbered certificates to transfer or retire.
 */
export default function RegistryPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("claims");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [totals, setTotals] = useState<Totals | null>(null);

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
  const refreshTotals = useCallback(() => {
    getSummary().then((s) => setTotals(s.totals)).catch(() => setTotals(null));
  }, []);
  useEffect(() => { refreshTotals(); }, [refreshTotals]);

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="mx-auto max-w-[1300px] px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Registry</h1>
        <p className="mt-1 text-sm text-gray-500">
          Verified impact, counted once. Public lookup at <a className="underline" href="/r/" target="_blank" rel="noreferrer">/r/</a>.
        </p>
        {totals && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {Object.entries(totals).map(([kind, t]) => (
              <div key={kind} className={card}>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{KIND[kind] ?? kind}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{t.active} <span className="text-base font-normal text-gray-500">{t.unit || "units"} active</span></p>
                <p className="text-xs text-gray-500">{t.issued} issued · {t.retired} retired · {t.in_pipeline} waiting in claims</p>
              </div>
            ))}
          </div>
        )}
        <nav className="mt-6 flex flex-wrap gap-2" aria-label="Registry sections">
          {TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => { setTab(t.key); setError(""); setNote(""); }}
              aria-current={tab === t.key ? "page" : undefined}
              className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tab === t.key ? "bg-gray-900 text-white" : "bg-white text-gray-700 border border-gray-200"}`}>
              {t.label}
            </button>
          ))}
        </nav>
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {note && <p className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">{note}</p>}
        <div className="mt-6">
          {tab === "claims" && <ClaimsTab run={run} canIssue={can("issue_certificates")} canVerify={can("verify_claims")} onChange={refreshTotals} />}
          {tab === "certificates" && <CertificatesTab run={run} canIssue={can("issue_certificates")} onChange={refreshTotals} />}
          {tab === "methodologies" && <MethodologiesTab run={run} canManage={can("manage_methodologies")} />}
        </div>
      </main>
    </div>
  );
}

function ClaimsTab({ run, canIssue, canVerify, onChange }: { run: Run; canIssue: boolean; canVerify: boolean; onChange: () => void }) {
  const [status, setStatus] = useState("pending");
  const [claims, setClaims] = useState<Claim[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const load = useCallback(() => {
    run(() => getClaims(status)).then((r) => { if (r) { setClaims(r); setPicked(new Set()); } });
  }, [run, status]);
  useEffect(() => { load(); }, [load]);
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const after = () => { load(); onChange(); };

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Show
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={input}>
            <option value="pending">Waiting for a verifier</option><option value="verified">Verified, not issued</option>
            <option value="certified">Certified</option><option value="rejected">Rejected</option><option value="">All</option>
          </select>
        </label>
        {canIssue && (
          <button type="button" className={btnGhost} onClick={() => run(() => sweepClaims(), (r) => `${r.raised} new claim${r.raised === 1 ? "" : "s"} from delivered pairs.`).then(after)}>
            Raise claims for delivered pairs
          </button>
        )}
      </div>

      {canVerify && status === "pending" && claims.length > 0 && (
        <div className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-gray-50 p-3">
          <p className="w-full text-sm text-gray-600">Check each claim's evidence, tick the ones that hold up, then sign them off as one round. You can't sign off a claim you raised.</p>
          <label className="sr-only" htmlFor="rej">Reason (needed to reject)</label>
          <input id="rej" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Note (needed to reject)" className={`${input} min-w-0 flex-1`} />
          <button type="button" className={btn} disabled={!picked.size}
            onClick={() => run(() => verifyClaims([...picked], true, reason), (r) => `Signed off in ${r.round}.`).then(after)}>
            Sign off {picked.size || ""}
          </button>
          <button type="button" className={btnGhost} disabled={!picked.size}
            onClick={() => run(() => verifyClaims([...picked], false, reason), "Rejected.").then(after)}>
            Reject
          </button>
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-gray-500">
            <tr><th className="w-8 py-2" /><th>Source</th><th>Impact</th><th>Evidence</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {claims.map((c) => (
              <tr key={c.id} className="border-t border-gray-100 align-top">
                <td className="py-2">
                  {canVerify && c.status === "pending" && (
                    <input type="checkbox" aria-label={`Pick claim ${c.source_ref}`} checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                  )}
                </td>
                <td className="py-2"><b>{c.source_ref}</b><span className="block text-xs text-gray-500">{KIND[c.kind]} · {c.methodology}</span></td>
                <td className="py-2 tabular-nums">{c.quantity} {c.unit}</td>
                <td className="py-2 text-xs text-gray-600"><Evidence e={c.evidence} /></td>
                <td className="py-2">
                  {c.status_label}
                  {c.verified_by && <span className="block text-xs text-gray-500">{c.verified_by} · {c.round} · {day(c.verified_at)}</span>}
                  {c.verifier_note && <span className="block text-xs text-gray-500">“{c.verifier_note}”</span>}
                  {c.certificates.length > 0 && <span className="block text-xs text-gray-500">{c.certificates.join(", ")}</span>}
                </td>
                <td className="py-2 text-right">
                  {canIssue && c.status === "verified" && (
                    <button type="button" className={btnGhost} onClick={() => run(() => issueCertificate(c.id), (r) => `Issued ${r.code}.`).then(after)}>Issue</button>
                  )}
                </td>
              </tr>
            ))}
            {claims.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-gray-500">No claims here.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Evidence({ e }: { e: Record<string, unknown> }) {
  const show = (k: string) => e[k] !== undefined && e[k] !== null && k !== "methodology" && k !== "factor" && k !== "mass_balance";
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-2">
      {Object.keys(e).filter(show).map((k) => (
        <div key={k} className="contents">
          <dt className="text-gray-500">{k.replace(/_/g, " ")}</dt>
          <dd>{typeof e[k] === "boolean" ? (e[k] ? "yes" : "no") : String(e[k])}</dd>
        </div>
      ))}
    </dl>
  );
}

function CertificatesTab({ run, canIssue, onChange }: { run: Run; canIssue: boolean; onChange: () => void }) {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Certificate | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const load = useCallback((query = "") => {
    run(() => Promise.all([getCertificates(query), getAccounts()])).then((r) => { if (r) { setCerts(r[0]); setAccounts(r[1]); } });
  }, [run]);
  useEffect(() => { load(); }, [load]);
  const units = (v?: string) => (v ? Number(v) : undefined);
  const after = (c?: Certificate) => { if (c) setOpen(c); load(q); onChange(); };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
      <section className={card}>
        <form className="flex gap-2" role="search" onSubmit={(e) => { e.preventDefault(); load(q); }}>
          <label htmlFor="cq" className="sr-only">Serial</label>
          <input id="cq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a serial: FTR-2026-000001" className={`${input} min-w-0 flex-1`} />
          <button type="submit" className={btnGhost}>Find</button>
        </form>
        <ul className="mt-3 divide-y divide-gray-100 text-sm">
          {certs.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpen(c)} className={`w-full py-2 text-left ${open?.id === c.id ? "font-semibold" : ""}`}>
                {c.code} · {c.units} {c.unit} · {c.owner}
                <span className={`ml-2 rounded-md px-1.5 py-0.5 text-xs ${c.status === "retired" ? "bg-gray-100 text-gray-600" : "bg-green-50 text-green-800"}`}>{c.status}</span>
              </button>
            </li>
          ))}
          {certs.length === 0 && <li className="py-6 text-center text-gray-500">No certificates.</li>}
        </ul>
      </section>

      {open ? (
        <section className={`${card} space-y-4`}>
          <div>
            <h2 className="text-base font-semibold text-gray-900">{open.code}</h2>
            <p className="text-sm text-gray-500">{open.units} {open.unit} · {KIND[open.kind]} · {open.methodology} · evidence {open.source_ref}</p>
            <p className="text-sm text-gray-500">Held by {open.owner}{open.retired_for && ` · retired for ${open.retired_for} on ${day(open.retired_at)}`}</p>
          </div>
          {canIssue && open.status === "active" && (
            <>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => transferCertificate(open.id, form.to, units(form.tu)), (r) => `Transferred ${r.code}.`).then(after); }}>
                <div className="flex flex-col gap-1">
                  <label htmlFor="to" className="text-xs font-medium text-gray-600">Transfer to</label>
                  <select id="to" required className={input} onChange={set("to")} defaultValue="">
                    <option value="">Account…</option>
                    {accounts.filter((a) => a.id !== open.owner_id).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="tu" className="text-xs font-medium text-gray-600">Units (blank = all)</label>
                  <input id="tu" inputMode="numeric" className={`${input} w-24`} onChange={set("tu")} />
                </div>
                <button type="submit" className={btnGhost}>Transfer</button>
              </form>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => newAccount(form.acc || ""), "Account added.").then(() => load(q)); }}>
                <div className="flex flex-col gap-1">
                  <label htmlFor="acc" className="text-xs font-medium text-gray-600">New account</label>
                  <input id="acc" className={input} onChange={set("acc")} placeholder="Company name" />
                </div>
                <button type="submit" className={btnGhost}>Add</button>
              </form>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => retireCertificate(open.id, form.rf || "", units(form.ru), form.rr || ""), (r) => `Retired ${r.code}.`).then(after); }}>
                <div className="flex flex-col gap-1">
                  <label htmlFor="rf" className="text-xs font-medium text-gray-600">Retire for (shown publicly)</label>
                  <input id="rf" required className={input} onChange={set("rf")} />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="ru" className="text-xs font-medium text-gray-600">Units</label>
                  <input id="ru" inputMode="numeric" className={`${input} w-20`} onChange={set("ru")} />
                </div>
                <button type="submit" className={btn}>Retire</button>
              </form>
            </>
          )}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">History</h3>
            <ol className="mt-1 space-y-1 text-sm">
              {open.events.map((ev, i) => (
                <li key={i}>{day(ev.at)} · {ev.kind} {ev.units} {ev.from ? `from ${ev.from} ` : ""}{ev.to ? `to ${ev.to} ` : ""}{ev.note && `· ${ev.note}`}{ev.by && ` · ${ev.by}`}</li>
              ))}
              {open.parent && <li className="text-gray-500">Split from {open.parent}</li>}
            </ol>
          </div>
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center text-sm text-gray-500">Pick a certificate.</p>
      )}
    </div>
  );
}

function MethodologiesTab({ run, canManage }: { run: Run; canManage: boolean }) {
  const [rows, setRows] = useState<Methodology[]>([]);
  const load = useCallback(() => { run(() => getMethodologies()).then((r) => r && setRows(r)); }, [run]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {rows.map((m) => (
        <section key={m.id} className={card}>
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base font-semibold text-gray-900">{m.code} v{m.version} · {m.title}</h2>
            <span className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${m.status === "active" ? "bg-green-50 text-green-800" : "bg-gray-100 text-gray-600"}`}>{m.status}</span>
          </div>
          <p className="mt-2 text-sm text-gray-700">{m.summary}</p>
          <p className="mt-1 text-xs text-gray-500">{KIND[m.kind]} · {m.factor} {m.unit} per {m.kind === "life_extension" ? "pair" : "kg"} · {m.claims} claims{m.source && ` · ${m.source}`}</p>
          {canManage && m.status !== "active" && (
            <button type="button" className={`${btnGhost} mt-3`} onClick={() => run(() => activateMethodology(m.id), `${m.code} v${m.version} is now active.`).then(load)}>
              Make active
            </button>
          )}
        </section>
      ))}
    </div>
  );
}
