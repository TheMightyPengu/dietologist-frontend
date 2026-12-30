import { useRouter } from "next/router";
import { checkLength, isValidEmail, isValidPhone } from "@/lib/form-validation";
import type { ApiFieldErrors } from "@/api/_axios-client";
import Head from "next/head";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ContactMessagesApi,
  type ContactMessagesGetDto,
} from "@/api/ContactMessagesController";
import {
  ContactInfoApi,
  type ContactInfoGetDto,
} from "@/api/ContactInfoController";
import {
  NewsletterSubscribersApi,
  type NewsletterSubscriberGetDto,
} from "@/api/NewsletterSubscribersController";
import FormFieldError from "@/components/admin/FormFieldError";
import GeneralErrorDialog from "@/components/admin/GeneralErrorDialog";
import BilingualSaveWarning from "@/components/admin/BilingualSaveWarning";
import ContentLanguageSwitch, { type ContentLanguage } from "@/components/admin/ContentLanguageSwitch";
import { useBilingualSaveGuard } from "@/components/admin/useBilingualSaveGuard";
import { useFormErrors } from "@/components/hooks/useFormErrors";
import PageHeaderEditor from "@/components/admin/PageHeaderEditor";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className,
  children,
}) => (
  <div
    className={cx(
      "rounded-2xl bg-white backdrop-blur-sm shadow-sm border border-[rgb(var(--border)/0.8)]",
      className,
    )}
  >
    {children}
  </div>
);

type Tab =
  | "messages"
  | "newsletter"
  | "contactInfo"
  | "calendar";

/* ================= Page ================= */

export default function ManagementContactPage() {
  const [active, setActive] = useState<Tab>("messages");
  const publicPageHref = active === "calendar" ? "/contact/book" : "/contact/form";

  return (
    <>
      <Head>
        <title>Διαχείριση | ΕΠΙΚΟΙΝΩΝΙΑ</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>

      <div className="min-h-[70vh] bg-bg text-slate-800">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href="/dashboard"
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm hover:border-[rgb(var(--primary))]"
              >
                ← Πίσω στο Dashboard
              </Link>

              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                ΕΠΙΚΟΙΝΩΝΙΑ
              </h1>
            </div>

            <Link
              href={publicPageHref}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm hover:border-[rgb(var(--primary))]"
            >
              Προβολή σελίδας
            </Link>
          </div>

          <Card className="mb-6 p-4 md:p-5">
            <div className="flex flex-wrap gap-2">
              {[
                { key: "messages", label: "Μηνύματα" },
                { key: "newsletter", label: "Newsletter" },
                { key: "contactInfo", label: "Contact details" },
                { key: "calendar", label: "Σελίδα ραντεβού" },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setActive(t.key as Tab)}
                  className={cx(
                    "rounded-full px-4 py-2 text-sm font-medium transition",
                    active === t.key
                      ? "bg-[rgb(var(--primary))] text-button-text"
                      : "border border-[rgb(var(--border)/0.9)] bg-white hover:border-[rgb(var(--primary))]",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </Card>

          {active === "messages" && (
            <PageHeaderEditor
              key="contact-form"
              pageKey="contact-form"
              fallbackTitle="Φόρμα Επικοινωνίας"
              fallbackDescription="Πείτε μας πώς μπορούμε να βοηθήσουμε. Απαντάμε συνήθως εντός 1–2 εργάσιμων."
            />
          )}

          {active === "messages" && <MessagesManager />}
          {active === "newsletter" && <NewsletterManager />}
          {active === "contactInfo" && <ContactInfoManager />}
          {active === "calendar" && (
            <PageHeaderEditor
              key="contact-calendar"
              pageKey="contact-calendar"
              fallbackTitle="Κλείστε Ραντεβού"
              fallbackDescription="Επιλέξτε την ημέρα και την ώρα που σας εξυπηρετούν και συμπληρώστε τα στοιχεία σας στο Ημερολόγιο Google."
            />
          )}
        </div>
      </div>
    </>
  );
}

function escapeCsvValue(value: string | number | boolean | null | undefined) {
  const text = String(value ?? "");

  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function formatNewsletterDate(value?: string | null) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString("el-GR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildNewsletterCsv(subscribers: NewsletterSubscriberGetDto[]) {
  const header = ["ID", "EMAIL", "FULLNAME", "SUBSCRIBED_AT"];

  const rows = subscribers.map((subscriber) => [
    subscriber.id,
    subscriber.email,
    subscriber.fullName,
    formatNewsletterDate(subscriber.subscribedAt),
  ]);

  return [header, ...rows]
    .map((row) => row.map(escapeCsvValue).join(","))
    .join("\n");
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([`\uFEFF${content}`], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}

function NewsletterManager() {
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberGetDto[]>(
    [],
  );

  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const errors = useFormErrors();

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        setLoading(true);

        const result = await NewsletterSubscribersApi.list();

        if (active) {
          setSubscribers(result);
        }
      } catch (error: unknown) {

        if (active) {
          errors.applyApiError(
            error,
            "Δεν ήταν δυνατή η φόρτωση των συνδρομητών.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [errors.applyApiError]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(() => {
      setToast(null);
    }, 1800);

    return () => {
      window.clearTimeout(timer);
    };
  }, [toast]);

  const filtered = useMemo(() => {
    const search = q.trim().toLowerCase();

    if (!search) {
      return subscribers;
    }

    return subscribers.filter((subscriber) =>
      [
        subscriber.id,
        subscriber.email,
        subscriber.fullName,
        formatNewsletterDate(subscriber.subscribedAt),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search),
    );
  }, [q, subscribers]);

  const csvContent = useMemo(() => buildNewsletterCsv(filtered), [filtered]);

  const emailList = useMemo(() => {
    const uniqueEmails = Array.from(
      new Set(
        filtered
          .map((subscriber) => subscriber.email.trim())
          .filter(Boolean),
      ),
    );

    return uniqueEmails.join("; ");
  }, [filtered]);

  async function copyList() {
    try {
      await navigator.clipboard.writeText(emailList);

      setToast(
        `${filtered.length} email αντιγράφηκαν. Επικολλήστε τα στο πεδίο BCC.`,
      );
    } catch (error: unknown) {

      errors.applyApiError(
        error,
        "Δεν ήταν δυνατή η αντιγραφή των email.",
      );
    }
  }

  function downloadCsv() {
    try {
      downloadTextFile("newsletter-subscribers.csv", csvContent);

      setToast("Το CSV κατέβηκε.");
    } catch (error: unknown) {

      errors.applyApiError(error, "Δεν ήταν δυνατή η δημιουργία του CSV.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="text-sm text-slate-500">Σύνολο συνδρομητών</div>

          <div className="mt-2 text-3xl font-semibold text-slate-900">
            {subscribers.length}
          </div>
        </Card>

        <Card className="p-5">
          <div className="text-sm text-slate-500">Αποτελέσματα αναζήτησης</div>

          <div className="mt-2 text-3xl font-semibold text-slate-900">
            {filtered.length}
          </div>
        </Card>
      </div>

      <Card className="p-4 md:p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Συνδρομητές Newsletter
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Προβολή, αναζήτηση, αντιγραφή και εξαγωγή λίστας συνδρομητών.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyList}
              disabled={!emailList}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-[rgb(var(--primary))] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Αντιγραφή λίστας
            </button>

            <button
              type="button"
              onClick={downloadCsv}
              disabled={!filtered.length}
              className="rounded-full bg-[rgb(var(--primary))] px-4 py-2 text-sm font-medium text-button-text transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Λήψη CSV
            </button>
          </div>
        </div>

        <div className="mb-4">
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Αναζήτηση με όνομα, email ή ID..."
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-[rgb(var(--primary))] focus:ring-4 focus:ring-[rgb(var(--primary)/0.12)]"
          />
        </div>

        {toast && (
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {toast}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
            Φόρτωση συνδρομητών...
          </div>
        ) : !filtered.length ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
            Δεν βρέθηκαν συνδρομητές.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold text-slate-600">
                      ID
                    </th>

                    <th className="px-4 py-3 text-left font-semibold text-slate-600">
                      Ονοματεπώνυμο
                    </th>

                    <th className="px-4 py-3 text-left font-semibold text-slate-600">
                      Email
                    </th>

                    <th className="px-4 py-3 text-left font-semibold text-slate-600">
                      Ημερομηνία εγγραφής
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 bg-white">
                  {filtered.map((subscriber) => (
                    <tr key={subscriber.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        #{subscriber.id}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {subscriber.fullName || "—"}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {subscriber.email}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {formatNewsletterDate(subscriber.subscribedAt) || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="mt-3 text-xs text-slate-500">
          Η αντιγραφή αντιγράφει μόνο τα email, έτοιμα για επικόλληση στο πεδίο
          BCC. Το CSV περιλαμβάνει τα πεδία: ID, EMAIL, FULLNAME, SUBSCRIBED_AT.
        </div>
      </Card>

      <GeneralErrorDialog
        open={Boolean(errors.generalError)}
        title={errors.generalError?.title}
        message={errors.generalError?.message ?? ""}
        onClose={errors.closeGeneralError}
      />
    </div>
  );
}

/* =============== ΜΗΝΥΜΑΤΑ =============== */
function MessagesManager() {
  const [messages, setMessages] = useState<ContactMessagesGetDto[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [q, setQ] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const errors = useFormErrors();

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        setLoading(true);

        const result = await ContactMessagesApi.list();

        if (active) {
          setMessages(result);
        }
      } catch (error: unknown) {

        if (active) {
          errors.applyApiError(
            error,
            "Δεν ήταν δυνατή η φόρτωση των μηνυμάτων.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [errors.applyApiError]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(() => {
      setToast(null);
    }, 1600);

    return () => {
      window.clearTimeout(timer);
    };
  }, [toast]);

  const filtered = useMemo(() => {
    const search = q.trim().toLowerCase();

    if (!search) {
      return messages;
    }

    return messages.filter((message) =>
      [message.senderName, message.senderEmail, message.message]
        .filter((value): value is string => typeof value === "string")
        .some((value) => value.toLowerCase().includes(search)),
    );
  }, [messages, q]);

  async function handleDelete(id: number) {
    if (!confirm("Διαγραφή μηνύματος;")) {
      return;
    }

    try {
      setBusyId(id);

      await ContactMessagesApi.remove(id);

      setMessages((previous) =>
        previous.filter((message) => message.id !== id),
      );

      setToast("Διαγράφηκε.");
    } catch (error: unknown) {

      errors.applyApiError(error, "Δεν ήταν δυνατή η διαγραφή του μηνύματος.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Card className="mb-6 p-4 md:p-5">
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Αναζήτηση όνομα, email, μήνυμα…"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-[rgb(var(--primary))]"
        />
      </Card>

      <Card className="divide-y divide-slate-100 overflow-hidden">
        {loading ? (
          <div className="px-4 py-6 text-center text-sm text-slate-500">
            Φόρτωση μηνυμάτων…
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-slate-500">
            Κανένα μήνυμα.
          </div>
        ) : (
          filtered.map((message) => (
            <div key={message.id} className="p-4 md:p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {message.senderName}
                  </div>

                  <div className="text-sm text-slate-600">
                    {message.senderEmail}
                  </div>

                  <div className="mt-1 text-xs text-slate-500">
                    {new Date(message.sentAt).toLocaleString("el-GR")}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(message.id)}
                  disabled={busyId === message.id}
                  className="rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] text-slate-700"
                >
                  {busyId === message.id ? "Διαγραφή…" : "Διαγραφή"}
                </button>
              </div>

              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">
                {message.message}
              </p>
            </div>
          ))
        )}
      </Card>

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      <GeneralErrorDialog
        open={Boolean(errors.generalError)}
        title={errors.generalError?.title}
        message={errors.generalError?.message ?? ""}
        onClose={errors.closeGeneralError}
      />
    </>
  );
}

function ContactInfoManager() {
  const en = useRouter().locale === "en";
  const [saved, setSaved] = useState(false);
  const [item, setItem] = useState<ContactInfoGetDto | null>(null);
  const [form, setForm] = useState({
    email: "",
    telephone: "",
    location: "",
    locationEn: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [language, setLanguage] = useState<ContentLanguage>("el");
  const [localizedDirty, setLocalizedDirty] = useState(false);
  const saveGuard = useBilingualSaveGuard(setLanguage);
  const errors = useFormErrors(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        setLoading(true);
        const records = await ContactInfoApi.list();
        if (!active) return;
        setLoadFailed(false);
        const current = records[0] ?? null;
        setItem(current);
        setForm({
          email: current?.email ?? "",
          telephone: current?.telephone ?? "",
          location: current?.location ?? "",
          locationEn: current?.locationEn ?? "",
        });
        setLocalizedDirty(false);
      } catch (error: unknown) {
        if (!active) return;
        setLoadFailed(true);
        errors.applyApiError(error, "Unable to load contact details.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [errors.applyApiError, reload]);

  async function performSave() {
    if (saving || loadFailed) return;
    setSaved(false);
    const issues: ApiFieldErrors = {};
    if (!isValidEmail(form.email)) issues.email = ["email"];
    checkLength(issues, "email", form.email.trim(), 320);
    if (form.telephone.trim() && !isValidPhone(form.telephone)) issues.telephone = ["phone"];
    if (!errors.applyFrontendErrors(issues)) return;
    try {
      setSaving(true);
      const payload = {
        email: form.email.trim(),
        telephone: form.telephone.trim(),
        location: form.location.trim(),
        locationEn: form.locationEn.trim(),
      };

      if (item) {
        const fresh = await ContactInfoApi.update(item.id, payload);
        setItem(fresh);
      } else {
        setItem(await ContactInfoApi.create(payload));
      }
      errors.clearAllErrors();
      setSaved(true);
      setLocalizedDirty(false);
    } catch (error: unknown) {
      errors.applyApiError(error, "Unable to save contact details.");
    } finally {
      setSaving(false);
    }
  }

  function save() {
    saveGuard.requestSave([form.location], [form.locationEn], performSave, localizedDirty);
  }

  return (
    <Card className="p-4 md:p-5">
      <h2 className="text-xl font-semibold text-slate-900">Contact details</h2>
      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Loading…</p>
      ) : (
        <div data-bilingual-form tabIndex={-1} data-admin-editor={saveGuard.editorId} inert={saving || loadFailed} className="mt-5 space-y-4">
          <ContentLanguageSwitch errors={errors.fieldErrors} value={language} onChange={setLanguage} />
          {([[
            "email",
            "Email *",
          ], ["telephone", "Telephone"], ["location", "Location (ΕΛ)"], [
            "locationEn",
            "Τοποθεσία",
          ]] as const).filter(([key]) =>
            key === "email" || key === "telephone" || key === (language === "el" ? "location" : "locationEn")
          ).map(([key, label]) => (
            <label key={key} className="block text-sm font-medium text-slate-700">
              {key === "location" || key === "locationEn" ? "Τοποθεσία" : label}
              <input
                value={form[key]}
                onChange={(event) => {
                  setSaved(false);
                errors.clearFieldError(key);
                setForm((current) => ({ ...current, [key]: event.target.value }));
                  if (key === "location" || key === "locationEn") setLocalizedDirty(true);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-[rgb(var(--primary))]"
              />
              <FormFieldError errors={errors.fieldErrors[key]} />
            </label>
          ))}
          <FormFieldError errors={errors.fieldErrors.form} />
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="rounded-full bg-[rgb(var(--primary))] px-5 py-2 text-sm font-semibold text-button-text disabled:opacity-60"
          >
            {saving ? (en ? "Saving…" : "Αποθήκευση…") : en ? "Save" : "Αποθήκευση"}
          </button>
          {saved && <span className="ml-3 text-sm" role="status">{en ? "Saved" : "Αποθηκεύτηκε"}</span>}
        </div>
      )}
      <GeneralErrorDialog
        open={Boolean(errors.generalError)}
        title={errors.generalError?.title}
        message={errors.generalError?.message ?? ""}
        onClose={errors.closeGeneralError}
        onRetry={loadFailed ? () => { errors.closeGeneralError(); setReload(n => n + 1); } : errors.generalError?.retryable !== false && save}
      />
      <BilingualSaveWarning {...saveGuard.warningProps} />
    </Card>
  );
}
