import Head from "next/head";
import Link from "next/link";
import { useTranslations } from "@/components/hooks/useTranslations";
import { logoutAdmin } from "@/lib/admin-auth";
import { useEffect, useState } from "react";
import { PurchaseRequestsApi } from "@/api/PurchaseRequestsController";

/**
 * MANAGEMENT — Dashboard (landing)
 * - Routed tabs via /management/[section]
 * - Minimal, clean, Greek UI matching your palette
 */

export default function ManagementDashboard() {
  const { requests } = useTranslations();
  const [pending, setPending] = useState<number>();
  useEffect(() => {
    const request = new AbortController();
    const refresh = () => {
      PurchaseRequestsApi.pending(request.signal).then(setPending).catch(() => {
        if (!request.signal.aborted) setPending(undefined);
      });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      request.abort();
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const tabs = [
    { key: "requests", label: requests.headingAdmin, href: "/dashboard/purchase-requests" },
    { key: "home", label: "ΑΡΧΙΚΗ", href: "/dashboard/home" },
    { key: "navbar", label: "ΕΜΦΑΝΙΣΗ", href: "/dashboard/navbar" },
    { key: "services", label: "ΥΠΗΡΕΣΙΕΣ", href: "/dashboard/services" },
    { key: "seminars", label: "ΣΕΜΙΝΑΡΙΑ", href: "/dashboard/seminars" },
    { key: "ebook", label: "EBOOK", href: "/dashboard/ebook" },
    // Ceramics paused. Restore common in useTranslations above when re-enabling.
    // { key: "ceramics", label: common.nav.ceramics, href: "/dashboard/ceramics" },
    { key: "blog", label: "BLOG", href: "/dashboard/blog" },
    { key: "contact", label: "ΕΠΙΚΟΙΝΩΝΙΑ", href: "/dashboard/contact" },
  ];

  async function handleLogout() {
    await logoutAdmin();
  }

  return (
    <>
      <Head>
        <title>Διαχείριση | Dashboard</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>

      <div className="min-h-[70vh] bg-bg text-slate-800">
        <div className="mx-auto max-w-6xl px-4 md:px-6 lg:px-8 py-8 md:py-12">
          <section className="mb-8">
            <div className="rounded-2xl bg-white/80 backdrop-blur-sm shadow-sm border border-slate-200/50 p-6 md:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">
                    Καλωσήρθες στον Πίνακα Διαχείρισης
                  </h1>

                  <p className="mt-2 max-w-3xl leading-relaxed text-slate-600">
                    Επίλεξε ενότητα για επεξεργασία περιεχομένου. Κάθε καρτέλα
                    ανοίγει σε ξεχωριστή σελίδα.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-full border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-700 transition hover:border-rose-400 hover:bg-rose-50"
                >
                  Αποσύνδεση
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {tabs.map((t) => (
                  <Link
                    key={t.key}
                    href={t.href}
                    className="inline-flex flex-wrap items-center justify-center gap-2 rounded-3xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-3 py-1.5 text-sm text-[rgb(var(--ink))] transition hover:border-[rgb(var(--primary))] hover:text-[rgb(var(--primary-dark))]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--primary))]" />
                    {t.label}
                    {t.key === "requests" && pending !== undefined && (
                      <span className="rounded-full bg-[rgb(var(--primary))] px-2 py-0.5 text-xs text-[rgb(var(--button-text))]">
                        {requests.pending} · {pending}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
