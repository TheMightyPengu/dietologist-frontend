import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { getAdminSession } from "@/lib/admin-auth";

export default function AdminSessionPrompt() {
  const en = useRouter().locale === "en";
  const [expired, setExpired] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const prompt = () => setExpired(true);
    window.addEventListener("admin-session-expired", prompt);
    return () => window.removeEventListener("admin-session-expired", prompt);
  }, []);

  if (!expired) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="expired-title"
      className="fixed inset-0 z-[1000] grid place-items-center bg-slate-950/60 p-4">
      <div className="max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900">
        <h2 id="expired-title" className="font-semibold">{en ? "Your session expired" : "Η σύνδεσή σας έληξε"}</h2>
        <p>{en ? "Keep this tab open. Sign in again in a new tab, then return here to continue editing."
          : "Κρατήστε αυτή την καρτέλα ανοιχτή. Συνδεθείτε σε νέα καρτέλα και επιστρέψτε εδώ για να συνεχίσετε."}</p>
        <Link className="block underline" target="_blank" rel="noopener" href="/dashboard/login">
          {en ? "Sign in again" : "Σύνδεση ξανά"}
        </Link>
        {failed && <p role="alert">{en ? "Sign-in could not be verified yet." : "Η σύνδεση δεν επιβεβαιώθηκε ακόμη."}</p>}
        <button type="button" className="rounded-full bg-[rgb(var(--primary))] px-4 py-2 text-button-text"
          onClick={async () => {
            if ((await getAdminSession())?.authenticated) {
              setFailed(false);
              setExpired(false);
            } else setFailed(true);
          }}>
          {en ? "I signed in. Continue" : "Συνδέθηκα. Συνέχεια"}
        </button>
      </div>
    </div>
  );
}
