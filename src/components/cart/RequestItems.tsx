import { useRouter } from "next/router";
import type { CartQuoteLine } from "@/api/CartController";
import { useTranslations } from "@/components/hooks/useTranslations";
import { localizedContent } from "@/lib/localized-content";
import { ceramicPrice } from "@/lib/ceramics";
import { cartKey } from "@/lib/cart";

export default function RequestItems({ items, total }: { items: CartQuoteLine[]; total: number }) {
  const { locale } = useRouter();
  const { cart, requests } = useTranslations();
  const money = (price: number) => ceramicPrice(price, locale);
  return (
    <div className="rounded-2xl bg-[rgb(var(--surface-soft))] px-4 py-1 text-sm text-[rgb(var(--ink))]">
      <ul className="divide-y divide-[rgb(var(--border))]">
        {items.map(item => (
          <li key={cartKey(item)} className="py-3">
            <div className="text-xs text-[rgb(var(--muted))]">{cart.types[item.type]}</div>
            <div className="break-words font-semibold">{localizedContent(locale, item.title, item.titleEn)}</div>
            {item.seminarStartsAt && (
              <div className="text-xs">
                {new Date(item.seminarStartsAt).toLocaleString(locale === "en" ? "en-GB" : "el-GR", {
                  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Athens",
                })} {locale === "en" ? "(Athens)" : "(Αθήνα)"}
                {item.seminarFormat && " · " + requests.formats[item.seminarFormat as keyof typeof requests.formats]}
              </div>
            )}
            <div className="mt-1 flex flex-wrap justify-between gap-2 tabular-nums">
              <span>{item.quantity} × {money(item.unitPrice)}</span>
              <strong>{money(item.lineTotal)}</strong>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-between gap-2 border-t border-[rgb(var(--border))] py-3 text-base font-bold">
        <span>{cart.total}</span><span>{money(total)}</span>
      </div>
    </div>
  );
}
