import type { EbooksGetDto } from "@/api/EbooksController";
import { getTranslations } from "@/lib/i18n";
import { localizedContent } from "@/lib/localized-content";

// Older ebooks could include cards in the same JSON as the table of contents.
function legacyCards(raw?: string | null) {
  if (!raw?.trimStart().startsWith("{")) return [];
  try {
    const cards: unknown = JSON.parse(raw)?.cards;
    if (!Array.isArray(cards)) return [];
    return cards.map(card => ({
      title: String(card?.title ?? "").trim(),
      description: String(card?.description ?? "").trim(),
    })).filter(card => card.title || card.description);
  } catch {
    return [];
  }
}

export function getEbookCards(ebook?: EbooksGetDto) {
  const greek = getTranslations("el").ebook.features;
  const english = getTranslations("en").ebook.features;
  const legacyEl = ebook?.cards ? [] : legacyCards(ebook?.tableOfContents);
  const legacyEn = ebook?.cards ? [] : legacyCards(
    localizedContent("en", ebook?.tableOfContents, ebook?.tableOfContentsEn),
  );

  return greek.map((defaults, index) => {
    const card = ebook?.cards?.[index];
    return {
      title: card?.title?.trim() || legacyEl[index]?.title || defaults.title,
      description: card?.description?.trim() || legacyEl[index]?.description || defaults.description,
      titleEn: card?.titleEn?.trim() || legacyEn[index]?.title || english[index].title,
      descriptionEn: card?.descriptionEn?.trim() || legacyEn[index]?.description || english[index].description,
    };
  });
}
