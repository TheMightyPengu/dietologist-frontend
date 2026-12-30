import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/router";
import { CheckCircle2, X } from "lucide-react";
import { CartApi, type CartQuote } from "@/api/CartController";
import { PurchaseRequestsApi, type CustomerDetails } from "@/api/PurchaseRequestsController";
import { toApiError, type ApiError } from "@/api/_axios-client";
import { useTranslations } from "@/components/hooks/useTranslations";
import { isRequestable, type CartItem } from "@/lib/cart";
import RequestItems from "./RequestItems";

function submissionId() {
  // getRandomValues is also available on local HTTP development hosts.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(bytes, (b, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + b.toString(16).padStart(2, "0")).join("");
}

export function RequestButton({ item, label, className = "btn-primary text-sm", disabled }: {
  item: CartItem; label: string; className?: string; disabled?: boolean;
}) {
  const [selected, setSelected] = useState<CartItem | null>(null);
  if (!isRequestable(item)) return null;
  return (
    <>
      <button type="button" className={className} disabled={disabled}
        onClick={() => setSelected(item)}>{label}</button>
      {selected && <RequestModal items={[selected]} onClose={() => setSelected(null)} />}
    </>
  );
}

export default function RequestModal({ items, onClose, onSubmitted, cartChanged = false }: {
  items: CartItem[];
  onClose: () => void;
  onSubmitted?: () => void;
  cartChanged?: boolean;
}) {
  const { requests: copy, cart } = useTranslations();
  const { locale } = useRouter();
  const language = locale === "en" ? "en" : "el";
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const [selection] = useState(items);
  const [quote, setQuote] = useState<CartQuote>();
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [customer, setCustomer] = useState<CustomerDetails>({ name: "", email: "", phone: "", comments: "" });

  useEffect(() => {
    const node = dialog.current!;
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = prior;
    };
  }, []);

  useEffect(() => {
    if (!selection.every(isRequestable)) {
      setLoading(false);
      setError(copy.unavailable);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    CartApi.quote(selection, controller.signal).then(result => {
      if (!controller.signal.aborted) setQuote(result);
    }).catch((failure: ApiError) => {
      if (!controller.signal.aborted) setError(failure.status === 400 ? copy.unavailable : copy.quoteError);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [selection, revision, copy]);

  function refresh(message = "") {
    setError(message);
    setQuote(undefined);
    setRevision(n => n + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (busy.current || !quote || reference || cartChanged) return;
    const name = customer.name.trim();
    const email = customer.email.trim();
    const phone = customer.phone.trim();
    if (!name) return setError(copy.invalidName);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(copy.invalidEmail);
    if (phone && (!/^\+?[0-9 ().-]+$/.test(phone) || phone.replace(/\D/g, "").length < 6))
      return setError(copy.invalidPhone);

    busy.current = true;
    setSending(true);
    setError("");
    try {
      const data = { name, email, phone, comments: customer.comments.trim(), language, items: quote.items } as const;
      const payload = JSON.stringify(data);
      if (attempt.current?.payload !== payload) attempt.current = { payload, id: submissionId() };
      const result = await PurchaseRequestsApi.submit({ ...data, submissionId: attempt.current.id });
      setReference(result.reference);
      onSubmitted?.();
      dialog.current?.scrollTo(0, 0);
    } catch (failure) {
      const { status, fieldErrors } = toApiError(failure);
      if (status === 409) refresh(copy.changed);
      else if (status === 400 && Object.keys(fieldErrors).some(key => key.startsWith("items"))) refresh(copy.unavailable);
      else if (status === 400) setError(fieldErrors.phone ? copy.invalidPhone : fieldErrors.email ? copy.invalidEmail : copy.invalidForm);
      else setError(copy.failed);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  function field(key: keyof CustomerDetails) {
    return {
      value: customer[key],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setCustomer({ ...customer, [key]: event.target.value });
        setError("");
      },
      className: "mt-1 block w-full text-base font-normal",
      disabled: sending,
    };
  }

  return createPortal(
    <dialog ref={dialog} aria-labelledby="request-heading"
      onKeyDown={e => e.stopPropagation()}
      onCancel={e => { e.preventDefault(); if (!busy.current) onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%_-_1.5rem)] max-w-xl overflow-y-auto overscroll-contain rounded-[var(--radius)] bg-[rgb(var(--surface))] text-[rgb(var(--ink))] shadow-2xl backdrop:bg-black/50">
      <div className="space-y-4 p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <h2 id="request-heading" className="text-xl font-semibold">{reference ? copy.sent : copy.heading}</h2>
          <button type="button" className="rounded-full p-2 hover:bg-[rgb(var(--surface-soft))]" disabled={sending}
            onClick={onClose} aria-label={copy.close}><X size={20} /></button>
        </div>
        {reference ? (
          <div role="status" className="space-y-4">
            <CheckCircle2 className="text-[rgb(var(--primary))]" size={38} />
            <div className="rounded-2xl bg-[rgb(var(--surface-soft))] p-4">
              <span className="text-sm">{copy.reference}</span>
              <strong className="block break-all">{reference}</strong>
            </div>
            <p>{copy.follow}</p>
            <p className="text-sm">{copy.notice}</p>
            <button type="button" className="btn-primary" onClick={onClose}>{copy.close}</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            {loading ? <p role="status">{cart.loading}</p> : quote ? (
              <>
                <RequestItems items={quote.items} total={quote.productsSubtotal} />
                <p className="text-sm">{copy.notice}</p>
                <div className="grid gap-3 text-sm font-semibold sm:grid-cols-2">
                  <label className="sm:col-span-2">{copy.name} *
                    <input {...field("name")} autoComplete="name" required maxLength={200} />
                  </label>
                  <label>{copy.email} *
                    <input {...field("email")} type="email" autoComplete="email" required maxLength={320} />
                  </label>
                  <label>{copy.phone}
                    <input {...field("phone")} type="tel" autoComplete="tel" maxLength={32} />
                  </label>
                  <label className="sm:col-span-2">{copy.comments}
                    <textarea {...field("comments")} rows={3} maxLength={2000} />
                  </label>
                </div>
              </>
            ) : null}
            {(cartChanged || error) && <div role="alert" className="text-sm font-semibold">{cartChanged ? copy.cartChanged : error}</div>}
            <div className="flex flex-wrap items-center justify-end gap-4">
              <button type="button" onClick={onClose} disabled={sending}>{copy.cancel}</button>
              {quote ? (
                <button type="submit" className="btn-primary disabled:opacity-50" disabled={sending || cartChanged}>
                  {sending ? copy.sending : copy.submit}
                </button>
              ) : !loading && !cartChanged && <button type="button" className="btn-primary" onClick={() => refresh()}>{cart.retry}</button>}
            </div>
          </form>
        )}
      </div>
    </dialog>, document.body,
  );
}
