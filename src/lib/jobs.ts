/* Workshop jobs on FooseTrak (/jobs/...): the board, one pair's job, moves and scores. */
import { api } from "./api";

export const STAGES: { key: string; label: string }[] = [
  { key: "queued", label: "Queued" },
  { key: "kleaning", label: "Kleaning" },
  { key: "drying", label: "Drying" },
  { key: "qc", label: "QC" },
  { key: "photo_booth", label: "Photo booth" },
  { key: "ready", label: "Ready" },
];

export interface JobPairRow {
  id: string;
  pair_id: string;
  tag: string;
  order_ref: string;
  service: string;
  brand: string;
  model: string;
  stage: string;
  stage_label: string;
  stage_changed_at: string | null;
  drying_until: string | null;
  rack_slot: string;
}

export interface Score {
  overall: number;
  grade: string;
  upper: number | null;
  midsole: number | null;
  outsole: number | null;
  structure: number | null;
  source: "ai" | "human";
}

export interface JobDetail extends JobPairRow {
  job_id: string;
  position: number;
  pairs_in_job: number;
  size: string;
  hero_before: string | null;
  intake_photos: Record<string, string>;
  care_plan: { blocks: { region: string; material_label: string; steps: string[]; avoid: string[] }[]; avoid: string[]; drying_minutes: number };
  damage_flags: { id: string; description: string; decision: string; decided_at: string | null }[];
  scores: { before: Score | null; after: Score | null };
  after_photos: { id: string; angle: string; url: string | null }[];
  next: { to: string; label: string; blocked_by: string[]; needs_note: boolean }[];
  history: { from_stage: string; to_stage: string; by_name: string; note: string; created_at: string }[];
}

export async function getJobBoard(search = ""): Promise<{ rows: JobPairRow[]; counts: Record<string, number> }> {
  const response = await api.get("/jobs/pairs/", { params: search ? { search } : {} });
  return { rows: response.data.data, counts: response.data.meta?.counts ?? {} };
}

export async function getJob(id: string): Promise<JobDetail> {
  return (await api.get(`/jobs/pairs/${id}/`)).data.data;
}

export async function moveJob(id: string, to: string, note = ""): Promise<JobDetail> {
  return (await api.post(`/jobs/pairs/${id}/move/`, { to, note })).data.data;
}

export async function saveScore(
  id: string,
  moment: "before" | "after",
  parts: Partial<Record<"upper" | "midsole" | "outsole" | "structure", number>>,
  note = "",
): Promise<JobDetail> {
  return (await api.post(`/jobs/pairs/${id}/scores/`, { moment, note, ...parts })).data.data;
}

export async function decideDamage(flagId: string, decision: "approved" | "declined"): Promise<JobDetail> {
  return (await api.post(`/jobs/damage/${flagId}/decision/`, { decision })).data.data;
}

export function apiError(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message || fallback;
}
