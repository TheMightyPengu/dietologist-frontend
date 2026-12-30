import type { ApiError, ApiFieldErrors } from "@/api/_axios-client";

type Copy = [string, string];

const fields: Record<string, Copy> = {
  smallCardsSectionTitle: ["Τίτλος ενότητας καρτών", "Cards section title"],
  newsletterTitle: ["Τίτλος ενημερωτικού δελτίου", "Newsletter title"],
  title: ["Τίτλος", "Title"], subtitle: ["Υπότιτλος", "Subtitle"],
  heading: ["Επικεφαλίδα (Heading)", "Heading"], category: ["Κατηγορία", "Category"],
  content: ["Περιεχόμενο", "Content"], description: ["Περιγραφή", "Description"],
  ingredients: ["Υλικά", "Ingredients"], instructions: ["Οδηγίες", "Instructions"],
  timeToPrepare: ["Χρόνος προετοιμασίας", "Preparation time"],
  author: ["Συγγραφέας", "Author"], tableOfContents: ["Πίνακας περιεχομένων", "Table of contents"],
  cards: ["Κάρτες", "Cards"], info: ["Πληροφορίες", "Information"],
  biography: ["Βιογραφικό", "Biography"], phylosophy: ["Φιλοσοφία", "Philosophy"],
  newsletterDetails: ["Κείμενο ενημερωτικού δελτίου", "Newsletter details"],
  username: ["Όνομα χρήστη", "Username"], password: ["Κωδικός", "Password"],
  email: ["Email", "Email"], telephone: ["Τηλέφωνο", "Phone"], location: ["Τοποθεσία", "Location"],
  duration: ["Διάρκεια", "Duration"], type: ["Τύπος", "Type"],
  dateTime: ["Ημερομηνία και ώρα", "Date and time"], publishedAt: ["Ημερομηνία δημοσίευσης", "Publication date"],
  price: ["Κόστος", "Cost"], priceIncludingVAT: ["Κόστος με ΦΠΑ", "Cost including VAT"],
  file: ["Αρχείο", "File"], coverImageFile: ["Εξώφυλλο", "Cover"],
  imageFile: ["Εικόνα", "Image"], mainPicture: ["Κύρια εικόνα", "Main image"], bioPicture: ["Φωτογραφία", "Photo"],
  primary: ["Κύριο χρώμα", "Primary colour"], accent: ["Έμφαση", "Accent"],
  background: ["Φόντο", "Background"], text: ["Κείμενο", "Text"],
  internalNotes: ["Σημειώσεις", "Notes"], status: ["Κατάσταση", "Status"],
};

export function contentLanguage(path: string) {
  const name = path.split(".").pop() ?? "";
  if (name.endsWith("En")) return "en";
  return /^(title|subtitle|heading|category|content|description|ingredients|instructions|tableOfContents|info|biography|phylosophy|newsletterDetails|newsletterTitle|smallCardsSectionTitle|smallCard[123](Title|Text)|location)$/.test(name)
    ? "el" : null;
}

function label(path: string, en: boolean) {
  const card = path.match(/cards\[(\d+)\]/i);
  const name = (path.split(".").pop() ?? "").replace(/En$/, "");
  const picture = name.match(/^mainSmallPicture([123])/);
  if (picture) return (en ? "Card image " : "Εικόνα κάρτας ") + picture[1];
  const small = name.match(/^smallCard([123])(Title|Text)$/);
  if (small) return (en ? "Card " : "Κάρτα ") + small[1] + " · " + fields[small[2].toLowerCase()][en ? 1 : 0];
  const prefix = card ? (en ? "Card " : "Κάρτα ") + (Number(card[1]) + 1) + " · " : "";
  const field = Object.hasOwn(fields, name) ? fields[name][en ? 1 : 0] : en ? "Form" : "Φόρμα";
  return prefix + field;
}

// Do not echo model binder text, submitted values or exception messages.
function instruction(path: string, reason: string, en: boolean) {
  const pick = (el: string, english: string) => en ? english : el;
  const max = reason.match(/(?:max:|exceed |maximum length of |ξεπερνά τους |or fewer than |less than or equal to '?)(\d+)/i)?.[1];
  if (max) return pick("Όριο " + max + " χαρακτήρων", "Limit of " + max + " characters") +
    (max === "250000" ? pick(" μαζί με τη μορφοποίηση.", " including formatting.") : ".");
  if (path === "publishedAt" || path === "dateTime") return pick("Επιλέξτε έγκυρη ημερομηνία.", "Choose a valid date.");
  if (/required|must not be empty|υποχρεωτικ/i.test(reason)) return pick("Συμπληρώστε το πεδίο.", "Enter a value.");
  if (path === "internalNotes") return pick("Έως 5000 χαρακτήρες.", "Use at most 5000 characters.");
  if (path === "email") return pick("Συμπληρώστε έγκυρο email.", "Enter a valid email address.");
  if (path === "telephone") return pick("Χρησιμοποιήστε 10–15 ψηφία χωρίς κενά, προαιρετικά με + στην αρχή.", "Enter 10–15 digits without spaces, optionally starting with +.");
  if (/file|picture|assetId/i.test(path)) {
    if (/file ?name/i.test(reason)) return pick("Συντομεύστε το όνομα του αρχείου.", "Shorten the file name.");
    return path === "file" && !/image/i.test(reason) || path === "pdfAssetId"
      ? pick("Επιλέξτε μη κενό PDF έως 20 MB.", "Choose a non-empty PDF up to 20 MB.")
      : pick("Επιλέξτε εικόνα JPG, PNG ή WebP έως 5 MB.", "Choose a JPG, PNG or WebP image up to 5 MB.");
  }
  if (/price/i.test(path)) return pick("Δώστε μη αρνητικό ποσό με έως 10 δεκαδικά.", "Enter a non-negative amount with up to 10 decimal places.");
  if (path === "timeToPrepare" || path === "duration") return pick("Δώστε θετικό ακέραιο αριθμό.", "Enter a positive whole number.");
  if (/primary|accent|background|text|ink|surface|muted|border|warm/i.test(path)) return pick("Χρησιμοποιήστε τη μορφή #RRGGBB.", "Use the format #RRGGBB.");
  if (path === "type") return pick("Επιλέξτε τύπο σεμιναρίου.", "Select a seminar format.");
  if (path === "cards") return pick("Ελέγξτε τις τρεις κάρτες.", "Check the three cards.");
  return pick("Ελέγξτε το περιεχόμενο του πεδίου.", "Check this entry.");
}

export function adminFields(errors: ApiFieldErrors, en: boolean): ApiFieldErrors {
  const result: ApiFieldErrors = Object.create(null);
  for (const [path, messages] of Object.entries(errors)) {
    const field = path === "ink" ? "text" : path.replace(/^[a-zA-Z]+Dto\./, "");
    const prefix = label(field, en) + " · ";
    const localized = messages.map(reason => prefix + instruction(field, reason, en));
    result[field] = [...new Set([...(result[field] ?? []), ...localized])];
  }
  return result;
}

export function adminMessage(error: ApiError, en: boolean) {
  const messages: Record<number, Copy> = {
    400: ["Ελέγξτε τα πεδία και τα επιλεγμένα αρχεία.", "Check the fields and selected files."],
    401: ["Η σύνδεσή σας έληξε. Συνδεθείτε ξανά.", "Your session expired. Sign in again."],
    403: ["Δεν έχετε πρόσβαση σε αυτή την ενέργεια.", "You do not have permission for this action."],
    404: ["Η καταχώριση δεν βρέθηκε. Ελέγξτε τη λίστα.", "This entry was not found. Check the list."],
    409: ["Η καταχώριση άλλαξε. Ελέγξτε την τελευταία έκδοση πριν συνεχίσετε.", "This entry changed. Check the latest version before continuing."],
    413: ["Το συνολικό μέγεθος είναι πολύ μεγάλο. Μειώστε τα αρχεία και κρατήστε την υποβολή κάτω από 25 MB.", "The submission is too large. Reduce the files and keep the total under 25 MB."],
    415: ["Επιλέξτε υποστηριζόμενο τύπο αρχείου.", "Choose a supported file format."],
  };
  if (error.code === "upload_failed") return (en
    ? "The upload failed. Check the selected file and try again. Reference "
    : "Η μεταφόρτωση απέτυχε. Ελέγξτε το αρχείο και δοκιμάστε ξανά. Κωδικός αναφοράς ") + (error.requestId ?? "");
  if (error.code === "already_saved") return en
    ? "The original submission was saved. Close this form and refresh the list. Later edits were not applied."
    : "Η αρχική καταχώριση αποθηκεύτηκε. Κλείστε τη φόρμα και ανανεώστε τη λίστα. Μεταγενέστερες αλλαγές δεν εφαρμόστηκαν.";
  const message = messages[error.status]?.[en ? 1 : 0] ?? (error.method === "get"
    ? (en ? "Could not load the latest data. Check your connection and try loading again."
      : "Δεν ήταν δυνατή η φόρτωση. Ελέγξτε τη σύνδεσή σας και δοκιμάστε ξανά.")
    : en
    ? "We could not confirm the result. Check your connection and the saved entry before trying again."
    : "Δεν ήταν δυνατή η επιβεβαίωση. Ελέγξτε τη σύνδεση και την αποθηκευμένη καταχώριση πριν δοκιμάσετε ξανά.");
  return message + (error.requestId ? (en ? " Reference " : " Κωδικός αναφοράς ") + error.requestId : "");
}
