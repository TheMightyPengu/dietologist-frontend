import { api } from "./_axios-client";
import type { CartQuoteLine } from "./CartController";
import type { CartType } from "@/lib/cart";
import type { Locale } from "@/lib/i18n";

export type RequestStatus = "pending" | "confirmed" | "completed" | "cancelled";
export type CustomerDetails = { name: string; email: string; phone: string; comments: string };
export type PurchaseRequest = {
  reference: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  comments: string | null;
  language: Locale | null;
  status: RequestStatus;
  paymentStatus: string;
  internalNotes: string | null;
  createdAt: string;
  updatedAt: string;
  legacyRegistrationId: number | null;
  total: number;
  items: CartQuoteLine[];
};
export type RequestPage = { pending: number; total: number; requests: PurchaseRequest[] };
export type RequestFilters = { search: string; type: CartType | ""; status: RequestStatus | ""; page: number };

const base = "/PurchaseRequests";

export const PurchaseRequestsApi = {
  async submit(input: CustomerDetails & { language: Locale; submissionId: string; items: CartQuoteLine[] }) {
    return (await api.post<{ reference: string }>(base, input)).data;
  },
  async list(params: RequestFilters, signal: AbortSignal) {
    return (await api.get<RequestPage>(base, { params, signal })).data;
  },
  async pending(signal: AbortSignal) {
    return (await api.get<number>(base + "/pending-count", { signal })).data;
  },
  async edit(reference: string, status: RequestStatus, internalNotes: string, updatedAt: string) {
    return (await api.put<PurchaseRequest>(base + "/" + reference, { status, internalNotes, updatedAt })).data;
  },
};
