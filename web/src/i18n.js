import { useSyncExternalStore } from "react";
import en from "./locales/en.json";
import fa from "./locales/fa.json";
export const LANGUAGE_KEY = "jobradar.language";
export const languages = [
  { code: "en", name: "English", locale: "en-US", dir: "ltr" },
  { code: "fa", name: "فارسی", locale: "fa-IR", dir: "rtl" },
];
let language = "en";
try {
  if (localStorage.getItem(LANGUAGE_KEY) === "fa") language = "fa";
} catch {
  /* Storage may be disabled. English remains the default. */
}
const listeners = new Set();
const catalogs = { en, fa };
const legacyKeys = new Map(
  Object.entries(fa).map(([key, value]) => [value, key]),
);
const legacyPatterns = [en, fa].flatMap((catalog) =>
  Object.entries(catalog)
    .filter(([, value]) => /\{\d+\}/.test(value))
    .map(([key, value]) => {
      const pattern = value
        .split(/(\{\d+\})/)
        .map((part) =>
          /^\{\d+\}$/.test(part)
            ? "(.+?)"
            : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        )
        .join("");
      return { key, pattern: new RegExp(`^${pattern}$`) };
    }),
);
export function getLanguage() {
  return language;
}
export function getLocale() {
  return languages.find((l) => l.code === language).locale;
}
export function t(key, ...values) {
  const text = catalogs[language][key] ?? en[key] ?? key;
  return text.replace(/\{(\d+)\}/g, (match, index) =>
    values[index] === undefined ? match : String(values[index]),
  );
}
// Translate known server messages without altering job descriptions, notes, company names or other user content.
export function translateMessage(value) {
  if (!value) return value;
  const key = legacyKeys.get(value);
  if (key) return t(key);
  for (const { key: template, pattern } of legacyPatterns) {
    const match = String(value).match(pattern);
    if (match) return t(template, ...match.slice(1));
  }
  return t(value);
}
function updateDocument() {
  const config = languages.find((l) => l.code === language);
  document.documentElement.lang = language;
  document.documentElement.dir = config.dir;
  document.title =
    language === "en"
      ? "JobRadar · Job search dashboard"
      : "JobRadar · رادار شغلی";
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute(
      "content",
      language === "en"
        ? "Your personal job discovery dashboard. Search, track and organize your next career move."
        : "رادار فرصت‌های شغلی؛ جست‌وجوی هوشمند، کنترل‌شده و شخصی",
    );
}
export function setLanguage(next) {
  if (!languages.some((l) => l.code === next)) return;
  language = next;
  try {
    localStorage.setItem(LANGUAGE_KEY, next);
  } catch {
    /* Keep selection in memory if persistence is unavailable. */
  }
  updateDocument();
  for (const listener of listeners) listener();
}
export function useLanguage() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getLanguage,
    () => "en",
  );
}
window.addEventListener("storage", (event) => {
  if (event.key !== LANGUAGE_KEY) return;
  language = event.newValue === "fa" ? "fa" : "en";
  updateDocument();
  for (const listener of listeners) listener();
});
updateDocument();
