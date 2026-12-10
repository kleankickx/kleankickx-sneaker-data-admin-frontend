/* Kicks CTRL on FooseTrak (/kicksctrl/...): bank, lots, fractions, batches, buyers, stock and economics. */
import { api } from "./api";

export const MATERIALS = [
  "rubber", "eva", "foam", "pu", "leather", "suede", "nubuck", "textile", "mesh", "knit", "canvas",
  "synthetic", "plastic", "metal", "mixed", "other",
];
export const GRADES = [
  { key: "a", label: "A · clean" },
  { key: "b", label: "B · some contamination" },
  { key: "c", label: "C · mixed or dirty" },
];

export interface BankedPair {
  id: string; pair_id: string; brand: string; model: string; condition: string; route: string;
  lot: string | null; est_kg: string; banked_at: string;
}
export interface Fraction { id: string; code: string; lot: string; material: string; grade: string; kg: string; left_kg: string; note: string }
export interface Lot {
  id: string; code: string; status: string; status_label: string; source: string; pairs: number; extra_pairs: number;
  received_kg: string | null; gate_fee_pesewas: number; created_at: string; received_at: string | null;
  estimate: Record<string, string>;
  pair_list?: BankedPair[]; fractions?: Fraction[];
  accuracy?: { rows: { material: string; estimated_kg: string; actual_kg: string }[]; accuracy_pct: number } | null;
}
export interface MassBalance {
  input_kg: string; output_kg: string; residue_kg: string; loss_kg: string; gap_kg: string; gap_pct: number;
  recovery_pct: number | null; tolerance_pct: number; balanced: boolean;
}
export interface Output {
  id: string; code: string; batch: string; material: string; grade: string; kg: string; buyer: string | null;
  price_pesewas: number; invoice_ref: string; sold_at: string | null;
}
export interface Batch {
  id: string; code: string; process: string; status: string; created_at: string; closed_at: string | null;
  cost_pesewas: number; mass_balance: MassBalance;
  inputs?: { fraction: string; material: string; lot: string; kg: string }[]; outputs?: Output[];
}
export interface Buyer { id: string; name: string; contact_name: string; phone: string; email: string; materials: string[]; link: string; purchases: number }
export interface Stock { rows: { material: string; estimated_kg: string; fractions_kg: string; output_unsold_kg: string }[]; avg_estimate_accuracy_pct: number | null }
export interface Economics {
  received_kg: string; sold_kg: string; gate_fees_pesewas: number; sales_pesewas: number; process_cost_pesewas: number;
  margin_pesewas: number; revenue_per_kg_pesewas: number | null; margin_per_kg_pesewas: number | null;
  recovery_pct: number | null; pairs_banked: number; pairs_by_route: Record<string, number>;
}

const B = "/kicksctrl";
const data = <T,>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

export const cedis = (pesewas: number | null | undefined) =>
  pesewas == null ? "—" : `₵${(pesewas / 100).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const getBank = (route = "") => data<BankedPair[]>(api.get(`${B}/bank/`, { params: route ? { route } : {} }));
export const bankPairs = (pair_ids: string[], route?: string) =>
  data<{ banked: BankedPair[]; already_banked: string[] }>(api.post(`${B}/bank/`, { pair_ids, route: route || undefined }));
export const routePair = (id: string, route: string) => data<BankedPair>(api.post(`${B}/bank/${id}/route/`, { route }));
export const getLots = () => data<Lot[]>(api.get(`${B}/lots/`));
export const getLot = (id: string) => data<Lot>(api.get(`${B}/lots/${id}/`));
export const newLot = (gate_fee_pesewas = 0) => data<Lot>(api.post(`${B}/lots/`, { gate_fee_pesewas }));
export const lotAction = (id: string, action: "seal" | "receive" | "fractions", body: object = {}) =>
  data<Lot>(api.post(`${B}/lots/${id}/${action}/`, body));
export const getFractions = () => data<Fraction[]>(api.get(`${B}/fractions/`, { params: { available: 1 } }));
export const getBatches = () => data<Batch[]>(api.get(`${B}/batches/`));
export const getBatch = (id: string) => data<Batch>(api.get(`${B}/batches/${id}/`));
export const newBatch = (process: string) => data<Batch>(api.post(`${B}/batches/`, { process }));
export const batchAction = (id: string, action: "inputs" | "outputs" | "close", body: object) =>
  data<Batch>(api.post(`${B}/batches/${id}/${action}/`, body));
export const getOutputs = (unsold = false) => data<Output[]>(api.get(`${B}/outputs/`, { params: unsold ? { unsold: 1 } : {} }));
export const sellOutput = (id: string, buyer_id: string, price_pesewas: number, invoice_ref: string) =>
  data<Output>(api.post(`${B}/outputs/${id}/sell/`, { buyer_id, price_pesewas, invoice_ref }));
export const getBuyers = () => data<Buyer[]>(api.get(`${B}/buyers/`));
export const newBuyer = (body: Partial<Buyer>) => data<Buyer>(api.post(`${B}/buyers/`, body));
export const getStock = () => data<Stock>(api.get(`${B}/stock/`));
export const getEconomics = () => data<Economics>(api.get(`${B}/economics/`));
