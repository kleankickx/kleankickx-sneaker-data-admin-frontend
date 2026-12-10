import { useCallback, useEffect, useMemo, useState } from "react";

import { useAuth } from "../lib/auth-context";
import {
  apiError, confirmMaterial, decideDamage, getJob, getJobBoard, moveJob, openWorkOrder, recordQc, saveScore, STAGES,
} from "../lib/jobs";
import { MATERIALS } from "../lib/kicksctrl";
import type { JobDetail, JobPairRow, Score } from "../lib/jobs";

const PARTS = ["upper", "midsole", "outsole", "structure"] as const;

function ago(value: string | null) {
  if (!value) return "";
  const mins = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (mins < 60) return `${mins} min`;
  const hours = Math.round(mins / 60);
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} d`;
}

/**
 * The workshop board: every KleanKickx order pair by stage, oldest move first,
 * with one pair's job open on the right to review scores, photos and history.
 */
export default function JobsPage() {
  const { can } = useAuth();
  const canWork = can("work_jobs");
  const [rows, setRows] = useState<JobPairRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    getJobBoard(search)
      .then(({ rows, counts }) => {
        setRows(rows);
        setCounts(counts);
        setError("");
      })
      .catch(() => setError("Couldn't load the workshop. Check your connection and try again."))
      .finally(() => setLoading(false));
  }, [search]);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 60000);
    return () => window.clearInterval(t);
  }, [load]);

  const byStage = useMemo(() => {
    const map: Record<string, JobPairRow[]> = {};
    for (const s of STAGES) map[s.key] = [];
    for (const r of rows) (map[r.stage] ??= []).push(r);
    return map;
  }, [rows]);

  async function open(id: string) {
    try {
      setSelected(await getJob(id));
    } catch (err) {
      setError(apiError(err, "Couldn't open that job."));
    }
  }

  function updated(job: JobDetail) {
    setSelected(job);
    load();
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Workshop</h1>
            <p className="mt-1 text-sm text-gray-500">
              KleanKickx order pairs by stage. {counts.awaiting_intake ?? 0} waiting for intake photos.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <span className="sr-only">Search</span>
            <input
              id="job-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order ref, label or brand"
              className="w-72 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
            />
          </label>
        </div>

        {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="grid min-w-0 grid-flow-col auto-cols-[minmax(200px,1fr)] gap-3 overflow-x-auto pb-2">
            {STAGES.map((s) => (
              <section key={s.key} aria-label={s.label} className="min-w-0 rounded-2xl border border-gray-200 bg-white">
                <h2 className="flex items-center justify-between border-b border-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                  {s.label}
                  <span className="rounded-md bg-gray-100 px-1.5 py-0.5 tabular-nums">{counts[s.key] ?? 0}</span>
                </h2>
                <ul className="space-y-2 p-2">
                  {loading && rows.length === 0 && <li className="h-14 animate-pulse rounded-xl bg-gray-100" />}
                  {(byStage[s.key] ?? []).map((r) => {
                    const dry = r.stage === "drying" && r.drying_until && new Date(r.drying_until) < new Date();
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => open(r.id)}
                          className={`w-full rounded-xl border px-3 py-2 text-left transition hover:border-gray-900 ${
                            selected?.id === r.id ? "border-gray-900 bg-gray-50" : "border-gray-200"
                          }`}
                        >
                          <p className="truncate text-sm font-semibold text-gray-900">
                            {[r.brand, r.model].filter(Boolean).join(" ") || r.pair_id}
                          </p>
                          <p className="truncate text-xs text-gray-500">
                            {r.service} · {r.order_ref} · {ago(r.stage_changed_at)}
                          </p>
                          {dry && <p className="mt-1 text-xs font-medium text-green-700">Dry · ready for QC</p>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          <aside className="min-w-0">
            {selected ? (
              <JobPanel job={selected} canWork={canWork} onChange={updated} onError={setError} />
            ) : (
              <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center text-sm text-gray-500">
                Pick a pair to see its photos, scores and history.
              </p>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

function ScoreCard({ label, score }: { label: string; score: Score | null }) {
  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="text-3xl font-semibold tabular-nums text-gray-900">{score ? score.overall : "—"}</p>
      {score && (
        <>
          <p className="text-xs text-gray-500">{score.source === "ai" ? "AI" : "Technician"} · {score.grade.replace("_", " ")}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-2 text-xs text-gray-600">
            {PARTS.map((p) => (
              <div key={p} className="flex justify-between">
                <dt className="capitalize">{p}</dt>
                <dd className="tabular-nums">{score[p] ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}

function JobPanel({
  job,
  canWork,
  onChange,
  onError,
}: {
  job: JobDetail;
  canWork: boolean;
  onChange: (j: JobDetail) => void;
  onError: (m: string) => void;
}) {
  const [moment, setMoment] = useState<"before" | "after">(job.scores.after ? "after" : "before");
  const [parts, setParts] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const after = job.after_photos.find((p) => p.angle === "overview");

  async function run(action: () => Promise<JobDetail>) {
    setBusy(true);
    try {
      onChange(await action());
      onError("");
    } catch (err) {
      onError(apiError(err, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  }

  function submitScore(e: React.FormEvent) {
    e.preventDefault();
    const values = Object.fromEntries(
      PARTS.filter((p) => parts[p] !== undefined && parts[p] !== "").map((p) => [p, Number(parts[p])]),
    );
    run(() => saveScore(job.id, moment, values, note)).then(() => {
      setParts({});
      setNote("");
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm" aria-label="Job details">
      <header>
        <p className="font-mono text-xs text-gray-500">
          {job.job_id} · pair {job.position} of {job.pairs_in_job}
        </p>
        <h2 className="text-lg font-semibold text-gray-900">{[job.brand, job.model].filter(Boolean).join(" ") || job.pair_id}</h2>
        <p className="text-sm text-gray-500">
          {job.service} · {job.stage_label}
          {job.rack_slot && ` · rack ${job.rack_slot}`}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-2">
        {[{ label: "Before", url: job.hero_before }, { label: "After", url: after?.url ?? null }].map((p) => (
          <figure key={p.label} className="overflow-hidden rounded-xl bg-gray-100">
            {p.url ? (
              <img src={p.url} alt={`${p.label} photo`} className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="flex aspect-[4/3] items-center justify-center text-xs text-gray-400">No photo yet</div>
            )}
            <figcaption className="px-2 py-1 text-xs font-medium text-gray-600">{p.label}</figcaption>
          </figure>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <ScoreCard label="Before" score={job.scores.before} />
        <ScoreCard label="After" score={job.scores.after} />
      </div>

      {canWork && (
        <form onSubmit={submitScore} className="space-y-2 rounded-xl bg-gray-50 p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-900">Correct a score</p>
            <select
              id="score-moment"
              value={moment}
              onChange={(e) => setMoment(e.target.value as "before" | "after")}
              className="rounded-lg border border-gray-300 px-2 py-1 text-sm"
            >
              <option value="before">Before</option>
              <option value="after">After</option>
            </select>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PARTS.map((p) => (
              <label key={p} className="text-xs capitalize text-gray-600">
                {p}
                <input
                  id={`score-${p}`}
                  type="number"
                  min={0}
                  max={100}
                  value={parts[p] ?? ""}
                  onChange={(e) => setParts({ ...parts, [p]: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1 text-sm tabular-nums"
                />
              </label>
            ))}
          </div>
          <input
            id="score-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why (helps train the AI)"
            className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm"
          />
          <button type="submit" disabled={busy} className="rounded-xl bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
            Save score
          </button>
        </form>
      )}

      {job.material_map && job.material_map.length > 0 && (
        <div className="rounded-xl border border-gray-200 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">Material map</p>
            {job.work_order && (
              <button type="button" className="text-xs font-semibold underline" onClick={() => openWorkOrder(job.id).catch((e) => onError(apiError(e, "Couldn't open the work order.")))}>
                {job.work_order.number} · {job.work_order.done}/{job.work_order.total} steps · print
              </button>
            )}
          </div>
          <ul className="mt-2 space-y-1 text-sm">
            {job.material_map.map((m) => (
              <li key={m.region} className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-gray-900 text-[11px] font-semibold text-white">{m.n}</span>
                <span>{m.label}: <b>{m.material_label}</b></span>
                <span className="text-xs text-gray-500">{m.source}{m.confidence != null && m.source === "ai" ? ` ${Math.round(m.confidence * 100)}%` : ""}</span>
                {m.needs_review && canWork && (
                  <select aria-label={`Confirm ${m.label} material`} defaultValue="" disabled={busy}
                    onChange={(e) => e.target.value && run(() => confirmMaterial(job.id, m.region, e.target.value))}
                    className="rounded-lg border border-red-300 px-1 py-0.5 text-xs text-red-700">
                    <option value="">Check: confirm…</option>
                    {MATERIALS.filter((x) => x !== "mixed").map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
          {job.work_order && job.work_order.upsells.length > 0 && (
            <p className="mt-2 text-xs text-gray-600">Offer: {job.work_order.upsells.map((u) => u.label).join(", ")}</p>
          )}
        </div>
      )}

      {canWork && job.stage === "qc" && <QcForm items={job.work_order?.qc_checklist ?? []} busy={busy}
        onSubmit={(passed, failed, n) => run(() => recordQc(job.id, passed, failed, n))} />}

      {job.damage_flags.length > 0 && (
        <ul className="space-y-2">
          {job.damage_flags.map((d) => (
            <li key={d.id} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-medium">{d.description}</p>
              <p className="text-xs">{d.decision === "pending" ? "Waiting for the customer" : `Customer ${d.decision}`}</p>
              {canWork && d.decision === "pending" && (
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy} onClick={() => run(() => decideDamage(d.id, "approved"))}
                    className="rounded-lg border border-amber-700 px-2 py-1 text-xs">Approved by phone</button>
                  <button type="button" disabled={busy} onClick={() => run(() => decideDamage(d.id, "declined"))}
                    className="rounded-lg border border-amber-700 px-2 py-1 text-xs">Declined</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {canWork && job.next.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {job.next.map((m) => (
            <button
              key={m.to}
              type="button"
              disabled={busy || m.blocked_by.length > 0}
              title={m.blocked_by.join(" ")}
              onClick={() => {
                const why = m.needs_note ? window.prompt?.("Why is it going back?") ?? "" : "";
                if (m.needs_note && !why.trim()) return onError("Say why the pair is going back a step.");
                run(() => moveJob(job.id, m.to, why));
              }}
              className={`rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-40 ${
                m.needs_note ? "border border-gray-300 text-gray-700" : "bg-green-700 text-white"
              }`}
            >
              {m.needs_note ? `Back to ${m.label}` : `Move to ${m.label}`}
            </button>
          ))}
          {job.next.some((m) => m.blocked_by.length) && (
            <p className="w-full text-xs text-amber-700">{job.next.flatMap((m) => m.blocked_by).join(" ")}</p>
          )}
        </div>
      )}

      <details>
        <summary className="cursor-pointer text-sm font-semibold text-gray-900">History ({job.history.length})</summary>
        <ol className="mt-2 space-y-1 text-xs text-gray-600">
          {job.history.map((h, i) => (
            <li key={i}>
              {new Date(h.created_at).toLocaleString()} · {h.to_stage.replace("_", " ")}
              {h.by_name && ` · ${h.by_name}`}
              {h.note && ` · ${h.note}`}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

function QcForm({ items, busy, onSubmit }: { items: string[]; busy: boolean; onSubmit: (passed: boolean, failed: string[], note: string) => void }) {
  const list = items.length ? items : ["Clean all over, no marks left"];
  const [ok, setOk] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const failed = list.filter((i) => !ok.has(i));
  return (
    <form className="space-y-2 rounded-xl bg-gray-50 p-3" onSubmit={(e) => { e.preventDefault(); onSubmit(failed.length === 0, failed, note); }}>
      <p className="text-sm font-semibold text-gray-900">QC checklist</p>
      {list.map((i) => (
        <label key={i} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ok.has(i)} onChange={() => setOk((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} />
          {i}
        </label>
      ))}
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="QC note"
        className="w-full rounded-lg border border-gray-300 px-2 py-1 text-sm" />
      <button type="submit" disabled={busy} className="rounded-xl bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
        {failed.length === 0 ? "Pass → photo booth" : `Fail (${failed.length}) → back to Kleaning`}
      </button>
    </form>
  );
}
