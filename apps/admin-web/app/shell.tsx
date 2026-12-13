"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { labels, languages, type Language } from "@vcc/shared-types";
const Locale = createContext<Language>("en");
export const useCopy = () => labels[useContext(Locale)];
export const useLanguage = () => useContext(Locale);
export function Frame({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("en"),
    path = usePathname(),
    t = labels[language];
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <Locale.Provider value={language}>
      <header>
        <div className="brand">
          <span className="mark" aria-hidden="true">
            V
          </span>
          {t.title}
        </div>
        <label className="lang">
          {t.language}
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
          >
            {Object.entries(languages).map(([id, name]) => (
              <option key={id} value={id} lang={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </header>
      <nav>
        {[
          ["/", t.home],
          ["/connection", t.system],
          ["/operations", "Operations"],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href!}
            aria-current={path === href ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <main>{children}</main>
    </Locale.Provider>
  );
}
