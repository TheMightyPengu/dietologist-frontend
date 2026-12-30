import AdminSessionPrompt from "@/components/admin/AdminSessionPrompt";
import type { AppProps } from "next/app";

import "@/styles/tailwind.css";
import "@/styles/globals.css";
import "@/styles/leafburst.scss";
import "@/styles/rich-text-editor.scss";
import "@/styles/rich-content.scss";

import RootLayout from "@/layout/RootLayout";
import { CartProvider } from "@/components/cart/CartProvider";
import WebsiteThemeProvider from "@/components/WebsiteThemeProvider";

export default function MyApp({ Component, pageProps, router }: AppProps) {
  return (
    <WebsiteThemeProvider>
      <CartProvider>
        <RootLayout>
          {router.pathname.startsWith("/dashboard") && router.pathname !== "/dashboard/login" && <AdminSessionPrompt />}
          <Component {...pageProps} />
        </RootLayout>
      </CartProvider>
    </WebsiteThemeProvider>
  );
}
