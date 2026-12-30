import axios, { AxiosError } from "axios";

// To test if it is connected, visit:
// http://localhost:3000/dev/api-smoke

const baseURL = (() => {
  if (typeof window === "undefined") {
    return (
      process.env.API_URL_INTERNAL ||
      "http://host.docker.internal:8088/api"
    );
  }

  return (
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8088/api"
  );
})();

export const api = axios.create({
  baseURL,
  withCredentials: true,
});

function inDashboard() {
  return typeof window !== "undefined" &&
    /^\/(?:(?:el|en)\/)?dashboard(?!\/login(?:\/|$))(?:\/|$)/.test(window.location.pathname);
}

// Keep only a random ID for an unacknowledged creation. Never persist draft data.
// sessionStorage survives a reload in this tab. The map covers blocked storage.
const pendingCreates = new Map<string, string>();

function creationKey(url: string) {
  let key = pendingCreates.get(url);
  try {
    key ??= sessionStorage.getItem("admin-create:" + url) ?? undefined;
  } catch { /* Storage is optional. */ }
  if (!key || !/^[a-f0-9]{32}$/.test(key)) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, "0")).join("");
  }
  pendingCreates.set(url, key);
  try { sessionStorage.setItem("admin-create:" + url, key); } catch { /* Memory only. */ }
  return key;
}

function acknowledgeCreation(url: string, key: unknown, replay = false) {
  if (!key || pendingCreates.get(url) !== key) return;
  // After a replay, keep blocking this open form until the advised refresh.
  if (!replay) pendingCreates.delete(url);
  try { sessionStorage.removeItem("admin-create:" + url); } catch { /* Memory only. */ }
}

// Inspect only the signature. Declared MIME types alone can be misleading.
async function matchesFileType(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const header = String.fromCharCode(...bytes);
  switch (file.type) {
    case "image/jpeg": return header.startsWith("\xff\xd8\xff");
    case "image/png": return header.startsWith("\x89PNG\r\n\x1a\n");
    case "image/webp": return header.startsWith("RIFF") && header.slice(8, 12) === "WEBP";
    case "application/pdf": return header.includes("%PDF-");
    default: return false;
  }
}

api.interceptors.request.use(async config => {
  if (!inDashboard()) return config;

  if (config.data instanceof FormData) {
    let bytes = 128;
    const encoder = new TextEncoder();
    const fields: ApiFieldErrors = Object.create(null);
    for (const [key, value] of config.data.entries()) {
      bytes += 256 + encoder.encode(key).byteLength;
      bytes += typeof value === "string"
        ? encoder.encode(value.replace(/\r?\n/g, "\r\n")).byteLength
        : value.size + encoder.encode(value.name).byteLength;
      if (value instanceof File && !await matchesFileType(value).catch(() => false)) {
        fields[normalizeFieldName(key)] = ["file format"];
      }
    }
    if (Object.keys(fields).length) {
      throw { status: 400, code: "validation_error", title: "", message: getStatusMessage(400), fieldErrors: fields };
    }
    if (bytes > 25 * 1024 * 1024) {
      throw { status: 413, code: "upload_limit", title: "", message: getStatusMessage(413), fieldErrors: {} };
    }
  }

  const url = config.url ?? "";
  if (config.method === "post" &&
      /^\/(Articles|Recipes|Seminars|ProvidedServices|Ebooks|MainPages|ContactInfo)$/.test(url)) {
    config.headers.set("Idempotency-Key", creationKey(url));
  }
  return config;
});

api.interceptors.response.use(
  response => {
    const url = response.config.url ?? "";
    if (pendingCreates.has(url) && response.config.method === "post") {
      acknowledgeCreation(url, response.config.headers.get("Idempotency-Key"));
    }
    return response;
  },
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.data?.code === "already_saved") {
      acknowledgeCreation(error.config?.url ?? "", error.config?.headers.get("Idempotency-Key"), true);
    }
    if (axios.isAxiosError(error) && error.response?.status === 401 && inDashboard()) {
      window.dispatchEvent(new Event("admin-session-expired"));
    }
    return Promise.reject(error);
  }
);

export type ApiFieldErrors = Record<string, string[]>;

export type ApiErrorResponse = {
  requestId?: string;
  status?: number;
  code?: string;
  error?: string;
  message?: string;
  fieldErrors?: ApiFieldErrors;
};

export type ApiError = {
  method?: string;
  status: number;
  code: string | null;
  title: string;
  message: string;
  fieldErrors: ApiFieldErrors;
  requestId?: string;
  details?: unknown;
};

const DEFAULT_ERROR_MESSAGE =
  "Παρουσιάστηκε κάποιο πρόβλημα. Παρακαλώ δοκιμάστε ξανά.";

const NETWORK_ERROR_MESSAGE =
  "Δεν ήταν δυνατή η σύνδεση με τον διακομιστή. Ελέγξτε τη σύνδεσή σας και δοκιμάστε ξανά.";

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function normalizeFieldName(field: string): string {
  return field.replace(/^\$\.?/, "").split(".")
    .map(part => part.charAt(0).toLowerCase() + part.slice(1))
    .join(".") || "form";
}

function normalizeMessages(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter(
        (item): item is string =>
          typeof item === "string" &&
          item.trim().length > 0
      )
      .map((item) => item.trim());
  }

  if (
    typeof value === "string" &&
    value.trim().length > 0
  ) {
    return [value.trim()];
  }

  return [];
}

function normalizeFieldErrors(
  value: unknown
): ApiFieldErrors {
  if (!isRecord(value)) {
    return Object.create(null);
  }

  const result: ApiFieldErrors = Object.create(null);

  for (const [field, messages] of Object.entries(value)) {
    const normalizedMessages =
      normalizeMessages(messages);

    if (normalizedMessages.length === 0) {
      continue;
    }

    const normalizedField =
      normalizeFieldName(field);

    result[normalizedField] = [
      ...(result[normalizedField] ?? []),
      ...normalizedMessages,
    ];
  }

  return result;
}

/**
 * Supports the new backend format:
 *
 * {
 *   status: 400,
 *   code: "validation_error",
 *   error: "Validation failed",
 *   message: "...",
 *   fieldErrors: {
 *     title: ["Title is required."]
 *   }
 * }
 *
 * It also temporarily supports older ASP.NET validation responses:
 *
 * {
 *   title: "One or more validation errors occurred.",
 *   errors: {
 *     Title: ["Title is required."]
 *   }
 * }
 */
function parseResponseData(
  data: unknown
): Partial<ApiError> {
  if (!isRecord(data)) {
    return {};
  }

  const status =
    typeof data.status === "number"
      ? data.status
      : undefined;

  const code =
    typeof data.code === "string"
      ? data.code
      : null;

  const title =
    typeof data.error === "string"
      ? data.error
      : typeof data.title === "string"
        ? data.title
        : undefined;

  const message =
    typeof data.message === "string"
      ? data.message
      : typeof data.title === "string"
        ? data.title
        : undefined;

  const newFieldErrors =
    normalizeFieldErrors(data.fieldErrors);

  const legacyFieldErrors =
    normalizeFieldErrors(data.errors);

  for (const [field, messages] of Object.entries(newFieldErrors)) {
    legacyFieldErrors[field] = [...new Set([...(legacyFieldErrors[field] ?? []), ...messages])];
  }

  return {
    requestId: typeof data.requestId === "string" && /^[a-f0-9]{32}$/i.test(data.requestId)
      ? data.requestId : undefined,
    status,
    code,
    title,
    message,
    fieldErrors: legacyFieldErrors,
  };
}

function getStatusMessage(status: number): string {
  switch (status) {
    case 400:
      return "Τα στοιχεία που δώσατε δεν είναι έγκυρα.";
    case 401:
      return "Η σύνδεσή σας έχει λήξει. Παρακαλώ συνδεθείτε ξανά.";
    case 403:
      return "Δεν έχετε δικαίωμα να εκτελέσετε αυτή την ενέργεια.";
    case 404:
      return "Το στοιχείο που ζητήσατε δεν βρέθηκε.";
    case 409:
      return "Η ενέργεια δεν μπορεί να ολοκληρωθεί λόγω σύγκρουσης με τα υπάρχοντα δεδομένα.";
    case 413:
      return "Το αρχείο που επιλέξατε είναι πολύ μεγάλο.";
    case 415:
      return "Ο τύπος του αρχείου δεν υποστηρίζεται.";
    case 500:
      return "Παρουσιάστηκε πρόβλημα στον διακομιστή. Παρακαλώ δοκιμάστε ξανά αργότερα.";
    default:
      return DEFAULT_ERROR_MESSAGE;
  }
}

export const toApiError = (
  error: unknown
): ApiError => {
  if (isRecord(error) && typeof error.status === "number" &&
      (typeof error.code === "string" || error.code === null) &&
      typeof error.title === "string" && typeof error.message === "string" &&
      isRecord(error.fieldErrors)) {
    return error as ApiError;
  }

  if (axios.isAxiosError(error)) {
    const axiosError =
      error as AxiosError<unknown>;

    const status =
      axiosError.response?.status ?? 0;

    const parsed =
      parseResponseData(
        axiosError.response?.data
      );

    const hasResponse =
      axiosError.response !== undefined;

    return {
      status,
      method: axiosError.config?.method,
      requestId: parsed.requestId,
      code: parsed.code ?? null,
      title:
        parsed.title ??
        (status === 0
          ? "Αδυναμία σύνδεσης"
          : "Παρουσιάστηκε πρόβλημα"),
      message:
        parsed.message ??
        (hasResponse
          ? getStatusMessage(status)
          : NETWORK_ERROR_MESSAGE),
      fieldErrors:
        parsed.fieldErrors ?? {},
      details:
        axiosError.response?.data,
    };
  }

  if (error instanceof Error) {
    return {
      status: 0,
      code: null,
      title: "Παρουσιάστηκε πρόβλημα",
      message:
        error.message ||
        DEFAULT_ERROR_MESSAGE,
      fieldErrors: {},
      details: error,
    };
  }

  return {
    status: 0,
    code: null,
    title: "Παρουσιάστηκε πρόβλημα",
    message: DEFAULT_ERROR_MESSAGE,
    fieldErrors: {},
    details: error,
  };
};

export function getFieldErrors(
  error: unknown
): ApiFieldErrors {
  return toApiError(error).fieldErrors;
}

export function getFirstFieldError(
  fieldErrors: ApiFieldErrors,
  fieldName: string
): string | null {
  return fieldErrors[fieldName]?.[0] ?? null;
}

export function hasFieldError(
  fieldErrors: ApiFieldErrors,
  fieldName: string
): boolean {
  return (
    (fieldErrors[fieldName]?.length ?? 0) > 0
  );
}

export function removeFieldError(
  fieldErrors: ApiFieldErrors,
  fieldName: string
): ApiFieldErrors {
  if (!fieldErrors[fieldName]) {
    return fieldErrors;
  }

  const nextErrors = {
    ...fieldErrors,
  };

  delete nextErrors[fieldName];

  return nextErrors;
}

export function toMediaUrl(
  path?: string | null
): string {
  if (!path) {
    return "";
  }

  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  ) {
    return path;
  }

  return path.startsWith("/")
    ? path
    : `/${path}`;
}