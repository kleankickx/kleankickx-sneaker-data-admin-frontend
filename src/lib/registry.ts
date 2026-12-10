/* The FooseTrak registry (/registry/...): methodologies, claims, verification, certificates. */
import { api } from "./api";

export interface Methodology {
  id: string; code: string; version: number; kind: string; title: string; unit: string; factor: string;
  summary: string; source: string; status: string; activated_at: string | null; claims: number;
}
export interface Claim {
  id: string; kind: string; methodology: string; source_ref: string; quantity: string; unit: string; status: string;
  status_label: string; evidence: Record<string, unknown>; raised_by: string | null; created_at: string;
  verified_by: string | null; verified_at: string | null; round: string | null; verifier_note: string; certificates: string[];
}
export interface CertEvent { kind: string; units: number; from: string | null; to: string | null; note: string; at: string; by: string | null }
export interface Certificate {
  id: string; code: string; units: number; unit: string; status: string; owner: string; owner_id: string; kind: string;
  methodology: string; source_ref: string; issued_at: string; retired_at: string | null; retired_for: string;
  parent: string | null; events: CertEvent[];
}
export interface Account { id: string; name: string; public_name: string; kind: string; units: number }
export interface Totals { [kind: string]: { unit: string; issued: number; retired: number; active: number; in_pipeline: number } }

const B = "/registry";
const data = <T,>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

export const getSummary = () => data<{ totals: Totals; pending_claims: number; verified_claims: number }>(api.get(`${B}/summary/`));
export const getMethodologies = () => data<Methodology[]>(api.get(`${B}/methodologies/`));
export const activateMethodology = (id: string) => data<Methodology>(api.post(`${B}/methodologies/${id}/activate/`));
export const getClaims = (status = "") => data<Claim[]>(api.get(`${B}/claims/`, { params: status ? { status } : {} }));
export const sweepClaims = () => data<{ raised: number }>(api.post(`${B}/claims/`, {}));
export const verifyClaims = (claim_ids: string[], approve: boolean, note: string) =>
  data<{ round: string; claims: Claim[] }>(api.post(`${B}/claims/verify/`, { claim_ids, approve, note }));
export const issueCertificate = (id: string) => data<Certificate>(api.post(`${B}/claims/${id}/issue/`, {}));
export const getCertificates = (q = "") => data<Certificate[]>(api.get(`${B}/certificates/`, { params: q ? { q } : {} }));
export const transferCertificate = (id: string, to_id: string, units?: number) =>
  data<Certificate>(api.post(`${B}/certificates/${id}/transfer/`, { to_id, units }));
export const retireCertificate = (id: string, retired_for: string, units?: number, reason = "") =>
  data<Certificate>(api.post(`${B}/certificates/${id}/retire/`, { retired_for, units, reason }));
export const getAccounts = () => data<Account[]>(api.get(`${B}/accounts/`));
export const newAccount = (name: string) => data<{ id: string; name: string }>(api.post(`${B}/accounts/`, { name }));
