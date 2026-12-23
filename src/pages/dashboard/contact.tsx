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
import { type ApiFieldErrors } from "@/api/_axios-client";
import FormFieldError from "@/components/admin/FormFieldError";
import GeneralErrorDialog from "@/components/admin/GeneralErrorDialog";
import BilingualSaveWarning from "@/components/admin/BilingualSaveWarning";
import ContentLanguageSwitch, { type ContentLanguage } from "@/components/admin/ContentLanguageSwitch";
import { useBilingualSaveGuard } from "@/components/admin/useBilingualSaveGuard";
import { useFormErrors } from "@/components/hooks/useFormErrors";
import {
  addValidationError,
  errorInputClass,
  isValidEmail,
} from "@/lib/form-validation";
import PageHeaderEditor from "@/components/admin/PageHeaderEditor";
import {
  deleteSeminarRegistration,
  getSeminarRegistrations,
  updateSeminarRegistration,
  type SeminarRegistration,
} from "@/api/SeminarsController";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className,
  children,
}) => (
  <div
    className={cx(
      "rounded-2xl bg-white backdrop-blur-sm shadow-sm border border-[rgba(var(--border),0.8)]",
      className,
    )}
  >
    {children}
  </div>
);

type Tab =
  | "seminars"
  | "messages"
  | "newsletter"
  | "contactInfo"
  | "calendar";

/* ================= Page ================= */

export default function ManagementContactPage() {
  const [active, setActive] = useState<Tab>("messages");
  const publicPageHref =
    active === "seminars"
      ? "/seminars"
      : active === "calendar"
        ? "/contact/book"
        : "/contact/form";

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
                { key: "seminars", label: "Συμμετοχές σε σεμινάρια" },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setActive(t.key as Tab)}
                  className={cx(
                    "rounded-full px-4 py-2 text-sm font-medium transition",
                    active === t.key
                      ? "bg-[rgb(var(--primary))] text-white"
                      : "border border-[rgba(var(--border),0.9)] bg-white hover:border-[rgb(var(--primary))]",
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

          {active === "seminars" && <SeminarRegistrationsManager />}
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

function validateSeminarRegistration(value: { name: string; email: string }): ApiFieldErrors {
  const errors: ApiFieldErrors = {};

  if (!value.name.trim()) {
    addValidationError(errors, "name", "Το ονοματεπώνυμο είναι υποχρεωτικό.");
  }

  if (!value.email.trim()) {
    addValidationError(errors, "email", "Το email είναι υποχρεωτικό.");
  } else if (!isValidEmail(value.email)) {
    addValidationError(errors, "email", "Το email δεν είναι έγκυρο.");
  }

  return errors;
}

function SeminarRegistrationsManager() {
  const [registrations, setRegistrations] = useState<SeminarRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const errors = useFormErrors();

  useEffect(() => {
    let mounted = true;

    void (async () => {
      try {
        setLoading(true);
        const data = await getSeminarRegistrations();
        if (mounted) setRegistrations(data);
      } catch (error: unknown) {
        if (mounted) {
          errors.applyApiError(
            error,
            "Δεν ήταν δυνατή η φόρτωση των αιτημάτων συμμετοχής.",
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [errors.applyApiError]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function handleSave(
    registration: SeminarRegistration,
    payload: { name: string; email: string },
  ) {
    try {
      setBusyId(registration.id);
      await updateSeminarRegistration(registration.id, payload);
      setRegistrations((current) =>
        current.map((item) =>
          item.id === registration.id ? { ...item, ...payload } : item,
        ),
      );
      setToast("Το αίτημα ενημερώθηκε.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Θέλετε να διαγράψετε αυτό το αίτημα συμμετοχής;")) return;

    try {
      setBusyId(id);
      await deleteSeminarRegistration(id);
      setRegistrations((current) => current.filter((item) => item.id !== id));
      setToast("Το αίτημα διαγράφηκε.");
    } catch (error: unknown) {
      errors.applyApiError(error, "Δεν ήταν δυνατή η διαγραφή του αιτήματος.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Card className="overflow-hidden">
        {loading ? (
          <div className="px-4 py-6 text-center text-sm text-slate-500">
            Φόρτωση αιτημάτων συμμετοχής…
          </div>
        ) : registrations.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-slate-500">
            Δεν υπάρχουν αιτήματα συμμετοχής σε σεμινάρια.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {registrations.map((registration) => (
              <SeminarRegistrationCard
                key={registration.id}
                row={registration}
                busy={busyId === registration.id}
                onSave={handleSave}
                onDelete={handleDelete}
              />
            ))}
          </div>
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

function SeminarRegistrationCard({
  row,
  busy,
  onSave,
  onDelete,
}: {
  row: SeminarRegistration;
  busy: boolean;
  onSave: (
    registration: SeminarRegistration,
    payload: { name: string; email: string },
  ) => Promise<void>;
  onDelete: (id: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(row.name);
  const [email, setEmail] = useState(row.email);
  const errors = useFormErrors();

  useEffect(() => {
    setName(row.name);
    setEmail(row.email);
    setEditing(false);
    errors.clearAllErrors();
  }, [errors.clearAllErrors, row]);

  function cancelEditing() {
    setName(row.name);
    setEmail(row.email);
    setEditing(false);
    errors.clearAllErrors();
  }

  async function save() {
    const payload = { name: name.trim(), email: email.trim() };
    if (!errors.applyFrontendErrors(validateSeminarRegistration(payload))) return;

    try {
      await onSave(row, payload);
      setEditing(false);
    } catch (error: unknown) {
      errors.applyApiError(error, "Δεν ήταν δυνατή η αποθήκευση του αιτήματος.");
    }
  }

  return (
    <div className="p-4 md:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[rgba(var(--primary),0.1)] px-3 py-1 text-xs font-semibold text-[rgba(var(--primary),0.72)]">
              #{row.id}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
              Αίτημα: {new Date(row.createdAt).toLocaleString("el-GR")}
            </span>
          </div>

          <h3 className="mt-3 text-lg font-semibold text-slate-900">{row.name}</h3>
          <p className="mt-1 text-sm font-medium text-slate-700">
            Σεμινάριο: {row.seminarTitle || `#${row.seminarId}`}
          </p>
          {row.seminarDateTime && (
            <p className="mt-1 text-sm text-slate-500">
              {new Date(row.seminarDateTime).toLocaleString("el-GR")}
              {row.seminarType ? ` · ${row.seminarType}` : ""}
            </p>
          )}
          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Email</div>
            <div className="mt-0.5 break-all text-slate-800">{row.email}</div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => (editing ? cancelEditing() : setEditing(true))}
            disabled={busy}
            className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[rgb(var(--primary))]"
          >
            {editing ? "Κλείσιμο επεξεργασίας" : "Επεξεργασία"}
          </button>
          <button
            type="button"
            onClick={() => onDelete(row.id)}
            disabled={busy}
            className="rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            {busy ? "Διαγραφή…" : "Διαγραφή"}
          </button>
        </div>
      </div>

      {editing && (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Ονοματεπώνυμο <span className="text-rose-600">*</span>
              </label>
              <input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  errors.clearFieldError("name");
                }}
                disabled={busy}
                className={errorInputClass(
                  Boolean(errors.fieldErrors.name),
                  "h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[rgb(var(--primary))]",
                )}
              />
              <FormFieldError errors={errors.fieldErrors.name} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Email <span className="text-rose-600">*</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  errors.clearFieldError("email");
                }}
                disabled={busy}
                className={errorInputClass(
                  Boolean(errors.fieldErrors.email),
                  "h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[rgb(var(--primary))]",
                )}
              />
              <FormFieldError errors={errors.fieldErrors.email} />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={cancelEditing}
              disabled={busy}
              className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Άκυρο
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="rounded-full bg-[rgb(var(--primary))] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Αποθήκευση…" : "Αποθήκευση"}
            </button>
          </div>
        </div>
      )}

      <GeneralErrorDialog
        open={Boolean(errors.generalError)}
        title={errors.generalError?.title}
        message={errors.generalError?.message ?? ""}
        onClose={errors.closeGeneralError}
        onRetry={save}
      />
    </div>
  );
}

/* =============== NEWSLETTER =============== */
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
        console.error(error);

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
      console.error(error);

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
      console.error(error);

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
              className="rounded-full bg-[rgb(var(--primary))] px-4 py-2 text-sm font-medium text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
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
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-[rgb(var(--primary))] focus:ring-4 focus:ring-[rgba(var(--primary),0.12)]"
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
        console.error(error);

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
      console.error(error);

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
  const errors = useFormErrors();

  useEffect(() => {
    void (async () => {
      try {
        setLoading(true);
        const records = await ContactInfoApi.list();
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
        errors.applyApiError(error, "Unable to load contact details.");
      } finally {
        setLoading(false);
      }
    })();
  }, [errors.applyApiError]);

  async function performSave() {
    try {
      setSaving(true);
      const payload = {
        email: form.email.trim(),
        telephone: form.telephone.trim(),
        location: form.location.trim(),
        locationEn: form.locationEn.trim(),
      };

      if (item) {
        await ContactInfoApi.update(item.id, payload);
        const fresh = await ContactInfoApi.get(item.id);
        setItem(fresh);
      } else {
        setItem(await ContactInfoApi.create(payload));
      }
      errors.clearAllErrors();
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
        <div className="mt-5 space-y-4">
          <ContentLanguageSwitch value={language} onChange={setLanguage} />
          {([[
            "email",
            "Email",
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
                  setForm((current) => ({ ...current, [key]: event.target.value }));
                  if (key === "location" || key === "locationEn") setLocalizedDirty(true);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-[rgb(var(--primary))]"
              />
            </label>
          ))}
          <FormFieldError errors={errors.fieldErrors.form} />
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="rounded-full bg-[rgb(var(--primary))] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      )}
      <GeneralErrorDialog
        open={Boolean(errors.generalError)}
        title={errors.generalError?.title}
        message={errors.generalError?.message ?? ""}
        onClose={errors.closeGeneralError}
        onRetry={save}
      />
      <BilingualSaveWarning {...saveGuard.warningProps} />
    </Card>
  );
}
