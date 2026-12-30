import { useRef } from "react";
import Head from "next/head";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArticlesApi,
  type ArticlesGetDto,
  type ArticlesPostDto,
} from "@/api/ArticlesController";
import {
  RecipesApi,
  type RecipesGetDto,
  type RecipesPostDto,
} from "@/api/RecipesController";
import { toMediaUrl, type ApiFieldErrors } from "@/api/_axios-client";
import RichTextEditor from "@/components/admin/RichTextEditor";
import RichHtmlRenderer from "@/components/admin/RichHtmlRenderer";
import FormFieldError from "@/components/admin/FormFieldError";
import GeneralErrorDialog from "@/components/admin/GeneralErrorDialog";
import BilingualSaveWarning from "@/components/admin/BilingualSaveWarning";
import ContentLanguageSwitch, { type ContentLanguage } from "@/components/admin/ContentLanguageSwitch";
import { useBilingualSaveGuard } from "@/components/admin/useBilingualSaveGuard";
import { useFormErrors } from "@/components/hooks/useFormErrors";
import {
  addValidationError,
  errorInputClass,
  checkPair, RICH_TEXT_LIMIT, validDuration,
  validateImageFile,
} from "@/lib/form-validation";
import PageHeaderEditor from "@/components/admin/PageHeaderEditor";

const cx = (...classes: (string | false | null | undefined)[]) =>
  classes.filter(Boolean).join(" ");

const fieldClass =
  "mt-1 w-full rounded-lg border-2 border-slate-300 bg-white px-3 py-2 shadow-sm outline-none transition " +
  "placeholder:text-slate-400 focus:border-[rgb(var(--primary))] focus:ring-4 focus:ring-[rgb(var(--primary)/0.2)]";

const fileClass =
  "mt-1 block w-full rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm " +
  "file:mr-3 file:rounded-full file:border-0 file:bg-[rgb(var(--primary))] file:px-3 file:py-1.5 file:text-button-text";

const searchClass =
  "w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2 shadow-sm outline-none transition " +
  "placeholder:text-slate-400 focus:border-[rgb(var(--primary))] focus:ring-4 focus:ring-[rgb(var(--primary)/0.2)] md:w-80";

const Card: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className, children }) => (
  <div
    className={cx(
      "rounded-2xl border border-[rgb(var(--border)/0.8)] bg-white/80 shadow-sm backdrop-blur-sm",
      className,
    )}
  >
    {children}
  </div>
);

const NEW_CATEGORY_OPTION = "__new_category__";

function getUniqueCategories(
  values: Array<string | null | undefined>,
): string[] {
  const categories = new Map<string, string>();

  values.forEach((value) => {
    const trimmed = value?.trim();

    if (!trimmed) {
      return;
    }

    const normalized = trimmed.toLocaleLowerCase("el-GR");

    if (!categories.has(normalized)) {
      categories.set(normalized, trimmed);
    }
  });

  return Array.from(categories.values()).sort((first, second) =>
    first.localeCompare(second, "el-GR"),
  );
}

function CategoryField({
  categories,
  value,
  onChange,
  error,
  required = false,
}: {
  categories: string[];
  value: string;
  onChange: (value: string) => void;
  error?: string[];
  required?: boolean;
}) {
  const trimmedValue = value.trim();

  const valueExists = categories.some(
    (category) =>
      category.toLocaleLowerCase("el-GR") ===
      trimmedValue.toLocaleLowerCase("el-GR"),
  );

  const [creatingNew, setCreatingNew] = useState(
    Boolean(trimmedValue && !valueExists),
  );

  useEffect(() => {
    if (!trimmedValue) {
      return;
    }

    setCreatingNew(!valueExists);
  }, [trimmedValue, valueExists]);

  function handleSelectChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const selectedValue = event.target.value;

    if (selectedValue === NEW_CATEGORY_OPTION) {
      setCreatingNew(true);
      onChange("");
      return;
    }

    setCreatingNew(false);
    onChange(selectedValue);
  }

  return (
    <div>
      <label className="block text-sm font-medium text-slate-700">
        Κατηγορία{" "}
        {required && (
          <span className="text-rose-600" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <select
        value={
          creatingNew
            ? NEW_CATEGORY_OPTION
            : valueExists
              ? categories.find(
                  (category) =>
                    category.toLocaleLowerCase("el-GR") ===
                    trimmedValue.toLocaleLowerCase("el-GR"),
                )
              : ""
        }
        onChange={handleSelectChange}
        className={errorInputClass(Boolean(error), fieldClass)}
      >
        <option value="">Επιλέξτε κατηγορία</option>

        {categories.map((category) => (
          <option key={category} value={category}>
            {category}
          </option>
        ))}

        <option value={NEW_CATEGORY_OPTION}>
          + Δημιουργία νέας κατηγορίας
        </option>
      </select>

      {creatingNew && (
        <input
          autoFocus
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Γράψτε τη νέα κατηγορία"
          className={errorInputClass(Boolean(error), fieldClass)}
        />
      )}

      <FormFieldError errors={error} />
    </div>
  );
}

type Tab = "articles" | "recipes";

function fmtDate(iso?: string | null) {
  if (!iso) {
    return "—";
  }

  try {
    const date = new Date(iso);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return new Intl.DateTimeFormat("el-GR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date);
  } catch {
    return "—";
  }
}

function toDateInput(iso?: string | null): string {
  if (!iso) {
    return "";
  }

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toISOString().slice(0, 10);
}

function dateInputToIso(value: string): string {
  if (!value) {
    return "";
  }

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toISOString();
}

function createEmptyArticle(): ArticlesPostDto {
  return {
    title: "",
    titleEn: "",
    subtitle: "",
    subtitleEn: "",
    heading: "",
    headingEn: "",
    content: "",
    contentEn: "",
    publishedAt: new Date().toISOString(),
    category: "",
    categoryEn: "",
    imageFile: null,
  };
}

function createEmptyRecipe(): RecipesPostDto {
  return {
    title: "",
    titleEn: "",
    ingredients: "",
    ingredientsEn: "",
    category: "",
    categoryEn: "",
    instructions: "",
    instructionsEn: "",
    timeToPrepare: null,
    description: "",
    descriptionEn: "",
    createdAt: new Date().toISOString(),
    imageFile: null,
  };
}

function articleToDraft(row: ArticlesGetDto): ArticlesPostDto {
  return {
    title: row.title ?? "",
    titleEn: row.titleEn ?? "",
    subtitle: row.subtitle ?? "",
    subtitleEn: row.subtitleEn ?? "",
    heading: row.heading ?? "",
    headingEn: row.headingEn ?? "",
    content: row.content ?? "",
    contentEn: row.contentEn ?? "",
    publishedAt: row.publishedAt ?? new Date().toISOString(),
    category: row.category ?? "",
    categoryEn: row.categoryEn ?? "",
    imageFile: null,
  };
}

function recipeToDraft(row: RecipesGetDto): RecipesPostDto {
  return {
    title: row.title ?? "",
    titleEn: row.titleEn ?? "",
    ingredients: row.ingredients ?? "",
    ingredientsEn: row.ingredientsEn ?? "",
    category: row.category ?? "",
    categoryEn: row.categoryEn ?? "",
    instructions: row.instructions ?? "",
    instructionsEn: row.instructionsEn ?? "",
    timeToPrepare: row.timeToPrepare ?? null,
    description: row.description ?? "",
    descriptionEn: row.descriptionEn ?? "",
    createdAt: row.createdAt ?? new Date().toISOString(),
    imageFile: null,
  };
}

function validateArticle(value: ArticlesPostDto): ApiFieldErrors {
  const errors: ApiFieldErrors = {};

  checkPair(errors, "title", value.title, value.titleEn, 500);
  checkPair(errors, "heading", value.heading, value.headingEn, 500);
  if (!value.category.trim()) addValidationError(errors, "category", "required");
  checkPair(errors, "content", value.content, value.contentEn, RICH_TEXT_LIMIT);

  if (
    !value.publishedAt ||
    Number.isNaN(new Date(value.publishedAt).getTime())
  ) {
    addValidationError(
      errors,
      "publishedAt",
      "Επιλέξτε έγκυρη ημερομηνία δημοσίευσης.",
    );
  }

  validateImageFile(value.imageFile, "imageFile", errors);

  return errors;
}

function validateRecipe(value: RecipesPostDto): ApiFieldErrors {
  const errors: ApiFieldErrors = {};

  checkPair(errors, "title", value.title, value.titleEn, 300);
  checkPair(errors, "description", value.description, value.descriptionEn, RICH_TEXT_LIMIT);
  checkPair(errors, "ingredients", value.ingredients, value.ingredientsEn, RICH_TEXT_LIMIT);
  checkPair(errors, "instructions", value.instructions, value.instructionsEn, RICH_TEXT_LIMIT);

  if (value.timeToPrepare != null && !validDuration(value.timeToPrepare)) {
    addValidationError(
      errors,
      "timeToPrepare",
      "Ο χρόνος προετοιμασίας πρέπει να είναι μεγαλύτερος από 0.",
    );
  }

  validateImageFile(value.imageFile, "imageFile", errors);

  return errors;
}

export default function ManagementBlogPage() {
  const [active, setActive] = useState<Tab>("articles");

  return (
    <>
      <Head>
        <title>Διαχείριση | BLOG</title>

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
                BLOG
              </h1>
            </div>

            <Link
              href={active === "articles" ? "/articles" : "/recipes"}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm hover:border-[rgb(var(--primary))]"
            >
              Προβολή σελίδας
            </Link>
          </div>

          <Card className="mb-6 p-4 md:p-5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActive("articles")}
                className={cx(
                  "rounded-full px-4 py-2 text-sm font-medium transition",
                  active === "articles"
                    ? "bg-[rgb(var(--primary))] text-button-text"
                    : "border border-slate-200 bg-white hover:border-[rgb(var(--primary))]",
                )}
              >
                Άρθρα
              </button>

              <button
                type="button"
                onClick={() => setActive("recipes")}
                className={cx(
                  "rounded-full px-4 py-2 text-sm font-medium transition",
                  active === "recipes"
                    ? "bg-[rgb(var(--primary))] text-button-text"
                    : "border border-slate-200 bg-white hover:border-[rgb(var(--primary))]",
                )}
              >
                Συνταγές
              </button>
            </div>
          </Card>

          {active === "articles" ? (
            <PageHeaderEditor
              key="articles"
              pageKey="articles"
              fallbackTitle="Άρθρα"
              fallbackDescription="Επιμελημένο περιεχόμενο για υγιεινή, απολαυστική και ισορροπημένη καθημερινότητα. Αναζητήστε θέματα που σας ενδιαφέρουν ή περιηγηθείτε στις κατηγορίες."
            />
          ) : (
            <PageHeaderEditor
              key="recipes"
              pageKey="recipes"
              fallbackTitle="Συνταγές"
              fallbackDescription="Αναζήτηση, φίλτρα, ταξινόμηση και σελιδοποίηση."
            />
          )}

          {active === "articles" ? <ArticlesManager /> : <RecipesManager />}
        </div>
      </div>
    </>
  );
}

/* ================= ARTICLES ================= */

function ArticlesManager() {
  const [all, setAll] = useState<ArticlesGetDto[]>([]);

  const [loading, setLoading] = useState(true);

  const [creating, setCreating] = useState(false);

  const [busyId, setBusyId] = useState<number | null>(null);

  const [query, setQuery] = useState("");

  const [toast, setToast] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);

  const [createDraft, setCreateDraft] =
    useState<ArticlesPostDto>(createEmptyArticle);

  const { generalError, applyApiError, closeGeneralError } = useFormErrors();

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      setLoading(true);

      const data = await ArticlesApi.list();
      if (version !== loadVersion.current) return;

      setAll(data);
    } catch (error: unknown) {
      if (version !== loadVersion.current) return;

      applyApiError(error, "Δεν ήταν δυνατή η φόρτωση των άρθρων.");
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [applyApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setToast(null);
    }, 1600);

    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();

    if (!search) {
      return all;
    }

    return all.filter((article) =>
      [
        article.title,
        article.subtitle,
        article.heading,
        article.content,
        article.category,
      ]
        .filter((value): value is string => typeof value === "string")
        .some((value) => value.toLowerCase().includes(search)),
    );
  }, [all, query]);

  const categories = useMemo(
    () => getUniqueCategories(all.map((article) => article.category)),
    [all],
  );

  async function onCreateSubmit() {
    try {
      setCreating(true);

      const created = await ArticlesApi.create({
        ...createDraft,
        title: createDraft.title.trim(),
        titleEn: createDraft.titleEn?.trim() ?? "",
        subtitle: createDraft.subtitle.trim(),
        subtitleEn: createDraft.subtitleEn?.trim() ?? "",
        heading: createDraft.heading.trim(),
        headingEn: createDraft.headingEn?.trim() ?? "",
        content: createDraft.content.trim(),
        contentEn: createDraft.contentEn?.trim() ?? "",
        category: createDraft.category.trim(),
        categoryEn: createDraft.categoryEn?.trim() ?? "",
      });

      setAll((current) => [created, ...current]);

      setToast("Δημιουργήθηκε.");
      setCreateOpen(false);
      setCreateDraft(createEmptyArticle());
    } finally {
      setCreating(false);
    }
  }

  async function onSave(id: number, payload: ArticlesPostDto) {
    try {
      setBusyId(id);

      const fresh = await ArticlesApi.update(id, {
        ...payload,
        title: payload.title.trim(),
        titleEn: payload.titleEn?.trim() ?? "",
        subtitle: payload.subtitle.trim(),
        subtitleEn: payload.subtitleEn?.trim() ?? "",
        heading: payload.heading.trim(),
        headingEn: payload.headingEn?.trim() ?? "",
        content: payload.content.trim(),
        contentEn: payload.contentEn?.trim() ?? "",
        category: payload.category.trim(),
        categoryEn: payload.categoryEn?.trim() ?? "",
      });

      setAll((current) =>
        current.map((article) => (article.id === id ? fresh : article)),
      );

      setToast("Αποθηκεύτηκε.");
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id: number) {
    if (!confirm("Διαγραφή άρθρου;")) {
      return;
    }

    try {
      setBusyId(id);

      await ArticlesApi.remove(id);

      setAll((current) => current.filter((article) => article.id !== id));

      setToast("Διαγράφηκε.");
    } catch (error: unknown) {

      applyApiError(error, "Δεν ήταν δυνατή η διαγραφή του άρθρου.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Card className="mb-6 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Αναζήτηση άρθρων…"
            className={searchClass}
          />

          <button
            type="button"
            disabled={loading || creating || busyId !== null}
            onClick={() => setCreateOpen(true)}
            className="rounded-full bg-[rgb(var(--primary))] px-4 py-2 text-sm font-semibold text-button-text transition hover:shadow"
          >
            Νέο άρθρο
          </button>
        </div>
      </Card>

      {loading ? (
        <Card className="p-6">
          <p>Φόρτωση…</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-6 text-slate-600">Καμία εγγραφή.</Card>
      ) : (
        <div className="space-y-6">
          {filtered.map((article) => (
            <ArticleEditorCard
              key={article.id}
              row={article}
              categories={categories}
              busy={busyId !== null || creating}
              onSave={onSave}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      {createOpen && (
        <CreateArticleModal
          draft={createDraft}
          setDraft={setCreateDraft}
          categories={categories}
          creating={creating}
          onClose={() => {
            if (creating) {
              return;
            }

            setCreateOpen(false);
            setCreateDraft(createEmptyArticle());
          }}
          onSubmit={onCreateSubmit}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      <GeneralErrorDialog
        open={Boolean(generalError)}
        title={generalError?.title}
        message={generalError?.message ?? ""}
        onClose={closeGeneralError}
      />
    </>
  );
}

function CreateArticleModal({
  draft,
  setDraft,
  categories,
  creating,
  onClose,
  onSubmit,
}: {
  draft: ArticlesPostDto;
  setDraft: React.Dispatch<React.SetStateAction<ArticlesPostDto>>;
  categories: string[];
  creating: boolean;
  onClose: () => void;
  onSubmit: () => void | Promise<void>;
}) {
  const {
    fieldErrors,
    generalError,
    clearFieldError,
    applyFrontendErrors,
    applyApiError,
    closeGeneralError,
  } = useFormErrors(true);

  const [language, setLanguage] = useState<ContentLanguage>("el");
  const saveGuard = useBilingualSaveGuard(setLanguage);

  async function performSubmitArticle() {
    const errors = validateArticle(draft);

    if (!applyFrontendErrors(errors)) {
      return;
    }

    try {
      await onSubmit();
    } catch (error: unknown) {
      applyApiError(error, "Δεν ήταν δυνατή η δημιουργία του άρθρου.");
    }
  }

  function submitArticle() {
    saveGuard.requestSave(
      [draft.title, draft.subtitle, draft.heading, draft.category, draft.content],
      [draft.titleEn, draft.subtitleEn, draft.headingEn, draft.categoryEn, draft.contentEn],
      performSubmitArticle,
    );
  }

  const imageHasError = Boolean(
    fieldErrors.imageFile || fieldErrors.imageAssetId,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="text-lg font-semibold">Νέο άρθρο</h3>

          <button
            type="button"
            onClick={onClose}
            disabled={creating}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm hover:border-[rgb(var(--primary))] disabled:opacity-60"
          >
            Κλείσιμο
          </button>
        </div>

        <div className="max-h-[80vh] space-y-4 overflow-y-auto p-5" data-admin-editor={saveGuard.editorId} inert={creating} data-bilingual-form tabIndex={-1}>
          <ContentLanguageSwitch errors={fieldErrors} value={language} onChange={setLanguage} />
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Τίτλος{" "}
              {language === "el" && <span className="text-rose-600" aria-hidden="true">
                *
              </span>}
            </label>

            <input
              value={language === "el" ? draft.title : draft.titleEn ?? ""}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "title" : "titleEn"]: event.target.value,
                }));

                clearFieldError(language === "el" ? "title" : "titleEn");
              }}
              className={errorInputClass(
                Boolean(fieldErrors[language === "el" ? "title" : "titleEn"]),
                fieldClass,
              )}
            />
            <small className="block text-right text-slate-500">{(language === "el" ? draft.title : draft.titleEn ?? "").length} / 500</small>

            <FormFieldError errors={fieldErrors[language === "el" ? "title" : "titleEn"]} />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Υπότιτλος
            </label>

            <input
              value={language === "el" ? draft.subtitle : draft.subtitleEn ?? ""}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "subtitle" : "subtitleEn"]: event.target.value,
                }));

                clearFieldError(language === "el" ? "subtitle" : "subtitleEn");
              }}
              className={errorInputClass(
                Boolean(fieldErrors[language === "el" ? "subtitle" : "subtitleEn"]),
                fieldClass,
              )}
            />

            <FormFieldError errors={fieldErrors[language === "el" ? "subtitle" : "subtitleEn"]} />
          </div>

          <CategoryField key={language}
            categories={categories}
            value={language === "el" ? draft.category : draft.categoryEn ?? ""}
            required={language === "el"}
            error={fieldErrors[language === "el" ? "category" : "categoryEn"]}
            onChange={(category) => {
              setDraft((current) => ({
                ...current,
                [language === "el" ? "category" : "categoryEn"]: category,
              }));

              clearFieldError(language === "el" ? "category" : "categoryEn");
            }}
          />

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Heading {language === "el" && <span className="text-rose-600">*</span>}
            </label>

            <input
              value={language === "el" ? draft.heading : draft.headingEn ?? ""}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "heading" : "headingEn"]: event.target.value,
                }));

                clearFieldError(language === "el" ? "heading" : "headingEn");
              }}
              className={errorInputClass(
                Boolean(fieldErrors[language === "el" ? "heading" : "headingEn"]),
                fieldClass,
              )}
            />
            <small className="block text-right text-slate-500">{(language === "el" ? draft.heading : draft.headingEn ?? "").length} / 500</small>

            <FormFieldError errors={fieldErrors[language === "el" ? "heading" : "headingEn"]} />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Ημ/νία δημοσίευσης{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </label>

            <input
              type="date"
              value={toDateInput(draft.publishedAt)}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  publishedAt: dateInputToIso(event.target.value),
                }));

                clearFieldError("publishedAt");
              }}
              className={errorInputClass(
                Boolean(fieldErrors.publishedAt),
                fieldClass,
              )}
            />

            <FormFieldError errors={fieldErrors.publishedAt} />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Αρχείο εικόνας
            </label>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;

                setDraft((current) => ({
                  ...current,
                  imageFile: file,
                }));

                clearFieldError("imageFile");

                clearFieldError("imageAssetId");

                event.target.value = "";
              }}
              className={cx(fileClass, imageHasError && "border-rose-500")}
            />

            {draft.imageFile && (
              <p className="mt-2 text-xs text-slate-500">
                Επιλέχθηκε: {draft.imageFile.name}
              </p>
            )}

            <FormFieldError
              errors={[
                ...(fieldErrors.imageFile ?? []),
                ...(fieldErrors.imageAssetId ?? []),
              ]}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Περιεχόμενο{" "}
              {language === "el" && <span className="text-rose-600" aria-hidden="true">
                *
              </span>}
            </label>

            <div
              className={
                fieldErrors[language === "el" ? "content" : "contentEn"] ? "rounded-xl ring-2 ring-rose-400" : ""
              }
            >
              <RichTextEditor key={language}
                value={language === "el" ? draft.content : draft.contentEn ?? ""}
                onChange={(html) => {
                  setDraft((current) => ({
                    ...current,
                    [language === "el" ? "content" : "contentEn"]: html,
                  }));

                  clearFieldError(language === "el" ? "content" : "contentEn");
                }}
                placeholder="Γράψε το περιεχόμενο του άρθρου..."
                minHeight={300}
              />
            </div>

            <FormFieldError errors={fieldErrors[language === "el" ? "content" : "contentEn"]} />
          </div>

          {false && <EnglishArticleFields
            draft={draft}
            setDraft={setDraft}
            clearFieldError={clearFieldError}
          />}

          <FormFieldError errors={fieldErrors.form} />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={creating}
            className="rounded-full border border-slate-400 bg-white px-4 py-2 text-sm hover:border-[rgb(var(--primary))] disabled:opacity-60"
          >
            Άκυρο
          </button>

          <button
            type="button"
            onClick={submitArticle}
            disabled={creating}
            className={cx(
              "rounded-full px-4 py-2 text-sm font-semibold transition",
              creating
                ? "cursor-wait bg-[rgb(var(--primary)/0.7)] text-button-text"
                : "bg-[rgb(var(--primary))] text-button-text hover:shadow",
            )}
          >
            {creating ? "Δημιουργία…" : "Δημιουργία"}
          </button>
        </div>
      </div>

      <GeneralErrorDialog
        open={Boolean(generalError)}
        title={generalError?.title}
        message={generalError?.message ?? ""}
        onClose={closeGeneralError}
        onRetry={generalError?.retryable !== false && submitArticle}
      />
      <BilingualSaveWarning {...saveGuard.warningProps} />
    </div>
  );
}

function ArticleEditorCard({
  row,
  categories,
  busy,
  onSave,
  onDelete,
}: {
  row: ArticlesGetDto;
  categories: string[];
  busy: boolean;
  onSave: (id: number, payload: ArticlesPostDto) => void | Promise<void>;
  onDelete: (id: number) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState<ArticlesPostDto>(() =>
    articleToDraft(row),
  );

  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<ContentLanguage>("el");
  const [localizedDirty, setLocalizedDirty] = useState(false);
  const saveGuard = useBilingualSaveGuard(setLanguage);

  const [previewUrl, setPreviewUrl] = useState<string | null>(
    row.imageUrl ? toMediaUrl(row.imageUrl) : null,
  );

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
    setDraft(articleToDraft(row));
    setLocalizedDirty(false);
    clearAllErrors();
  }, [row, clearAllErrors]);

  useEffect(() => {
    if (draft.imageFile) {
      const objectUrl = URL.createObjectURL(draft.imageFile);

      setPreviewUrl(objectUrl);

      return () => {
        URL.revokeObjectURL(objectUrl);
      };
    }

    setPreviewUrl(row.imageUrl ? toMediaUrl(row.imageUrl) : null);
  }, [draft.imageFile, row.imageUrl]);

  function resetChanges() {
    clearAllErrors();
    setDraft(articleToDraft(row));
    setLocalizedDirty(false);
  }

  async function performSaveArticle() {
    const errors = validateArticle(draft);

    if (!applyFrontendErrors(errors)) {
      setOpen(true);
      return;
    }

    try {
      await onSave(row.id, draft);
    } catch (error: unknown) {
      applyApiError(error, "Δεν ήταν δυνατή η αποθήκευση του άρθρου.");
    }
  }

  function saveArticle() {
    saveGuard.requestSave(
      [draft.title, draft.subtitle, draft.heading, draft.category, draft.content],
      [draft.titleEn, draft.subtitleEn, draft.headingEn, draft.categoryEn, draft.contentEn],
      performSaveArticle,
      localizedDirty,
    );
  }

  const imageHasError = Boolean(
    fieldErrors.imageFile || fieldErrors.imageAssetId,
  );

  return (
    <Card className="p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">
            {draft.title || "(Χωρίς τίτλο)"}
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            {fmtDate(draft.publishedAt)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen((current) => !current)}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm hover:border-[rgb(var(--primary))]"
          >
            {open ? "Σύμπτυξη" : "Επέκταση"}
          </button>

          <button
            type="button"
            onClick={() => onDelete(row.id)}
            disabled={busy}
            className="rounded-full border border-rose-200 bg-white px-3 py-1.5 text-sm text-rose-700 hover:border-rose-300 disabled:opacity-60"
          >
            Διαγραφή
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2" data-admin-editor={saveGuard.editorId} inert={busy} data-bilingual-form tabIndex={-1}>
            <ContentLanguageSwitch errors={fieldErrors} value={language} onChange={setLanguage} />
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Τίτλος{" "}
                {language === "el" && <span className="text-rose-600" aria-hidden="true">
                  *
                </span>}
              </label>

              <input
                value={language === "el" ? draft.title : draft.titleEn ?? ""}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    [language === "el" ? "title" : "titleEn"]: event.target.value,
                  }));
                  setLocalizedDirty(true);

                  clearFieldError(language === "el" ? "title" : "titleEn");
                }}
                className={errorInputClass(
                  Boolean(fieldErrors[language === "el" ? "title" : "titleEn"]),
                  fieldClass,
                )}
              />
              <small className="block text-right text-slate-500">{(language === "el" ? draft.title : draft.titleEn ?? "").length} / 500</small>

              <FormFieldError errors={fieldErrors[language === "el" ? "title" : "titleEn"]} />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Υπότιτλος
              </label>

              <input
                value={language === "el" ? draft.subtitle : draft.subtitleEn ?? ""}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    [language === "el" ? "subtitle" : "subtitleEn"]: event.target.value,
                  }));
                  setLocalizedDirty(true);

                  clearFieldError(language === "el" ? "subtitle" : "subtitleEn");
                }}
                className={errorInputClass(
                  Boolean(fieldErrors[language === "el" ? "subtitle" : "subtitleEn"]),
                  fieldClass,
                )}
              />

              <FormFieldError errors={fieldErrors[language === "el" ? "subtitle" : "subtitleEn"]} />
            </div>

            <CategoryField key={language}
              categories={categories}
              value={language === "el" ? draft.category : draft.categoryEn ?? ""}
              required={language === "el"}
              error={fieldErrors[language === "el" ? "category" : "categoryEn"]}
              onChange={(category) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "category" : "categoryEn"]: category,
                }));
                setLocalizedDirty(true);

                clearFieldError(language === "el" ? "category" : "categoryEn");
              }}
            />

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Heading {language === "el" && <span className="text-rose-600">*</span>}
              </label>

              <input
                value={language === "el" ? draft.heading : draft.headingEn ?? ""}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    [language === "el" ? "heading" : "headingEn"]: event.target.value,
                  }));
                  setLocalizedDirty(true);

                  clearFieldError(language === "el" ? "heading" : "headingEn");
                }}
                className={errorInputClass(
                  Boolean(fieldErrors[language === "el" ? "heading" : "headingEn"]),
                  fieldClass,
                )}
              />
              <small className="block text-right text-slate-500">{(language === "el" ? draft.heading : draft.headingEn ?? "").length} / 500</small>

              <FormFieldError errors={fieldErrors[language === "el" ? "heading" : "headingEn"]} />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Ημ/νία δημοσίευσης{" "}
                <span className="text-rose-600" aria-hidden="true">
                  *
                </span>
              </label>

              <input
                type="date"
                value={toDateInput(draft.publishedAt)}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    publishedAt: dateInputToIso(event.target.value),
                  }));

                  clearFieldError("publishedAt");
                }}
                className={errorInputClass(
                  Boolean(fieldErrors.publishedAt),
                  fieldClass,
                )}
              />

              <FormFieldError errors={fieldErrors.publishedAt} />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Αρχείο εικόνας
              </label>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;

                  setDraft((current) => ({
                    ...current,
                    imageFile: file,
                  }));

                  clearFieldError("imageFile");

                  clearFieldError("imageAssetId");

                  event.target.value = "";
                }}
                className={cx(fileClass, imageHasError && "border-rose-500")}
              />

              {draft.imageFile && (
                <p className="mt-2 text-xs text-slate-500">
                  Επιλέχθηκε: {draft.imageFile.name}
                </p>
              )}

              <FormFieldError
                errors={[
                  ...(fieldErrors.imageFile ?? []),
                  ...(fieldErrors.imageAssetId ?? []),
                ]}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Περιεχόμενο{" "}
                {language === "el" && <span className="text-rose-600" aria-hidden="true">
                  *
                </span>}
              </label>

              <div
                className={
                  fieldErrors[language === "el" ? "content" : "contentEn"] ? "rounded-xl ring-2 ring-rose-400" : ""
                }
              >
                <RichTextEditor key={language}
                  value={language === "el" ? draft.content : draft.contentEn ?? ""}
                  onChange={(html) => {
                    setDraft((current) => ({
                      ...current,
                      [language === "el" ? "content" : "contentEn"]: html,
                    }));
                    setLocalizedDirty(true);

                    clearFieldError(language === "el" ? "content" : "contentEn");
                  }}
                  placeholder="Γράψε το περιεχόμενο του άρθρου..."
                  minHeight={320}
                />
              </div>

              <FormFieldError errors={fieldErrors[language === "el" ? "content" : "contentEn"]} />
            </div>

            {false && <EnglishArticleFields
              draft={draft}
              setDraft={setDraft}
              clearFieldError={clearFieldError}
            />}

            <FormFieldError errors={fieldErrors.form} />

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={saveArticle}
                disabled={busy}
                className={cx(
                  "rounded-full px-4 py-2 text-sm font-semibold transition",
                  busy
                    ? "cursor-wait bg-[rgb(var(--primary)/0.7)] text-button-text"
                    : "bg-[rgb(var(--primary))] text-button-text hover:shadow",
                )}
              >
                {busy ? "Αποθήκευση…" : "Αποθήκευση"}
              </button>

              <button
                type="button"
                onClick={resetChanges}
                disabled={busy}
                className="rounded-full border border-slate-400 bg-white px-4 py-2 text-sm hover:border-[rgb(var(--primary))] disabled:opacity-60"
              >
                Επαναφορά αλλαγών
              </button>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="relative aspect-[16/10] bg-slate-100">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={draft.title || "Εικόνα άρθρου"}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="px-4 py-3">
                <h4 className="text-base font-semibold">
                  {draft.title || "Τίτλος"}
                </h4>

                {draft.subtitle && (
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                    {draft.subtitle}
                  </p>
                )}

                {draft.heading && (
                  <p className="mt-2 text-xs text-slate-500">{draft.heading}</p>
                )}

                {draft.content && (
                  <RichHtmlRenderer
                    html={draft.content}
                    className="article-rich-content mt-3 line-clamp-4 text-sm text-slate-700"
                  />
                )}

                <div className="mt-3 text-xs text-slate-600">
                  {fmtDate(draft.publishedAt)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <GeneralErrorDialog
        open={Boolean(generalError)}
        title={generalError?.title}
        message={generalError?.message ?? ""}
        onClose={closeGeneralError}
        onRetry={generalError?.retryable !== false && saveArticle}
      />
      <BilingualSaveWarning {...saveGuard.warningProps} />
    </Card>
  );
}

/* ================= RECIPES ================= */

function RecipesManager() {
  const [all, setAll] = useState<RecipesGetDto[]>([]);

  const [loading, setLoading] = useState(true);

  const [creating, setCreating] = useState(false);

  const [busyId, setBusyId] = useState<number | null>(null);

  const [query, setQuery] = useState("");

  const [toast, setToast] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);

  const [createDraft, setCreateDraft] =
    useState<RecipesPostDto>(createEmptyRecipe);

  const { generalError, applyApiError, closeGeneralError } = useFormErrors();

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      setLoading(true);

      const data = await RecipesApi.list();
      if (version !== loadVersion.current) return;

      setAll(data);
    } catch (error: unknown) {
      if (version !== loadVersion.current) return;

      applyApiError(error, "Δεν ήταν δυνατή η φόρτωση των συνταγών.");
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [applyApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setToast(null);
    }, 1600);

    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();

    if (!search) {
      return all;
    }

    return all.filter((recipe) =>
      [
        recipe.title,
        recipe.category,
        recipe.description,
        recipe.ingredients,
        recipe.instructions,
      ]
        .filter((value): value is string => typeof value === "string")
        .some((value) => value.toLowerCase().includes(search)),
    );
  }, [all, query]);

  const categories = useMemo(
    () => getUniqueCategories(all.map((recipe) => recipe.category)),
    [all],
  );

  async function onCreateSubmit() {
    try {
      setCreating(true);

      const created = await RecipesApi.create({
        ...createDraft,
        title: createDraft.title.trim(),
        titleEn: createDraft.titleEn?.trim() ?? "",
        ingredients: createDraft.ingredients.trim(),
        ingredientsEn: createDraft.ingredientsEn?.trim() ?? "",
        category: createDraft.category.trim(),
        categoryEn: createDraft.categoryEn?.trim() ?? "",
        instructions: createDraft.instructions.trim(),
        instructionsEn: createDraft.instructionsEn?.trim() ?? "",
        description: createDraft.description.trim(),
        descriptionEn: createDraft.descriptionEn?.trim() ?? "",
      });

      setAll((current) => [created, ...current]);

      setToast("Δημιουργήθηκε.");
      setCreateOpen(false);
      setCreateDraft(createEmptyRecipe());
    } finally {
      setCreating(false);
    }
  }

  async function onSave(id: number, payload: RecipesPostDto) {
    try {
      setBusyId(id);

      const fresh = await RecipesApi.update(id, {
        ...payload,
        title: payload.title.trim(),
        titleEn: payload.titleEn?.trim() ?? "",
        ingredients: payload.ingredients.trim(),
        ingredientsEn: payload.ingredientsEn?.trim() ?? "",
        category: payload.category.trim(),
        categoryEn: payload.categoryEn?.trim() ?? "",
        instructions: payload.instructions.trim(),
        instructionsEn: payload.instructionsEn?.trim() ?? "",
        description: payload.description.trim(),
        descriptionEn: payload.descriptionEn?.trim() ?? "",
      });

      setAll((current) =>
        current.map((recipe) => (recipe.id === id ? fresh : recipe)),
      );

      setToast("Αποθηκεύτηκε.");
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id: number) {
    if (!confirm("Διαγραφή συνταγής;")) {
      return;
    }

    try {
      setBusyId(id);

      await RecipesApi.remove(id);

      setAll((current) => current.filter((recipe) => recipe.id !== id));

      setToast("Διαγράφηκε.");
    } catch (error: unknown) {

      applyApiError(error, "Δεν ήταν δυνατή η διαγραφή της συνταγής.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Card className="mb-6 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Αναζήτηση συνταγών…"
            className={searchClass}
          />

          <button
            type="button"
            disabled={loading || creating || busyId !== null}
            onClick={() => setCreateOpen(true)}
            className="rounded-full bg-[rgb(var(--primary))] px-4 py-2 text-sm font-semibold text-button-text transition hover:shadow"
          >
            Νέα συνταγή
          </button>
        </div>
      </Card>

      {loading ? (
        <Card className="p-6">
          <p>Φόρτωση…</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-6 text-slate-600">Καμία εγγραφή.</Card>
      ) : (
        <div className="space-y-6">
          {filtered.map((recipe) => (
            <RecipeEditorCard
              key={recipe.id}
              row={recipe}
              categories={categories}
              busy={busyId !== null || creating}
              onSave={onSave}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      {createOpen && (
        <CreateRecipeModal
          draft={createDraft}
          setDraft={setCreateDraft}
          categories={categories}
          creating={creating}
          onClose={() => {
            if (creating) {
              return;
            }

            setCreateOpen(false);
            setCreateDraft(createEmptyRecipe());
          }}
          onSubmit={onCreateSubmit}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      <GeneralErrorDialog
        open={Boolean(generalError)}
        title={generalError?.title}
        message={generalError?.message ?? ""}
        onClose={closeGeneralError}
      />
    </>
  );
}

function CreateRecipeModal({
  draft,
  setDraft,
  categories,
  creating,
  onClose,
  onSubmit,
}: {
  draft: RecipesPostDto;
  setDraft: React.Dispatch<React.SetStateAction<RecipesPostDto>>;
  creating: boolean;
  categories: string[];
  onClose: () => void;
  onSubmit: () => void | Promise<void>;
}) {
  const {
    fieldErrors,
    generalError,
    clearFieldError,
    applyFrontendErrors,
    applyApiError,
    closeGeneralError,
  } = useFormErrors(true);

  const [language, setLanguage] = useState<ContentLanguage>("el");
  const saveGuard = useBilingualSaveGuard(setLanguage);

  async function performSubmitRecipe() {
    const errors = validateRecipe(draft);

    if (!applyFrontendErrors(errors)) {
      return;
    }

    try {
      await onSubmit();
    } catch (error: unknown) {
      applyApiError(error, "Δεν ήταν δυνατή η δημιουργία της συνταγής.");
    }
  }

  function submitRecipe() {
    saveGuard.requestSave(
      [draft.title, draft.category, draft.description, draft.ingredients, draft.instructions],
      [draft.titleEn, draft.categoryEn, draft.descriptionEn, draft.ingredientsEn, draft.instructionsEn],
      performSubmitRecipe,
    );
  }

  const imageHasError = Boolean(
    fieldErrors.imageFile || fieldErrors.imageAssetId,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="text-lg font-semibold">Νέα συνταγή</h3>

          <button
            type="button"
            onClick={onClose}
            disabled={creating}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm hover:border-[rgb(var(--primary))] disabled:opacity-60"
          >
            Κλείσιμο
          </button>
        </div>

        <div className="max-h-[80vh] space-y-4 overflow-y-auto p-5" data-admin-editor={saveGuard.editorId} inert={creating} data-bilingual-form tabIndex={-1}>
          <ContentLanguageSwitch errors={fieldErrors} value={language} onChange={setLanguage} />
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Τίτλος{" "}
              {language === "el" && <span className="text-rose-600" aria-hidden="true">
                *
              </span>}
            </label>

            <input
              value={language === "el" ? draft.title : draft.titleEn ?? ""}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "title" : "titleEn"]: event.target.value,
                }));

                clearFieldError(language === "el" ? "title" : "titleEn");
              }}
              className={errorInputClass(
                Boolean(fieldErrors[language === "el" ? "title" : "titleEn"]),
                fieldClass,
              )}
            />
            <small className="block text-right text-slate-500">{(language === "el" ? draft.title : draft.titleEn ?? "").length} / 300</small>

            <FormFieldError errors={fieldErrors[language === "el" ? "title" : "titleEn"]} />
          </div>

          <CategoryField key={language}
            categories={categories}
            value={language === "el" ? draft.category : draft.categoryEn ?? ""}
            error={fieldErrors[language === "el" ? "category" : "categoryEn"]}
            onChange={(category) => {
              setDraft((current) => ({
                ...current,
                [language === "el" ? "category" : "categoryEn"]: category,
              }));

              clearFieldError(language === "el" ? "category" : "categoryEn");
            }}
          />

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Χρόνος προετοιμασίας
            </label>

            <input
              type="number"
              min={1}
              value={draft.timeToPrepare ?? ""}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  timeToPrepare: event.target.value === "" ? null : Number(event.target.value),
                }));

                clearFieldError("timeToPrepare");
              }}
              className={errorInputClass(
                Boolean(fieldErrors.timeToPrepare),
                fieldClass,
              )}
            />

            <FormFieldError errors={fieldErrors.timeToPrepare} />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Αρχείο εικόνας
            </label>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;

                setDraft((current) => ({
                  ...current,
                  imageFile: file,
                }));

                clearFieldError("imageFile");

                clearFieldError("imageAssetId");

                event.target.value = "";
              }}
              className={cx(fileClass, imageHasError && "border-rose-500")}
            />

            {draft.imageFile && (
              <p className="mt-2 text-xs text-slate-500">
                Επιλέχθηκε: {draft.imageFile.name}
              </p>
            )}

            <FormFieldError
              errors={[
                ...(fieldErrors.imageFile ?? []),
                ...(fieldErrors.imageAssetId ?? []),
              ]}
            />
          </div>

          <RichEditorField key={"description-" + language} required={language === "el"}
            label="Περιγραφή"
            value={language === "el" ? draft.description : draft.descriptionEn ?? ""}
            error={fieldErrors[language === "el" ? "description" : "descriptionEn"]}
            placeholder="Γράψε τη σύντομη περιγραφή της συνταγής..."
            minHeight={180}
            onChange={(html) => {
              setDraft((current) => ({
                ...current,
                [language === "el" ? "description" : "descriptionEn"]: html,
              }));

              clearFieldError(language === "el" ? "description" : "descriptionEn");
            }}
          />

          <RichEditorField key={"ingredients-" + language} required={language === "el"}
            label="Υλικά"
            value={language === "el" ? draft.ingredients : draft.ingredientsEn ?? ""}
            error={fieldErrors[language === "el" ? "ingredients" : "ingredientsEn"]}
            placeholder="Γράψε τα υλικά της συνταγής..."
            minHeight={220}
            onChange={(html) => {
              setDraft((current) => ({
                ...current,
                [language === "el" ? "ingredients" : "ingredientsEn"]: html,
              }));

              clearFieldError(language === "el" ? "ingredients" : "ingredientsEn");
            }}
          />

          <RichEditorField key={"instructions-" + language} required={language === "el"}
            label="Οδηγίες"
            value={language === "el" ? draft.instructions : draft.instructionsEn ?? ""}
            error={fieldErrors[language === "el" ? "instructions" : "instructionsEn"]}
            placeholder="Γράψε τις οδηγίες εκτέλεσης..."
            minHeight={260}
            onChange={(html) => {
              setDraft((current) => ({
                ...current,
                [language === "el" ? "instructions" : "instructionsEn"]: html,
              }));

              clearFieldError(language === "el" ? "instructions" : "instructionsEn");
            }}
          />

          {false && <EnglishRecipeFields
            draft={draft}
            setDraft={setDraft}
            clearFieldError={clearFieldError}
          />}

          <FormFieldError errors={fieldErrors.form} />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={creating}
            className="rounded-full border border-slate-400 bg-white px-4 py-2 text-sm hover:border-[rgb(var(--primary))] disabled:opacity-60"
          >
            Άκυρο
          </button>

          <button
            type="button"
            onClick={submitRecipe}
            disabled={creating}
            className={cx(
              "rounded-full px-4 py-2 text-sm font-semibold transition",
              creating
                ? "cursor-wait bg-[rgb(var(--primary)/0.7)] text-button-text"
                : "bg-[rgb(var(--primary))] text-button-text hover:shadow",
            )}
          >
            {creating ? "Δημιουργία…" : "Δημιουργία"}
          </button>
        </div>
      </div>

      <GeneralErrorDialog
        open={Boolean(generalError)}
        title={generalError?.title}
        message={generalError?.message ?? ""}
        onClose={closeGeneralError}
        onRetry={generalError?.retryable !== false && submitRecipe}
      />
      <BilingualSaveWarning {...saveGuard.warningProps} />
    </div>
  );
}

function RecipeEditorCard({
  row,
  busy,
  categories,
  onSave,
  onDelete,
}: {
  row: RecipesGetDto;
  categories: string[];
  busy: boolean;
  onSave: (id: number, payload: RecipesPostDto) => void | Promise<void>;
  onDelete: (id: number) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState<RecipesPostDto>(() => recipeToDraft(row));
  const [language, setLanguage] = useState<ContentLanguage>("el");
  const [localizedDirty, setLocalizedDirty] = useState(false);
  const saveGuard = useBilingualSaveGuard(setLanguage);

  const [open, setOpen] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(
    row.imageUrl ? toMediaUrl(row.imageUrl) : null,
  );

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
    setDraft(recipeToDraft(row));
    setLocalizedDirty(false);
    clearAllErrors();
  }, [row, clearAllErrors]);

  useEffect(() => {
    if (draft.imageFile) {
      const objectUrl = URL.createObjectURL(draft.imageFile);

      setPreviewUrl(objectUrl);

      return () => {
        URL.revokeObjectURL(objectUrl);
      };
    }

    setPreviewUrl(row.imageUrl ? toMediaUrl(row.imageUrl) : null);
  }, [draft.imageFile, row.imageUrl]);

  function resetChanges() {
    clearAllErrors();
    setDraft(recipeToDraft(row));
    setLocalizedDirty(false);
  }

  async function performSaveRecipe() {
    const errors = validateRecipe(draft);

    if (!applyFrontendErrors(errors)) {
      setOpen(true);
      return;
    }

    try {
      await onSave(row.id, draft);
    } catch (error: unknown) {
      applyApiError(error, "Δεν ήταν δυνατή η αποθήκευση της συνταγής.");
    }
  }

  function saveRecipe() {
    saveGuard.requestSave(
      [draft.title, draft.category, draft.description, draft.ingredients, draft.instructions],
      [draft.titleEn, draft.categoryEn, draft.descriptionEn, draft.ingredientsEn, draft.instructionsEn],
      performSaveRecipe,
      localizedDirty,
    );
  }

  const imageHasError = Boolean(
    fieldErrors.imageFile || fieldErrors.imageAssetId,
  );

  return (
    <Card className="p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">
            {draft.title || "(Χωρίς τίτλο)"}
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            {draft.category || "Χωρίς κατηγορία"} • {draft.timeToPrepare || 0}′
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen((current) => !current)}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm hover:border-[rgb(var(--primary))]"
          >
            {open ? "Σύμπτυξη" : "Επέκταση"}
          </button>

          <button
            type="button"
            onClick={() => onDelete(row.id)}
            disabled={busy}
            className="rounded-full border border-rose-200 bg-white px-3 py-1.5 text-sm text-rose-700 hover:border-rose-300 disabled:opacity-60"
          >
            Διαγραφή
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2" data-admin-editor={saveGuard.editorId} inert={busy} data-bilingual-form tabIndex={-1}>
            <ContentLanguageSwitch errors={fieldErrors} value={language} onChange={setLanguage} />
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Τίτλος{" "}
                {language === "el" && <span className="text-rose-600" aria-hidden="true">
                  *
                </span>}
              </label>

              <input
                value={language === "el" ? draft.title : draft.titleEn ?? ""}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    [language === "el" ? "title" : "titleEn"]: event.target.value,
                  }));
                  setLocalizedDirty(true);

                  clearFieldError(language === "el" ? "title" : "titleEn");
                }}
                className={errorInputClass(
                  Boolean(fieldErrors[language === "el" ? "title" : "titleEn"]),
                  fieldClass,
                )}
              />
              <small className="block text-right text-slate-500">{(language === "el" ? draft.title : draft.titleEn ?? "").length} / 300</small>

              <FormFieldError errors={fieldErrors[language === "el" ? "title" : "titleEn"]} />
            </div>

            <CategoryField key={language}
              categories={categories}
              value={language === "el" ? draft.category : draft.categoryEn ?? ""}
              error={fieldErrors[language === "el" ? "category" : "categoryEn"]}
              onChange={(category) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "category" : "categoryEn"]: category,
                }));
                setLocalizedDirty(true);

                clearFieldError(language === "el" ? "category" : "categoryEn");
              }}
            />

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Χρόνος προετοιμασίας
              </label>

              <input
                type="number"
                min={1}
                value={draft.timeToPrepare ?? ""}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    timeToPrepare: event.target.value === "" ? null : Number(event.target.value),
                  }));

                  clearFieldError("timeToPrepare");
                }}
                className={errorInputClass(
                  Boolean(fieldErrors.timeToPrepare),
                  fieldClass,
                )}
              />

              <FormFieldError errors={fieldErrors.timeToPrepare} />
            </div>

            <RichEditorField key={"description-" + language} required={language === "el"}
              label="Περιγραφή"
              value={language === "el" ? draft.description : draft.descriptionEn ?? ""}
              error={fieldErrors[language === "el" ? "description" : "descriptionEn"]}
              placeholder="Γράψε τη σύντομη περιγραφή της συνταγής..."
              minHeight={180}
              onChange={(html) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "description" : "descriptionEn"]: html,
                }));
                setLocalizedDirty(true);

                clearFieldError(language === "el" ? "description" : "descriptionEn");
              }}
            />

            <RichEditorField key={"ingredients-" + language} required={language === "el"}
              label="Υλικά"
              value={language === "el" ? draft.ingredients : draft.ingredientsEn ?? ""}
              error={fieldErrors[language === "el" ? "ingredients" : "ingredientsEn"]}
              placeholder="Γράψε τα υλικά της συνταγής..."
              minHeight={220}
              onChange={(html) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "ingredients" : "ingredientsEn"]: html,
                }));
                setLocalizedDirty(true);

                clearFieldError(language === "el" ? "ingredients" : "ingredientsEn");
              }}
            />

            <RichEditorField key={"instructions-" + language} required={language === "el"}
              label="Οδηγίες"
              value={language === "el" ? draft.instructions : draft.instructionsEn ?? ""}
              error={fieldErrors[language === "el" ? "instructions" : "instructionsEn"]}
              placeholder="Γράψε τις οδηγίες εκτέλεσης..."
              minHeight={280}
              onChange={(html) => {
                setDraft((current) => ({
                  ...current,
                  [language === "el" ? "instructions" : "instructionsEn"]: html,
                }));
                setLocalizedDirty(true);

                clearFieldError(language === "el" ? "instructions" : "instructionsEn");
              }}
            />

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Αρχείο εικόνας
              </label>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;

                  setDraft((current) => ({
                    ...current,
                    imageFile: file,
                  }));

                  clearFieldError("imageFile");

                  clearFieldError("imageAssetId");

                  event.target.value = "";
                }}
                className={cx(fileClass, imageHasError && "border-rose-500")}
              />

              {draft.imageFile && (
                <p className="mt-2 text-xs text-slate-500">
                  Επιλέχθηκε: {draft.imageFile.name}
                </p>
              )}

              <FormFieldError
                errors={[
                  ...(fieldErrors.imageFile ?? []),
                  ...(fieldErrors.imageAssetId ?? []),
                ]}
              />
            </div>

            {false && <EnglishRecipeFields
              draft={draft}
              setDraft={setDraft}
              clearFieldError={clearFieldError}
            />}

            <FormFieldError errors={fieldErrors.form} />

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={saveRecipe}
                disabled={busy}
                className={cx(
                  "rounded-full px-4 py-2 text-sm font-semibold transition",
                  busy
                    ? "cursor-wait bg-[rgb(var(--primary)/0.7)] text-button-text"
                    : "bg-[rgb(var(--primary))] text-button-text hover:shadow",
                )}
              >
                {busy ? "Αποθήκευση…" : "Αποθήκευση"}
              </button>

              <button
                type="button"
                onClick={resetChanges}
                disabled={busy}
                className="rounded-full border border-slate-400 bg-white px-4 py-2 text-sm hover:border-[rgb(var(--primary))] disabled:opacity-60"
              >
                Επαναφορά αλλαγών
              </button>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="relative aspect-[16/10] bg-slate-100">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={draft.title || "Εικόνα συνταγής"}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="px-4 py-3">
                <h4 className="text-base font-semibold">
                  {draft.title || "Τίτλος"}
                </h4>

                <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
                  <span>{draft.category}</span>

                  <span>{draft.timeToPrepare || 0}′</span>
                </div>

                {draft.description ? (
                  <RichHtmlRenderer
                    html={draft.description}
                    className="recipe-rich-content mt-3 line-clamp-4 text-sm text-slate-700"
                  />
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    Δεν υπάρχει περιγραφή.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <GeneralErrorDialog
        open={Boolean(generalError)}
        title={generalError?.title}
        message={generalError?.message ?? ""}
        onClose={closeGeneralError}
        onRetry={generalError?.retryable !== false && saveRecipe}
      />
      <BilingualSaveWarning {...saveGuard.warningProps} />
    </Card>
  );
}

function RichEditorField({
  label,
  value,
  error,
  placeholder,
  minHeight,
  onChange,
  required = true,
}: {
  label: string;
  value: string;
  error?: string[];
  placeholder: string;
  minHeight: number;
  onChange: (html: string) => void;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-700">
        {label}{" "}
        {required && (
          <span className="text-rose-600" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div className={error ? "rounded-xl ring-2 ring-rose-400" : ""}>
        <RichTextEditor
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          minHeight={minHeight}
        />
      </div>

      <FormFieldError errors={error} />
    </div>
  );
}

function EnglishArticleFields({
  draft,
  setDraft,
  clearFieldError,
}: {
  draft: ArticlesPostDto;
  setDraft: React.Dispatch<React.SetStateAction<ArticlesPostDto>>;
  clearFieldError: (field: string) => void;
}) {
  const textFields: Array<[keyof ArticlesPostDto, string]> = [
    ["titleEn", "Title (EN)"],
    ["subtitleEn", "Subtitle (EN)"],
    ["headingEn", "Heading (EN)"],
    ["categoryEn", "Category (EN)"],
  ];

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-700">English</p>
      {textFields.map(([key, label]) => (
        <label key={String(key)} className="block text-sm font-medium text-slate-700">
          {label}
          <input
            value={String(draft[key] ?? "")}
            onChange={(event) => {
              setDraft((current) => ({ ...current, [key]: event.target.value }));
              clearFieldError(String(key));
            }}
            className={fieldClass}
          />
        </label>
      ))}
      <RichEditorField
        label="Content (EN)"
        value={draft.contentEn ?? ""}
        placeholder="Write the article content in English..."
        minHeight={300}
        required={false}
        onChange={(html) => {
          setDraft((current) => ({ ...current, contentEn: html }));
          clearFieldError("contentEn");
        }}
      />
    </div>
  );
}

function EnglishRecipeFields({
  draft,
  setDraft,
  clearFieldError,
}: {
  draft: RecipesPostDto;
  setDraft: React.Dispatch<React.SetStateAction<RecipesPostDto>>;
  clearFieldError: (field: string) => void;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-700">English</p>
      {([[
        "titleEn",
        "Title (EN)",
      ], ["categoryEn", "Category (EN)"]] as Array<[keyof RecipesPostDto, string]>).map(
        ([key, label]) => (
          <label key={String(key)} className="block text-sm font-medium text-slate-700">
            {label}
            <input
              value={String(draft[key] ?? "")}
              onChange={(event) => {
                setDraft((current) => ({ ...current, [key]: event.target.value }));
                clearFieldError(String(key));
              }}
              className={fieldClass}
            />
          </label>
        ),
      )}
      {([[
        "descriptionEn",
        "Description (EN)",
        180,
      ], ["ingredientsEn", "Ingredients (EN)", 220], [
        "instructionsEn",
        "Instructions (EN)",
        260,
      ]] as Array<[keyof RecipesPostDto, string, number]>).map(
        ([key, label, minHeight]) => (
          <RichEditorField
            key={String(key)}
            label={label}
            value={String(draft[key] ?? "")}
            placeholder={`Write ${label.toLowerCase()}...`}
            minHeight={minHeight}
            required={false}
            onChange={(html) => {
              setDraft((current) => ({ ...current, [key]: html }));
              clearFieldError(String(key));
            }}
          />
        ),
      )}
    </div>
  );
}
