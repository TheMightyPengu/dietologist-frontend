import { useRef } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { NavbarApi, type NavbarGetDto } from "@/api/NavbarController";
import { toMediaUrl, type ApiFieldErrors } from "@/api/_axios-client";
import FormFieldError from "@/components/admin/FormFieldError";
import GeneralErrorDialog from "@/components/admin/GeneralErrorDialog";
import BilingualSaveWarning from "@/components/admin/BilingualSaveWarning";
import ContentLanguageSwitch, { type ContentLanguage } from "@/components/admin/ContentLanguageSwitch";
import { useBilingualSaveGuard } from "@/components/admin/useBilingualSaveGuard";
import { useFormErrors } from "@/components/hooks/useFormErrors";
import {
  addValidationError,
  errorInputClass,
  checkPair,
  validateImageFile,
} from "@/lib/form-validation";
import { useWebsiteTheme } from "@/components/WebsiteThemeProvider";
import {
  DEFAULT_MAIN_THEME,
  generateWebsiteTheme,
  getMainThemeColors,
  isValidHexColor,
  type MainThemeColors,
} from "@/lib/Websitetheme";

const FALLBACK_NAVBAR: NavbarGetDto = {
  id: 0,
  title: "Dietitian",
  imageUrl: "/logo.svg",
};

function validateTheme(theme: MainThemeColors): ApiFieldErrors {
  const errors: ApiFieldErrors = {};

  for (const [field, value] of Object.entries(theme)) {
    if (!isValidHexColor(value)) {
      addValidationError(
        errors,
        field,
        "Το χρώμα πρέπει να έχει μορφή #RRGGBB.",
      );
    }
  }

  return errors;
}

type ThemeColorFieldProps = {
  label: string;
  description: string;
  value: string;
  errors?: string[];
  onChange: (value: string) => void;
};

function ThemeColorField({
  label,
  description,
  value,
  errors,
  onChange,
}: ThemeColorFieldProps) {
  const pickerValue = isValidHexColor(value) ? value : "#000000";

  const hasError = Boolean(errors?.length);

  return (
    <label className="block">
      <span className="block text-sm font-medium text-[rgb(var(--ink))]">
        {label}{" "}
        <span className="text-rose-600" aria-hidden="true">
          *
        </span>
      </span>

      <span className="mt-1 block text-xs text-[rgb(var(--muted))]">
        {description}
      </span>

      <div className="mt-2 flex items-center gap-3">
        <input
          type="color"
          value={pickerValue}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] p-1"
        />

        <input
          type="text"
          value={value}
          maxLength={7}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className={errorInputClass(
            hasError,
            "min-w-0 flex-1 rounded-xl border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] px-4 py-2.5 font-mono text-sm uppercase outline-none focus:border-[rgb(var(--primary))] focus:ring-2 focus:ring-[rgb(var(--primary)/0.18)]",
          )}
          placeholder="#698556"
        />
      </div>

      <FormFieldError errors={errors} />
    </label>
  );
}

export default function DashboardNavbar() {
  // Navbar state
  const en = useRouter().locale === "en";
  const [navbar, setNavbar] = useState<NavbarGetDto | null>(null);

  const [title, setTitle] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [language, setLanguage] = useState<ContentLanguage>("el");
  const [localizedDirty, setLocalizedDirty] = useState(false);
  const saveGuard = useBilingualSaveGuard(setLanguage);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [imagePreview, setImagePreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const navbarForm = useFormErrors(true);

  const { theme, loadFailed, refresh, save } = useWebsiteTheme();
  const [draft, setDraft] = useState<{ colors: MainThemeColors; revision: number } | null>(null);
  const [themeSaving, setThemeSaving] = useState(false);
  const [themeSaved, setThemeSaved] = useState(false);
  const themeForm = useFormErrors();
  const mainTheme = draft?.colors ?? (theme ? getMainThemeColors(theme) : DEFAULT_MAIN_THEME);
  const generatedTheme = !draft && theme ? theme : generateWebsiteTheme(mainTheme);

  const loadVersion = useRef(0);
  async function loadNavbar(): Promise<void> {
    const version = ++loadVersion.current;
    try {
      setLoading(true);
      navbarForm.clearAllErrors();

      const [data] = await NavbarApi.list();
      if (version !== loadVersion.current) return;
      if (!data) {
        navbarForm.showGeneralError(
          en ? "No navigation record is available." : "Δεν βρέθηκε μενού.",
          en ? "Navigation unavailable" : "Το μενού δεν είναι διαθέσιμο",
        );
      }
      const current = data ?? FALLBACK_NAVBAR;

      setNavbar(current);
      setTitle(current.title || "");
      setTitleEn(current.titleEn || "");
      setLocalizedDirty(false);
      setImagePreview(current.imageUrl || "");
    } catch (error: unknown) {
      if (version !== loadVersion.current) return;

      navbarForm.applyApiError(error, "Δεν ήταν δυνατή η φόρτωση του navbar.");
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }

  useEffect(() => {
    void loadNavbar();
  }, []);

  useEffect(() => {
    if (!saved) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setSaved(false);
    }, 2000);

    return () => window.clearTimeout(timeout);
  }, [saved]);

  useEffect(() => {
    if (!themeSaved) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setThemeSaved(false);
    }, 2500);

    return () => window.clearTimeout(timeout);
  }, [themeSaved]);

  async function performNavbarSave(): Promise<void> {
    if (saving || loading) return;
    const errors: ApiFieldErrors = {};

    checkPair(errors, "title", title, titleEn, 255, false);
    validateImageFile(imageFile, "imageFile", errors);

    if (!navbarForm.applyFrontendErrors(errors)) {
      return;
    }

    if (!navbar?.id) {
      navbarForm.showGeneralError(
        en ? "No navigation record is available. Reload the page before editing." : "Δεν βρέθηκε μενού. Ανανεώστε τη σελίδα πριν την επεξεργασία.",
        en ? "Navigation unavailable" : "Το μενού δεν είναι διαθέσιμο",
      );

      return;
    }

    try {
      setSaving(true);
      setSaved(false);

      const fresh = await NavbarApi.update(navbar.id, {
        title: title.trim(),
        titleEn: titleEn.trim(),
        imageFile: imageFile ?? undefined,
      });

      setNavbar(fresh);
      setTitle(fresh.title || "");
      setTitleEn(fresh.titleEn || "");
      setImageFile(null);
      setImagePreview(fresh.imageUrl || "");

      navbarForm.clearAllErrors();
      setSaved(true);
      setLocalizedDirty(false);
    } catch (error: unknown) {

      navbarForm.applyApiError(
        error,
        "Δεν ήταν δυνατή η αποθήκευση του navbar.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleNavbarSave(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    saveGuard.requestSave([title], [titleEn], performNavbarSave, localizedDirty);
  }

  function handleMainColorChange(
    field: keyof MainThemeColors,
    value: string,
  ): void {
    setThemeSaved(false);
    themeForm.clearFieldError(field);

    if (!theme) return;
    setDraft(current => ({
      revision: current?.revision ?? theme.revision,
      colors: { ...(current?.colors ?? getMainThemeColors(theme)), [field]: value },
    }));
  }

  async function handleThemeSave(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    if (!theme || themeSaving) return;
    const errors = validateTheme(mainTheme);

    if (!themeForm.applyFrontendErrors(errors)) {
      return;
    }

    try {
      setThemeSaving(true);
      setThemeSaved(false);

      await save({
        ...generatedTheme,
        revision: draft?.revision ?? theme.revision,
      });
      setDraft(null);
      themeForm.clearAllErrors();
      setThemeSaved(true);
    } catch (error: unknown) {
      const failure = themeForm.applyApiError(error);
      if (failure.status === 409) {
        themeForm.showGeneralError(
          en ? "The colours changed in another tab. Copy your edits, then cancel to see the latest colours."
            : "Τα χρώματα άλλαξαν σε άλλη καρτέλα. Αντιγράψτε τις αλλαγές σας και πατήστε ακύρωση για να δείτε τα τελευταία χρώματα.",
          en ? "Colours changed" : "Τα χρώματα άλλαξαν",
        );
      }
    } finally {
      setThemeSaving(false);
    }
  }

  function handleThemeCancel(): void {
    setDraft(null);
    setThemeSaved(false);
    themeForm.clearAllErrors();
  }

  function handleThemeReset(): void {
    if (!theme) return;
    setDraft({ colors: DEFAULT_MAIN_THEME, revision: theme.revision });
    setThemeSaved(false);
    themeForm.clearAllErrors();
  }

  const navbarPreviewUrl = imagePreview.startsWith("/media")
    ? toMediaUrl(imagePreview)
    : imagePreview;

  return (
    <>
      <Head>
        <title>Navbar και χρώματα | Dashboard</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>

      <div className="min-h-[70vh] text-slate-800">
        <div className="mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/dashboard"
              className="text-sm text-slate-500 transition hover:text-[rgb(var(--primary))]"
            >
              ← Πίσω στο Dashboard
            </Link>

            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] px-4 py-2 text-sm font-medium text-[rgb(var(--ink))] transition hover:border-[rgb(var(--primary))]"
            >
              Προβολή σελίδας
            </Link>
          </div>

          {/* Navbar settings */}
          <section className="rounded-2xl border border-[rgb(var(--border)/0.8)] bg-[rgb(var(--surface)/0.88)] p-6 shadow-sm backdrop-blur-sm md:p-8">
            <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--ink))] md:text-3xl">
              Διαχείριση Navbar
            </h1>

            <p className="mt-2 text-[rgb(var(--muted))]">
              Εδώ μπορείς να αλλάξεις τον τίτλο και την εικόνα που εμφανίζονται
              στο navbar.
            </p>

            {loading ? (
              <div className="mt-8 space-y-4 animate-pulse">
                <div className="h-11 rounded-xl bg-[rgb(var(--primary)/0.12)]" />
                <div className="h-11 rounded-xl bg-[rgb(var(--primary)/0.12)]" />
                <div className="h-24 rounded-2xl bg-[rgb(var(--primary)/0.12)]" />
              </div>
            ) : (
              <form data-admin-editor={saveGuard.editorId} inert={saving || !navbar?.id} onSubmit={handleNavbarSave} className="mt-8 space-y-6">
                <ContentLanguageSwitch errors={navbarForm.fieldErrors} value={language} onChange={setLanguage} />
                {language === "el" ? <div data-bilingual-form tabIndex={-1}>
                  <label
                    htmlFor="navbar-title"
                    className="mb-2 block text-sm font-medium text-[rgb(var(--ink))]"
                  >
                    Τίτλος Navbar
                  </label>

                  <input
                    id="navbar-title"
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setLocalizedDirty(true);
                      navbarForm.clearFieldError("title");
                    }}
                    className={errorInputClass(
                      Boolean(navbarForm.fieldErrors.title),
                      "w-full rounded-xl border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] px-4 py-3 text-sm outline-none focus:border-[rgb(var(--primary))] focus:ring-2 focus:ring-[rgb(var(--primary)/0.18)]",
                    )}
                    placeholder="π.χ. Διαιτολογικό Κέντρο"
                  />
                  <small className="block text-right text-slate-500">{(title ?? "").length} / 255</small>

                  <FormFieldError errors={navbarForm.fieldErrors.title} />
                </div> : <div data-bilingual-form tabIndex={-1}>
                  <label
                    htmlFor="navbar-title-en"
                    className="mb-2 block text-sm font-medium text-[rgb(var(--ink))]"
                  >
                    Τίτλος Navbar
                  </label>
                  <input
                    id="navbar-title-en"
                    value={titleEn}
                    onChange={(event) => {
                      setTitleEn(event.target.value);
                      setLocalizedDirty(true);
                      navbarForm.clearFieldError("titleEn");
                    }}
                    className={errorInputClass(
                      Boolean(navbarForm.fieldErrors.titleEn),
                      "w-full rounded-xl border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] px-4 py-3 text-sm outline-none focus:border-[rgb(var(--primary))] focus:ring-2 focus:ring-[rgb(var(--primary)/0.18)]",
                    )}
                  />
                  <small className="block text-right text-slate-500">{(titleEn ?? "").length} / 255</small>
                  <FormFieldError errors={navbarForm.fieldErrors.titleEn} />
                </div>}

                <div>
                  <label
                    htmlFor="navbar-image"
                    className="mb-2 block text-sm font-medium text-[rgb(var(--ink))]"
                  >
                    Εικόνα / Logo
                  </label>

                  <input
                    id="navbar-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;

                      setImageFile(file);

                      navbarForm.clearFieldError("imageFile");
                      navbarForm.clearFieldError("imageAssetId");

                      if (file) {
                        setImagePreview(URL.createObjectURL(file));
                      }

                      event.target.value = "";
                    }}
                    className={errorInputClass(
                      Boolean(
                        navbarForm.fieldErrors.imageFile ||
                        navbarForm.fieldErrors.imageAssetId,
                      ),
                      "w-full rounded-xl border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] px-4 py-2.5 text-sm outline-none focus:border-[rgb(var(--primary))] focus:ring-2 focus:ring-[rgb(var(--primary)/0.18)] file:mr-3 file:rounded-lg file:border-0 file:bg-[rgb(var(--primary)/0.1)] file:px-3 file:py-1 file:text-sm file:font-medium file:text-[rgb(var(--primary))]",
                    )}
                  />

                  <FormFieldError
                    errors={[
                      ...(navbarForm.fieldErrors.imageFile ?? []),
                      ...(navbarForm.fieldErrors.imageAssetId ?? []),
                    ]}
                  />
                </div>

                <div className="rounded-2xl border border-[rgb(var(--border)/0.9)] bg-[rgb(var(--surface-soft)/0.7)] p-5">
                  <p className="mb-4 text-sm font-medium text-[rgb(var(--ink))]">
                    Προεπισκόπηση Navbar
                  </p>

                  <div className="flex items-center gap-4 rounded-xl border border-[rgb(var(--border)/0.9)] bg-[rgb(var(--surface))] px-4 py-3">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-[rgb(var(--border)/0.9)] bg-[rgb(var(--primary)/0.08)]">
                      {navbarPreviewUrl ? (
                        <Image
                          src={navbarPreviewUrl}
                          alt="Navbar logo preview"
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-[rgb(var(--muted))]">
                          Logo
                        </div>
                      )}
                    </div>

                    <span className="text-lg font-semibold text-[rgb(var(--ink))]">
                      {title || "Τίτλος Navbar"}
                    </span>
                  </div>
                </div>

                <FormFieldError errors={navbarForm.fieldErrors.form} />

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className={[
                      "rounded-full px-6 py-2.5 text-sm font-medium transition",
                      "text-[rgb(var(--button-text))]",
                      saving
                        ? "cursor-wait bg-[rgb(var(--primary)/0.65)]"
                        : "bg-[rgb(var(--primary))] hover:bg-[rgb(var(--primary-dark))]",
                    ].join(" ")}
                  >
                    {saving ? "Αποθήκευση…" : "Αποθήκευση"}
                  </button>

                  {saved && (
                    <span className="text-sm text-[rgb(var(--primary))]">
                      Οι αλλαγές αποθηκεύτηκαν.
                    </span>
                  )}
                </div>
              </form>
            )}
          </section>

          {/* Simplified theme settings */}
          <section className="mt-8 rounded-2xl border border-[rgb(var(--border)/0.8)] bg-[rgb(var(--surface)/0.88)] p-6 shadow-sm backdrop-blur-sm md:p-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-[rgb(var(--ink))] md:text-3xl">
                  Χρώματα ιστοσελίδας
                </h2>

                <p className="mt-2 max-w-2xl text-[rgb(var(--muted))]">
                  Επίλεξε μόνο τα τέσσερα βασικά χρώματα. Οι υπόλοιπες
                  αποχρώσεις δημιουργούνται αυτόματα.
                </p>
              </div>

              <button
                type="button"
                onClick={handleThemeReset}
                disabled={!theme || themeSaving}
                className="self-start rounded-full border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] px-4 py-2 text-sm font-medium text-[rgb(var(--ink))] transition hover:bg-[rgb(var(--surface-soft))] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Επαναφορά αρχικών χρωμάτων
              </button>
            </div>

            {!theme && loadFailed ? (
              <div role="alert" className="mt-6 text-sm">
                Δεν ήταν δυνατή η φόρτωση των χρωμάτων.{" "}
                <button type="button" className="underline" onClick={() => refresh()}>
                  Δοκιμάστε ξανά
                </button>
              </div>
            ) : !theme ? (
              <div className="mt-8 grid gap-5 animate-pulse md:grid-cols-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-20 rounded-xl bg-[rgb(var(--primary)/0.12)]"
                  />
                ))}
              </div>
            ) : (
              <form inert={themeSaving} onSubmit={handleThemeSave} className="mt-8">
                {draft && draft.revision !== theme.revision && (
                  <p role="status" className="mb-4 text-sm text-ink">
                    Τα αποθηκευμένα χρώματα άλλαξαν. Πατήστε «Ακύρωση αλλαγών» για να δείτε τη νέα παλέτα.
                  </p>
                )}
                <fieldset disabled={themeSaving} className="grid gap-6 md:grid-cols-2">
                  <ThemeColorField
                    label="Κύριο χρώμα"
                    description="Κουμπιά, σύνδεσμοι και ενεργά στοιχεία."
                    value={mainTheme.primary}
                    errors={themeForm.fieldErrors.primary}
                    onChange={(value) =>
                      handleMainColorChange("primary", value)
                    }
                  />

                  <ThemeColorField
                    label="Χρώμα έμφασης"
                    description="Διακοσμητικές γραμμές, highlights και δευτερεύοντα στοιχεία."
                    value={mainTheme.accent}
                    errors={themeForm.fieldErrors.accent}
                    onChange={(value) => handleMainColorChange("accent", value)}
                  />

                  <ThemeColorField
                    label="Χρώμα φόντου"
                    description="Το βασικό φόντο της ιστοσελίδας και οι αυτόματες διαβαθμίσεις."
                    value={mainTheme.background}
                    errors={themeForm.fieldErrors.background}
                    onChange={(value) =>
                      handleMainColorChange("background", value)
                    }
                  />

                  <ThemeColorField
                    label="Χρώμα κειμένου"
                    description="Τίτλοι, παράγραφοι και βοηθητικό κείμενο."
                    value={mainTheme.text}
                    errors={themeForm.fieldErrors.text}
                    onChange={(value) => handleMainColorChange("text", value)}
                  />
                </fieldset>

                <div
                  className="mt-8 rounded-3xl border p-6 md:p-8"
                  style={{
                    backgroundColor: generatedTheme.background,
                    borderColor: generatedTheme.border,
                  }}
                >
                  <p
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{
                      color: generatedTheme.muted,
                    }}
                  >
                    Προεπισκόπηση
                  </p>

                  <div
                    className="mt-4 rounded-2xl border p-6 shadow-sm"
                    style={{
                      backgroundColor: generatedTheme.surface,
                      borderColor: generatedTheme.border,
                    }}
                  >
                    <h3
                      className="text-2xl font-bold"
                      style={{
                        color: generatedTheme.ink,
                      }}
                    >
                      Παράδειγμα ενότητας
                    </h3>

                    <p
                      className="mt-2"
                      style={{
                        color: generatedTheme.muted,
                      }}
                    >
                      Οι κάρτες, τα περιγράμματα, τα hover χρώματα και οι απαλές
                      αποχρώσεις παράγονται αυτόματα.
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        className="rounded-full px-5 py-2.5 text-sm font-semibold"
                        style={{
                          backgroundColor: generatedTheme.primary,
                          color: generatedTheme.buttonText,
                        }}
                      >
                        Κύριο κουμπί
                      </button>

                      <button
                        type="button"
                        className="rounded-full px-5 py-2.5 text-sm font-semibold"
                        style={{
                          backgroundColor: generatedTheme.accent,
                          color: getReadablePreviewText(generatedTheme.accent),
                        }}
                      >
                        Δευτερεύον κουμπί
                      </button>
                    </div>

                    <div
                      className="mt-5 rounded-xl border p-4"
                      style={{
                        backgroundColor: generatedTheme.accentSoft,
                        borderColor: generatedTheme.border,
                      }}
                    >
                      <p
                        className="m-0 text-sm"
                        style={{
                          color: generatedTheme.ink,
                        }}
                      >
                        Παράδειγμα απαλού ενημερωτικού στοιχείου.
                      </p>
                    </div>
                  </div>
                </div>

                <FormFieldError errors={themeForm.fieldErrors.form} />

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={themeSaving || (draft !== null && draft.revision !== theme.revision)}
                    className={[
                      "rounded-full px-6 py-2.5 text-sm font-medium transition",
                      "text-[rgb(var(--button-text))]",
                      themeSaving
                        ? "cursor-wait bg-[rgb(var(--primary)/0.65)]"
                        : "bg-[rgb(var(--primary))] hover:bg-[rgb(var(--primary-dark))]",
                    ].join(" ")}
                  >
                    {themeSaving
                      ? "Αποθήκευση χρωμάτων…"
                      : "Αποθήκευση χρωμάτων"}
                  </button>

                  <button
                    type="button"
                    onClick={handleThemeCancel}
                    disabled={themeSaving}
                    className="rounded-full border border-[rgb(var(--border)/1)] bg-[rgb(var(--surface))] px-6 py-2.5 text-sm font-medium text-[rgb(var(--ink))] transition hover:bg-[rgb(var(--surface-soft))] disabled:opacity-60"
                  >
                    Ακύρωση αλλαγών
                  </button>

                  {themeSaved && (
                    <span className="text-sm text-[rgb(var(--primary))]">
                      Τα χρώματα αποθηκεύτηκαν.
                    </span>
                  )}
                </div>
              </form>
            )}
          </section>
        <GeneralErrorDialog
            open={Boolean(navbarForm.generalError || themeForm.generalError)}
          onRetry={!navbar?.id && navbarForm.generalError ? loadNavbar : undefined}
            title={(navbarForm.generalError || themeForm.generalError)?.title}
            message={
              (navbarForm.generalError || themeForm.generalError)?.message ?? ""
            }
            onClose={() => {
              navbarForm.closeGeneralError();
              themeForm.closeGeneralError();
            }}
        />
        <BilingualSaveWarning {...saveGuard.warningProps} />
        </div>
      </div>
    </>
  );
}

function getReadablePreviewText(background: string): string {
  const normalized = background.replace("#", "");

  const red = parseInt(normalized.substring(0, 2), 16);
  const green = parseInt(normalized.substring(2, 4), 16);
  const blue = parseInt(normalized.substring(4, 6), 16);

  const brightness = red * 0.299 + green * 0.587 + blue * 0.114;

  return brightness > 155 ? "#182018" : "#FFFFFF";
}
