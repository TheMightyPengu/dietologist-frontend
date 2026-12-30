import { useRouter } from "next/router";
import { adminFields, adminMessage } from "@/lib/admin-errors";
import { useCallback, useRef, useState } from "react";
import {
  removeFieldError,
  toApiError,
  type ApiError,
  type ApiFieldErrors,
} from "@/api/_axios-client";

type GeneralErrorState = {
  title: string;
  message: string;
  retryable?: boolean;
} | null;

export function useFormErrors(inlineSummary = false) {
  const router = useRouter();
  const language = useRef(router.locale);
  language.current = router.locale;
  const [fieldErrors, setFieldErrors] =
    useState<ApiFieldErrors>({});

  const [generalError, setGeneralError] =
    useState<GeneralErrorState>(null);

  const clearAllErrors = useCallback(() => {
    setFieldErrors({});
    setGeneralError(null);
  }, []);

  const clearFieldError = useCallback(
    (fieldName: string) => {
      setFieldErrors((current) =>
        removeFieldError(current, fieldName)
      );
    },
    []
  );

  const addFieldError = useCallback(
    (fieldName: string, message: string) => {
      setFieldErrors((current) => ({
        ...current,
        [fieldName]: [message],
      }));
    },
    []
  );

  const applyFrontendErrors = useCallback(
    (errors: ApiFieldErrors) => {
      setFieldErrors(adminFields(errors, language.current === "en"));
      setGeneralError(null);

      return Object.keys(errors).length === 0;
    },
    []
  );

  const applyApiError = useCallback(
    (
      error: unknown,
      _fallbackMessage?: string
    ): ApiError => {
      void _fallbackMessage;
      const en = language.current === "en";
      const parsed = toApiError(error);
      const fields = adminFields(parsed.fieldErrors, en);
      setFieldErrors(fields);
      const summary = Object.values(fields).flat().join("\n");
      if (parsed.status === 401 || (parsed.status === 400 && summary && inlineSummary)) {
        setGeneralError(null);
      } else {
        setGeneralError({
          retryable: parsed.code !== "already_saved" && ![403, 404, 409, 413, 415].includes(parsed.status),
          title: parsed.code === "already_saved"
            ? (en ? "Already saved" : "Έχει ήδη αποθηκευτεί")
            : (en ? "Please review" : "Ελέγξτε τα στοιχεία"),
          message: parsed.status === 400 && summary ? summary : adminMessage(parsed, en),
        });
      }
      return parsed;
    },
    [inlineSummary]
  );

  const showGeneralError = useCallback(
    (
      message: string,
      title = "Παρουσιάστηκε πρόβλημα"
    ) => {
      setGeneralError({
        title,
        message,
      });
    },
    []
  );

  const closeGeneralError = useCallback(() => {
    setGeneralError(null);
  }, []);

  return {
    fieldErrors,
    setFieldErrors,
    generalError,
    clearAllErrors,
    clearFieldError,
    addFieldError,
    applyFrontendErrors,
    applyApiError,
    showGeneralError,
    closeGeneralError,
  };
}