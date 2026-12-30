import { useEffect, useState } from "react";
import { PageHeaderApi } from "@/api/PageHeaderController";
import type { ApiFieldErrors } from "@/api/_axios-client";
import FormFieldError from "@/components/admin/FormFieldError";
import GeneralErrorDialog from "@/components/admin/GeneralErrorDialog";
import BilingualSaveWarning from "@/components/admin/BilingualSaveWarning";
import ContentLanguageSwitch, { type ContentLanguage } from "@/components/admin/ContentLanguageSwitch";
import { useBilingualSaveGuard } from "@/components/admin/useBilingualSaveGuard";
import { useFormErrors } from "@/components/hooks/useFormErrors";
import {
  checkPair,
  errorInputClass,
} from "@/lib/form-validation";

type PageHeaderEditorProps = {
  pageKey: string;
  fallbackTitle: string;
  fallbackDescription: string;
};

const fieldClass =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 " +
  "text-slate-900 outline-none transition " +
  "focus:border-[rgb(var(--primary))] " +
  "focus:ring-4 focus:ring-[rgb(var(--primary)/0.18)]";

function validatePageHeader(
  title: string,
  description: string,
  titleEn: string,
  descriptionEn: string,
): ApiFieldErrors {
  const errors: ApiFieldErrors = {};
  checkPair(errors, "title", title, titleEn, 1000);
  checkPair(errors, "description", description, descriptionEn, 10000);

  return errors;
}

export default function PageHeaderEditor({
  pageKey,
  fallbackTitle,
  fallbackDescription,
}: PageHeaderEditorProps) {
  const [title, setTitle] = useState(fallbackTitle);
  const [titleEn, setTitleEn] = useState("");
  const [description, setDescription] =
    useState(fallbackDescription);
  const [descriptionEn, setDescriptionEn] = useState("");
  const [language, setLanguage] = useState<ContentLanguage>("el");
  const [localizedDirty, setLocalizedDirty] = useState(false);
  const saveGuard = useBilingualSaveGuard(setLanguage);

  const [open, setOpen] = useState(false);

  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const {
    fieldErrors,
    generalError,
    clearFieldError,
    clearAllErrors,
    applyFrontendErrors,
    applyApiError,
    closeGeneralError,
  } = useFormErrors(true);

  useEffect(() => {
    let mounted = true;

    async function loadPageHeader() {
      try {
        setLoading(true);
        setLoadFailed(false);
        setSaved(false);
        clearAllErrors();

        const pageHeader = await PageHeaderApi.get(pageKey);

        if (!mounted) {
          return;
        }

        setTitle(pageHeader.title || fallbackTitle);
        setTitleEn(pageHeader.titleEn || "");
        setDescription(
          pageHeader.description || fallbackDescription,
        );
        setDescriptionEn(pageHeader.descriptionEn || "");
        setLocalizedDirty(false);
      } catch (error: unknown) {
        if (!mounted) {
          return;
        }

        setTitle(fallbackTitle);
        setTitleEn("");
        setDescription(fallbackDescription);
        setDescriptionEn("");

        const status = (error as { status?: number })?.status;

        /*
         * If the record does not exist yet, the PUT endpoint
         * will create it when the user saves.
         */
        if (status !== 404) {
          setLoadFailed(true);
          applyApiError(
            error,
            "Δεν ήταν δυνατή η φόρτωση του κειμένου της σελίδας.",
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadPageHeader();

    return () => {
      mounted = false;
    };
  }, [
    reload,
    pageKey,
    fallbackTitle,
    fallbackDescription,
    applyApiError,
    clearAllErrors,
  ]);

  useEffect(() => {
    if (!saved) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setSaved(false);
    }, 2000);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [saved]);

  async function performSavePageHeader() {
    if (saving || loading || loadFailed) return;
    const errors = validatePageHeader(title, description, titleEn, descriptionEn);

    if (!applyFrontendErrors(errors)) {
      setOpen(true);
      return;
    }

    try {
      setSaving(true);
      setSaved(false);

      const cleanTitle = title.trim();
      const cleanTitleEn = titleEn.trim();
      const cleanDescription = description.trim();
      const cleanDescriptionEn = descriptionEn.trim();

      await PageHeaderApi.update(pageKey, {
        title: cleanTitle,
        titleEn: cleanTitleEn,
        description: cleanDescription,
        descriptionEn: cleanDescriptionEn,
      });

      setTitle(cleanTitle);
      setTitleEn(cleanTitleEn);
      setDescription(cleanDescription);
      setDescriptionEn(cleanDescriptionEn);

      clearAllErrors();
      setSaved(true);
      setLocalizedDirty(false);
    } catch (error: unknown) {
      applyApiError(
        error,
        "Δεν ήταν δυνατή η αποθήκευση του κειμένου της σελίδας.",
      );
    } finally {
      setSaving(false);
    }
  }

  function savePageHeader() {
    saveGuard.requestSave(
      [title, description],
      [titleEn, descriptionEn],
      performSavePageHeader,
      localizedDirty,
    );
  }

  function resetValues() {
    clearAllErrors();

    setTitle(fallbackTitle);
    setTitleEn("");
    setDescription(fallbackDescription);
    setDescriptionEn("");

    setSaved(false);
    setLanguage("el");
    setLocalizedDirty(true);
  }

  return (
    <>
    <section className="mb-6 rounded-2xl bg-white/80 p-5 shadow-sm backdrop-blur-sm border border-[rgb(var(--border)/0.8)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">
              Κείμενο κορυφής δημόσιας σελίδας
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {loading
                ? "Φόρτωση κειμένου…"
                : title || fallbackTitle}
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => setOpen((current) => !current)}
            className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm transition hover:border-[rgb(var(--primary))]"
          >
            {open ? "Σύμπτυξη" : "Επέκταση"}
          </button>
        </div>

        {open && (
          <>
            <p className="mt-4 text-sm text-slate-600">
              Επεξεργαστείτε τον τίτλο και την περιγραφή που
              εμφανίζονται στην κορυφή της δημόσιας σελίδας.
            </p>

            {loading ? (
              <div className="mt-5 space-y-4 animate-pulse">
                <div className="h-11 rounded-xl bg-slate-100" />
                <div className="h-28 rounded-xl bg-slate-100" />
              </div>
            ) : (
              <div data-admin-editor={saveGuard.editorId} inert={saving || loadFailed} className="mt-5 space-y-4">
                <ContentLanguageSwitch errors={fieldErrors} value={language} onChange={setLanguage} />
                {language === "el" ? <>
                <div data-bilingual-form tabIndex={-1}>
                  <label className="block text-sm font-medium text-slate-700">
                    Τίτλος σελίδας{" "}
                    <span
                      className="text-rose-600"
                      aria-hidden="true"
                    >
                      *
                    </span>
                  </label>

                  <input
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setSaved(false);
                      setLocalizedDirty(true);
                      clearFieldError("title");
                    }}
                    className={errorInputClass(
                      Boolean(fieldErrors.title),
                      fieldClass,
                    )}
                    placeholder="Τίτλος δημόσιας σελίδας"
                  />
                  <small className="block text-right text-slate-500">{(title ?? "").length} / 1000</small>

                  <FormFieldError errors={fieldErrors.title} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Περιγραφή σελίδας{" "}
                    <span
                      className="text-rose-600"
                      aria-hidden="true"
                    >
                      *
                    </span>
                  </label>

                  <textarea
                    value={description}
                    rows={4}
                    onChange={(event) => {
                      setDescription(event.target.value);
                      setSaved(false);
                      setLocalizedDirty(true);
                      clearFieldError("description");
                    }}
                    className={errorInputClass(
                      Boolean(fieldErrors.description),
                      `${fieldClass} resize-y`,
                    )}
                    placeholder="Σύντομη περιγραφή της δημόσιας σελίδας"
                  />
                  <small className="block text-right text-slate-500">{(description ?? "").length} / 10000</small>

                  <FormFieldError
                    errors={fieldErrors.description}
                  />
                </div>

                </> : <div data-bilingual-form tabIndex={-1} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Τίτλος σελίδας{" "}
                    </label>
                    <input
                      value={titleEn}
                      onChange={(event) => {
                        setTitleEn(event.target.value);
                        setSaved(false);
                        setLocalizedDirty(true);
                        clearFieldError("titleEn");
                      }}
                      className={errorInputClass(Boolean(fieldErrors.titleEn), fieldClass)}
                      placeholder="Τίτλος δημόσιας σελίδας"
                    />
                    <small className="block text-right text-slate-500">{(titleEn ?? "").length} / 1000</small>
                    <FormFieldError errors={fieldErrors.titleEn} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Περιγραφή σελίδας{" "}
                    </label>
                    <textarea
                      value={descriptionEn}
                      rows={4}
                      onChange={(event) => {
                        setDescriptionEn(event.target.value);
                        setSaved(false);
                        setLocalizedDirty(true);
                        clearFieldError("descriptionEn");
                      }}
                      className={errorInputClass(Boolean(fieldErrors.descriptionEn), `${fieldClass} resize-y`)}
                      placeholder="Σύντομη περιγραφή της δημόσιας σελίδας"
                    />
                    <small className="block text-right text-slate-500">{(descriptionEn ?? "").length} / 10000</small>
                    <FormFieldError errors={fieldErrors.descriptionEn} />
                  </div>
                </div>}

                <FormFieldError errors={fieldErrors.form} />

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={savePageHeader}
                    disabled={saving || loadFailed}
                    className={[
                      "rounded-full px-4 py-2 text-sm font-semibold text-button-text transition",
                      saving
                        ? "cursor-wait bg-[rgb(var(--primary)/0.7)]"
                        : "bg-[rgb(var(--primary))] hover:bg-[rgb(var(--primary-dark))]",
                    ].join(" ")}
                  >
                    {saving
                      ? "Αποθήκευση…"
                      : "Αποθήκευση κειμένου"}
                  </button>

                  <button
                    type="button"
                    onClick={resetValues}
                    disabled={saving || loadFailed}
                    className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm transition hover:border-[rgb(var(--primary))] disabled:opacity-60"
                  >
                    Επαναφορά αρχικού κειμένου
                  </button>

                  {saved && (
                    <span className="text-sm font-medium text-[rgb(var(--primary))]">
                      Αποθηκεύτηκε.
                    </span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <GeneralErrorDialog
        open={Boolean(generalError)}
        title={generalError?.title}
        message={generalError?.message ?? ""}
        onClose={closeGeneralError}
        onRetry={loadFailed ? () => setReload(n => n + 1) : generalError?.retryable !== false && savePageHeader}
      />
      <BilingualSaveWarning {...saveGuard.warningProps} />
    </>
  );
}
