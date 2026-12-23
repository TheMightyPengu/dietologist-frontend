import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { ContactInfoApi, type ContactInfoGetDto } from "@/api/ContactInfoController";
import { useTranslations } from "@/components/hooks/useTranslations";
import { usePageHeader } from "@/lib/usePageHeader";

const baseBookingUrl = process.env.NEXT_PUBLIC_GOOGLE_BOOKING_URL?.trim();
const linkClass = "text-primary underline underline-offset-4 transition hover:text-accent";

function getBookingUrl(locale: string | undefined) {
  if (!baseBookingUrl) return null;

  try {
    const url = new URL(baseBookingUrl);
    url.searchParams.set("hl", locale === "en" ? "en" : "el");
    return url.href;
  } catch {
    return null;
  }
}

export default function BookPage() {
  const { locale } = useRouter();
  const bookingUrl = getBookingUrl(locale);
  const copy = useTranslations().contact.booking;
  // Keep the old contact-book form instructions out of the calendar page.
  const pageHeader = usePageHeader("contact-calendar", {
    title: copy.headerTitle,
    description: copy.headerDescription,
  });
  const [contact, setContact] = useState<ContactInfoGetDto | null>(null);

  useEffect(() => {
    let active = true;

    ContactInfoApi.list()
      .then(([first]) => {
        if (active) setContact(first ?? null);
      })
      .catch(() => {
        // The contact form remains available without phone or email details.
        if (active) setContact(null);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <Head>
        <title>{copy.metaTitle}</title>
        <meta name="description" content={copy.metaDescription} />
        <link rel="canonical" href="https://example.gr/contact/book" />
      </Head>

      <section className="mx-auto max-w-[1080px] py-8 text-center md:py-10">
        <header className="mb-6 px-4">
          <h1 className="text-3xl font-semibold text-slate-900 md:text-4xl">
            {pageHeader.title}
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-balance leading-relaxed text-slate-700">
            {pageHeader.description}
          </p>
        </header>

        {bookingUrl ? (
          <iframe
            key={bookingUrl}
            src={bookingUrl}
            title={copy.headerTitle}
            className="block h-[850px] w-full border-0 md:h-[900px] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            style={{ filter: "brightness(0.955) sepia(0.1) saturate(1.04)" }}
          />
        ) : (
          <p className="px-4 text-slate-700">{copy.unavailable}</p>
        )}

        <footer className="mt-5 space-y-3 px-4 text-[15px] leading-relaxed text-slate-600">
          {bookingUrl && (
            <p>
              {copy.calendarHelp}{" "}
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {copy.openCalendar}
              </a>
            </p>
          )}
          <address className="flex flex-wrap items-baseline justify-center gap-x-5 gap-y-1 not-italic">
            <Link href="/contact/form" className={linkClass}>
              {copy.contactFormLink}
            </Link>
            {contact?.telephone && (
              <a href={`tel:${contact.telephone}`} className={linkClass}>
                {contact.telephone}
              </a>
            )}
            {contact?.email && (
              <a href={`mailto:${contact.email}`} className={`${linkClass} break-all`}>
                {contact.email}
              </a>
            )}
          </address>
        </footer>
      </section>
    </>
  );
}
