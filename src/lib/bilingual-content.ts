import { isRichTextBlank } from "./form-validation";
import type { ContentLanguage } from "@/components/admin/ContentLanguageSwitch";

export function hasMeaningfulContent(value: unknown): boolean {
  return typeof value === "string" && !isRichTextBlank(value);
}

export function findMissingContentLanguage(
  greekValues: unknown[],
  englishValues: unknown[],
): ContentLanguage | null {
  const hasGreek = greekValues.some(hasMeaningfulContent);
  const hasEnglish = englishValues.some(hasMeaningfulContent);
  if (hasGreek === hasEnglish) return null;
  return hasGreek ? "en" : "el";
}
