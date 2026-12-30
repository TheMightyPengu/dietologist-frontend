import { useCallback, useId, useRef, useState } from "react";
import { findMissingContentLanguage } from "@/lib/bilingual-content";
import type { ContentLanguage } from "./ContentLanguageSwitch";

export function useBilingualSaveGuard(
  setLanguage: (language: ContentLanguage) => void,
) {
  const editorId = useId();
  const saving = useRef(false);
  const [missingLanguage, setMissingLanguage] = useState<ContentLanguage | null>(null);
  const pendingSave = useRef<(() => void | Promise<void>) | null>(null);

  const requestSave = useCallback((
    greekValues: unknown[],
    englishValues: unknown[],
    save: () => void | Promise<void>,
    shouldWarn = true,
  ) => {
    if (saving.current || pendingSave.current) return;
    const run = async () => {
      if (saving.current) return;
      saving.current = true;
      try {
        await save();
      } finally {
        saving.current = false;
      }
    };
    const missing = shouldWarn
      ? findMissingContentLanguage(greekValues, englishValues)
      : null;
    if (!missing) {
      void run();
      return;
    }
    pendingSave.current = run;
    setMissingLanguage(missing);
  }, []);

  const cancel = useCallback(() => {
    pendingSave.current = null;
    setMissingLanguage(null);
  }, []);

  const continueEditing = useCallback(() => {
    if (missingLanguage) setLanguage(missingLanguage);
    cancel();
    window.setTimeout(() => {
      const editor = document.querySelector<HTMLElement>('[data-admin-editor="' + editorId + '"]');
      const target = editor?.matches("[data-bilingual-form]") ? editor : editor?.querySelector<HTMLElement>("[data-bilingual-form]");
      target?.focus();
    }, 0);
  }, [cancel, editorId, missingLanguage, setLanguage]);

  const saveAnyway = useCallback(async () => {
    const save = pendingSave.current;
    cancel();
    await save?.();
  }, [cancel]);

  return {
    requestSave,
    editorId,
    warningProps: {
      open: missingLanguage !== null,
      missingLanguage,
      onContinueEditing: continueEditing,
      onSaveAnyway: saveAnyway,
      onCancel: cancel,
    },
  };
}
