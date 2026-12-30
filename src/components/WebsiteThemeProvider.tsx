import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ReactNode,
} from "react";
import {
  WebsiteThemeApi, type WebsiteThemeGetDto, type WebsiteThemeUpdateDto,
} from "@/api/WebsiteThemeController";
import { applyTheme, normalizeTheme } from "@/lib/Websitetheme";

type ThemeContext = {
  theme: WebsiteThemeGetDto | null;
  loadFailed: boolean;
  refresh: () => void;
  save: (draft: WebsiteThemeUpdateDto) => Promise<void>;
};

const Context = createContext<ThemeContext | null>(null);

export function useWebsiteTheme() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing WebsiteThemeProvider");
  return value;
}

export default function WebsiteThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<WebsiteThemeGetDto | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const revision = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  const request = useRef<AbortController | null>(null);
  const retry = useRef<number | undefined>(undefined);
  const active = useRef(false);

  const accept = useCallback((data: WebsiteThemeGetDto) => {
    const next = normalizeTheme(data);
    if (!active.current || next.revision <= revision.current) return;
    revision.current = next.revision;
    window.clearTimeout(retry.current);
    setLoadFailed(false);
    applyTheme(next);
    setTheme(next);
  }, []);

  const refresh = useCallback(function load(attempt = 0) {
    if (!active.current || request.current) return;
    window.clearTimeout(retry.current);
    const pending = new AbortController();
    request.current = pending;
    const startedAt = revision.current;
    WebsiteThemeApi.get(pending.signal).then(data => {
      if (!pending.signal.aborted) accept(data);
    }).catch(error => {
      if (pending.signal.aborted || revision.current !== startedAt) return;
      console.error("Could not load website theme", error);
      if (attempt < 2) {
        retry.current = window.setTimeout(() => load(attempt + 1), 1000 * (attempt + 1));
      } else if (!revision.current) {
        setLoadFailed(true);
      }
    }).finally(() => {
      if (request.current === pending) request.current = null;
    });
  }, [accept]);

  useEffect(() => {
    active.current = true;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel.current = new BroadcastChannel("website-theme");
        channel.current.onmessage = event => {
          if (event.data?.type === "saved") accept(event.data.theme);
        };
      }
    } catch {
      // Storage restrictions can block channels. Tab return still refreshes the theme.
    }

    // Coalesce focus, visibility and back/forward-cache events on tab return.
    let pending = window.setTimeout(refresh, 0);
    function onReturn(event: Event) {
      if (document.visibilityState !== "visible") return;
      if (event.type !== "focus") {
        // A request started before the tab was suspended may already be stale.
        request.current?.abort();
        request.current = null;
      }
      window.clearTimeout(pending);
      pending = window.setTimeout(refresh, 50);
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) onReturn(event);
    }
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      active.current = false;
      request.current?.abort();
      request.current = null;
      window.clearTimeout(pending);
      window.clearTimeout(retry.current);
      channel.current?.close();
      channel.current = null;
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [accept, refresh]);

  const save = useCallback(async (draft: WebsiteThemeUpdateDto) => {
    let saved: WebsiteThemeGetDto;
    try {
      saved = await WebsiteThemeApi.update(draft);
      accept(saved);
    } catch (error) {
      // A competing edit or lost response can leave the server ahead of this tab.
      request.current?.abort();
      request.current = null;
      refresh();
      throw error;
    }
    if (saved.revision !== revision.current) return;
    try {
      channel.current?.postMessage({ type: "saved", theme: saved });
    } catch (error) {
      // The PUT succeeded even if the browser stopped the channel.
      console.warn("Could not broadcast the saved theme", error);
    }
  }, [accept, refresh]);

  return (
    <Context.Provider value={{ theme, loadFailed, refresh, save }}>
      {children}
    </Context.Provider>
  );
}
