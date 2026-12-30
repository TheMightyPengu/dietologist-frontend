import { useEffect, useRef } from "react";
import { useRouter } from "next/router";
import type { ApiFieldErrors } from "@/api/_axios-client";
import { contentLanguage } from "@/lib/admin-errors";

export type ContentLanguage = "el" | "en";

type Props = {
  errors?: ApiFieldErrors;
  value: ContentLanguage;
  onChange: (language: ContentLanguage) => void;
};

export default function ContentLanguageSwitch({ value, onChange, errors = {} }: Props) {
  const en = useRouter().locale === "en";
  const summary = useRef<HTMLDivElement>(null);
  const entries = Object.entries(errors);
  const count = entries.length;
  const previous = useRef(0);

  useEffect(() => {
    if (count > 0 && count >= previous.current) {
      summary.current?.focus({ preventScroll: true });
      summary.current?.scrollIntoView({ block: "nearest" });
    }
    previous.current = count;
  }, [count, errors]);

  function locate(path: string, message: string) {
    const language = contentLanguage(path);
    if (language) onChange(language);
    requestAnimationFrame(() => {
      const editor = summary.current?.closest("[data-admin-editor]");
      const alert = Array.from(editor?.querySelectorAll<HTMLElement>("[data-field-message]") ?? [])
        .find(node => node.textContent === message && node.getClientRects().length);
      const container = alert?.parentElement?.parentElement;
      const control = container?.querySelector<HTMLElement>('[contenteditable="true"]') ??
        container?.querySelector<HTMLElement>(
          'textarea,select,input:not([type="hidden"])' 
      );
      control?.focus({ preventScroll: true });
      (control ?? alert)?.scrollIntoView({ block: "center" });
    });
  }

  return (
    <>
    <div
      className="inline-flex rounded-full border border-slate-300 bg-slate-100 p-1"
      role="tablist"
      aria-label={en ? "Content language" : "Γλώσσα περιεχομένου"}
    >
      {([
        ["el", "Ελληνικά"],
        ["en", "English"],
      ] as const).map(([language, label]) => (
        <button
          key={language}
          type="button"
          role="tab"
          aria-selected={value === language}
          onClick={() => onChange(language)}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            value === language
              ? "bg-[rgb(var(--primary))] text-button-text shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {label}
          {entries.some(([path]) => contentLanguage(path) === language) && (
            <span className="ml-2 rounded-full bg-rose-700 px-2 text-white">
              {entries.filter(([path]) => contentLanguage(path) === language).length}
            </span>
          )}
        </button>
      ))}
    </div>
    {count > 0 && (
      <div ref={summary} role="alert" tabIndex={-1} className="my-3 rounded-xl border border-rose-400 p-3 text-sm text-rose-700">
        <strong>{en ? "Review these fields" : "Ελέγξτε τα παρακάτω πεδία"}</strong>
        {entries.map(([path, messages]) => (
          <button type="button" key={path} className="block text-left underline"
            onClick={() => locate(path, messages[0])}>
            {contentLanguage(path) === "en" ? "English · " : contentLanguage(path) === "el" ? "Ελληνικά · " : ""}
            {messages.join(" ")}
          </button>
        ))}
      </div>
    )}
    </>
  );
}
