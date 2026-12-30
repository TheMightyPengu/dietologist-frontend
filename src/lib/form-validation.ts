import type { ApiFieldErrors } from "@/api/_axios-client";

export function isBlank(value?: string | null): boolean {
  return !value || value.trim().length === 0;
}

export function htmlToPlainText(
  value?: string | null
): string {
  if (!value) {
    return "";
  }

  return value
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|ensp|emsp|thinsp);/gi, " ")
    .replace(/&#(x[\da-f]+|\d+);/gi, (original, entity: string) => {
      const n = entity[0].toLowerCase() === "x" ? parseInt(entity.slice(1), 16) : Number(entity);
      return n <= 0x10ffff ? String.fromCodePoint(n) : original;
    })
    .replace(/[\u200B\uFEFF]/g, "")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function isRichTextBlank(
  value?: string | null
): boolean {
  return htmlToPlainText(value).length === 0;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    value.trim()
  );
}

export function isValidPhone(value: string): boolean {
  return /^\+?\d{10,15}$/.test(value.trim());
}

export function addValidationError(
  errors: ApiFieldErrors,
  field: string,
  message: string
): void {
  errors[field] = [
    ...(errors[field] ?? []),
    message,
  ];
}

export function validateImageFile(
  file: File | null | undefined,
  field: string,
  errors: ApiFieldErrors
): void {
  if (!file) {
    return;
  }

  if (file.name.length > 255) addValidationError(errors, field, "filename");
  if (file.size > 5 * 1024 * 1024) addValidationError(errors, field, "image size");

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  if (!allowedTypes.includes(file.type)) {
    addValidationError(
      errors,
      field,
      "Επιτρέπονται μόνο εικόνες JPG, PNG ή WEBP."
    );
  }

  if (file.size <= 0) {
    addValidationError(
      errors,
      field,
      "Το αρχείο εικόνας είναι κενό."
    );
  }
}

export function validatePdfFile(
  file: File | null | undefined,
  field: string,
  errors: ApiFieldErrors
): void {
  if (!file) {
    return;
  }

  if (file.name.length > 255) addValidationError(errors, field, "filename");
  if (file.size > 20 * 1024 * 1024) addValidationError(errors, field, "pdf size");

  if (file.type !== "application/pdf") {
    addValidationError(
      errors,
      field,
      "Επιτρέπονται μόνο αρχεία PDF."
    );
  }

  if (file.size <= 0) {
    addValidationError(
      errors,
      field,
      "Το αρχείο PDF είναι κενό."
    );
  }
}

export function errorInputClass(
  hasError: boolean,
  normalClassName: string
): string {
  if (!hasError) {
    return normalClassName;
  }

  return `${normalClassName} border-rose-500 focus:border-rose-500 focus:ring-rose-100`;
}
export const RICH_TEXT_LIMIT = 250000;

export function checkLength(errors: ApiFieldErrors, key: string, value: string | null | undefined, max: number) {
  if ((value?.length ?? 0) > max) addValidationError(errors, key, "max:" + max);
}

export function checkPair(
  errors: ApiFieldErrors, key: string, greek: string | null | undefined,
  english: string | null | undefined, max: number, required = true,
) {
  if (required && (max === RICH_TEXT_LIMIT ? isRichTextBlank(greek) : isBlank(greek))) {
    addValidationError(errors, key, "required");
  }
  checkLength(errors, key, greek, max);
  checkLength(errors, key + "En", english, max);
}

export function validAmount(amount: number) {
  return Number.isFinite(amount) && amount >= 0 && amount < 7.922816251426433e28 &&
    Number(amount.toFixed(10)) === amount;
}

export function validDuration(value: number) {
  return Number.isInteger(value) && value > 0 && value <= 2147483647;
}
