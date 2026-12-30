import { adminFields, adminMessage } from "@/lib/admin-errors";
import FormFieldError from "@/components/admin/FormFieldError";
import type { ApiFieldErrors } from "@/api/_axios-client";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState, type FormEvent } from "react";
import { toApiError } from "@/api/_axios-client";
import {
  PurchaseRequestsApi, type PurchaseRequest, type RequestPage, type RequestFilters, type RequestStatus,
} from "@/api/PurchaseRequestsController";
import { useTranslations } from "@/components/hooks/useTranslations";
import RequestItems from "@/components/cart/RequestItems";
import type { CartType } from "@/lib/cart";

const statuses: RequestStatus[] = ["pending", "confirmed", "completed", "cancelled"];
const types: CartType[] = [/* "ceramic", */ "ebook", "seminar"]; // Ceramics paused.
const panel = "rounded-3xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5 shadow-[var(--shadow-soft)]";
const secondary = "rounded-full border border-[rgb(var(--border))] px-4 py-2 text-sm font-medium disabled:opacity-50";

function RequestCard({ request, onSave }: {
  request: PurchaseRequest;
  onSave: (updated: PurchaseRequest) => void;
}) {
  const { requests: copy } = useTranslations();
  const { locale } = useRouter();
  const [status, setStatus] = useState(request.status);
  const [notes, setNotes] = useState(request.internalNotes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ApiFieldErrors>({});
  const changed = status !== request.status || notes !== (request.internalNotes ?? "");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !changed) return;
    setIssues({});
    if (notes.length > 5000) {
      setIssues(adminFields({ internalNotes: ["max:5000"] }, locale === "en"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      onSave(await PurchaseRequestsApi.edit(request.reference, status, notes, request.updatedAt));
    } catch (reason) {
      const parsed = toApiError(reason);
      const fields = adminFields(parsed.fieldErrors, locale === "en");
      setIssues(fields);
      const summary = Object.entries(fields).filter(([key]) => !["internalNotes", "status"].includes(key))
        .flatMap(([, messages]) => messages).join(" ");
      setError(parsed.status === 409 ? copy.conflict : summary ||
        (Object.keys(fields).length ? "" : adminMessage(parsed, locale === "en")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-xl">{request.name || "—"}</h2>
          <div className="mt-1 break-all text-sm">{copy.reference} · <span className="select-all">{request.reference}</span></div>
          <p className="text-sm">{copy.submitted} · {new Date(request.createdAt).toLocaleString(locale === "en" ? "en-GB" : "el-GR")}</p>
        </div>
        <span className="rounded-full bg-[rgb(var(--surface-soft))] px-4 py-2 text-sm font-semibold">
          {copy.statuses[request.status]}
        </span>
      </div>
      {request.legacyRegistrationId != null && (
        <p className="mt-3 text-sm">#{request.legacyRegistrationId} · {copy.legacy}</p>
      )}
      <div className="mt-5 grid items-start gap-5 md:grid-cols-2">
        <div className="min-w-0 space-y-2 break-words">
          {request.email && <a className="block break-all underline" href={"mailto:" + request.email}>{request.email}</a>}
          {request.phone && <a className="block underline" href={"tel:" + request.phone}>{request.phone}</a>}
          {request.language && <p className="text-sm">{copy.language} · {request.language === "en" ? "English" : "Ελληνικά"}</p>}
          {request.comments && <div className="whitespace-pre-wrap text-sm"><strong>{copy.commentLabel}</strong><br />{request.comments}</div>}
        </div>
        <RequestItems items={request.items} total={request.total} />
      </div>
      <form className="mt-5 grid items-start gap-4 border-t border-[rgb(var(--border))] pt-4 text-sm sm:grid-cols-[1fr_2fr]" onSubmit={save}>
        <label className="font-semibold">{copy.status}
          <select className="mt-1 block w-full font-normal" value={status} disabled={saving}
            onChange={event => { setStatus(event.target.value as RequestStatus); setIssues(current => ({ ...current, status: [] })); }}>
            {statuses.map(key => <option key={key} value={key}>{copy.statuses[key]}</option>)}
          </select>
          <FormFieldError errors={issues.status} />
        </label>
        <label className="font-semibold">{copy.notes}
          <textarea rows={2} className="mt-1 block w-full font-normal" value={notes} disabled={saving}
            onChange={event => { setNotes(event.target.value); setIssues(current => ({ ...current, internalNotes: [] })); }} />
          <small>{notes.length} / 5000</small>
          <FormFieldError errors={issues.internalNotes} />
        </label>
        <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2">
          {error && <span role="alert">{error}</span>}
          <button type="submit" className="btn-primary disabled:opacity-50" disabled={saving || !changed}>
            {saving ? copy.saving : copy.save}
          </button>
        </div>
      </form>
    </article>
  );
}

export default function PurchaseRequestsPage() {
  const { requests: copy, cart } = useTranslations();
  const [filters, setFilters] = useState<RequestFilters>({ search: "", type: "", status: "", page: 1 });
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<RequestPage>();
  const [error, setError] = useState("");
  const en = useRouter().locale === "en";
  const [saved, setSaved] = useState("");
  const [refill, setRefill] = useState<{ filters: RequestFilters } | null>(null);
  const [refreshError, setRefreshError] = useState("");

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setFilters(previous => previous.search === search.trim() ? previous : { ...previous, search: search.trim(), page: 1 });
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    setRefreshError("");
    setError("");
    PurchaseRequestsApi.list(filters, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (!data.requests.length && filters.page > 1) {
        setFilters(previous => ({ ...previous, page: 1 }));
      } else setResult(data);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(adminMessage(toApiError(reason), en));
    });
    return () => controller.abort();
  }, [filters, en]);

  useEffect(() => {
    if (!saved) return;
    const timeout = window.setTimeout(() => setSaved(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [saved]);

  function onSave(updated: PurchaseRequest) {
    setSaved(updated.reference);
    if (filters.status && filters.status !== updated.status) setRefill({ filters });
    setResult(previous => {
      const current = previous?.requests.find(r => r.reference === updated.reference);
      if (!previous || !current) return previous;
      return {
        ...previous,
        pending: previous.pending + Number(updated.status === "pending") - Number(current.status === "pending"),
        total: previous.total - Number(Boolean(filters.status && filters.status !== updated.status)),
        requests: filters.status && filters.status !== updated.status
          ? previous.requests.filter(r => r.reference !== updated.reference)
          : previous.requests.map(r => r.reference === updated.reference ? updated : r),
      };
    });
  }

  // Refill a filtered page without replacing other open notes editors.
  useEffect(() => {
    if (!refill || refill.filters !== filters) return;
    const controller = new AbortController();
    setRefreshError("");
    PurchaseRequestsApi.list(filters, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (!data.requests.length && filters.page > 1) {
        setFilters(previous => ({ ...previous, page: 1 }));
        return;
      }
      setResult(previous => {
        if (!previous) return previous;
        const existing = new Set(previous.requests.map(item => item.reference));
        const additions = data.requests.filter(item => !existing.has(item.reference));
        return { ...data, requests: [...previous.requests, ...additions].slice(0, 20) };
      });
    }).catch(reason => {
      if (!controller.signal.aborted) setRefreshError(
        (en ? "Saved. The list could not be refreshed. " : "Αποθηκεύτηκε. Η λίστα δεν ανανεώθηκε. ") +
        adminMessage(toApiError(reason), en)
      );
    });
    return () => controller.abort();
  }, [refill, filters, en]);

  const pageCount = Math.ceil((result?.total ?? 0) / 20);
  return (
    <section className="mx-auto max-w-5xl space-y-5 px-4 py-8 text-[rgb(var(--ink))] sm:px-6">
      <Head>
        <title>{copy.headingAdmin}</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <Link href="/dashboard" className="text-sm underline">← {copy.back}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{copy.headingAdmin}</h1>
        <div className="rounded-full bg-[rgb(var(--primary))] px-5 py-2 font-semibold text-[rgb(var(--button-text))]">
          {copy.pending} · {result?.pending ?? "—"}
        </div>
      </div>
      <div className={panel + " grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"}>
        <input type="search" className="min-w-0" placeholder={copy.search} aria-label={copy.search} value={search}
          onChange={event => setSearch(event.target.value)} />
        <select aria-label={copy.allTypes} value={filters.type} className="min-w-0"
          onChange={event => setFilters({ ...filters, type: event.target.value as RequestFilters["type"], page: 1 })}>
          <option value="">{copy.allTypes}</option>
          {types.map(key => <option value={key} key={key}>{cart.types[key]}</option>)}
        </select>
        <select aria-label={copy.allStatuses} value={filters.status} className="min-w-0"
          onChange={event => setFilters({ ...filters, status: event.target.value as RequestFilters["status"], page: 1 })}>
          <option value="">{copy.allStatuses}</option>
          {statuses.map(key => <option value={key} key={key}>{copy.statuses[key]}</option>)}
        </select>
        <button type="button" className={secondary} onClick={() => setFilters(current => ({ ...current }))}>{copy.refresh}</button>
      </div>
      {saved && <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-[rgb(var(--primary))] px-5 py-3 text-center text-sm text-[rgb(var(--button-text))] shadow-xl">{copy.saved}</div>}
      {refreshError && <p role="alert">{refreshError}</p>}
      {error ? <div role="alert">{error}</div> : !result ? <p role="status">{cart.loading}</p> : (
        <>
          <p role="status">{result.total ? copy.results + " · " + result.total : copy.empty}</p>
          {result.requests.map(request => (
            <RequestCard key={request.reference + request.updatedAt} request={request} onSave={onSave} />
          ))}
          {pageCount > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button type="button" className={secondary} disabled={filters.page === 1}
                onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>{copy.previous}</button>
              <span>{filters.page} / {pageCount}</span>
              <button type="button" className={secondary} disabled={filters.page >= pageCount}
                onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>{copy.next}</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
