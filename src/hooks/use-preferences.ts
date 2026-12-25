import { useSyncExternalStore } from "react";
import { languageSchema, type Language } from "@/domain/names";
import { parsePlannerMemory, type PlannerMemory } from "@/domain/planner";
import { MESSAGES } from "@/lib/i18n/messages";

const LANG_KEY = "u345-language";
/** Also read by the inline script in index.html, which applies the theme before first paint. */
const THEME_KEY = "u345-theme";
const PLANNER_KEY = "u345-planner";

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = (value: string): value is Theme => THEMES.some((t) => t === value);

function storageRead(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageWrite(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private windows can refuse storage. The choice still applies for this visit.
  }
}

function createStore<T>(initial: T) {
  let current = initial;
  const listeners = new Set<() => void>();
  const get = () => current;
  const set = (next: T) => {
    current = next;
    listeners.forEach((l) => l());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}

const deviceLanguage = (): Language => (navigator.language.startsWith("sv") ? "sv" : "en");
const languageStore = createStore(languageSchema.catch(deviceLanguage).parse(storageRead(LANG_KEY)));
document.documentElement.lang = languageStore.get();

export const getLanguage = languageStore.get;
export const useLanguage = languageStore.use;
export function setLanguage(next: Language) {
  document.documentElement.lang = next;
  storageWrite(LANG_KEY, next);
  languageStore.set(next);
}

/** The words of the site, and its number and date formats, in the language picked in the header. */
export const useMessages = () => MESSAGES[useLanguage()];
/** The messages in the language picked, for route loaders and heads, which run outside React. */
export const getMessages = () => MESSAGES[getLanguage()];

const storedTheme = storageRead(THEME_KEY);
const themeStore = createStore<Theme>(storedTheme === "light" || storedTheme === "dark" ? storedTheme : "system");
const darkMedia = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => {
  const theme = themeStore.get();
  document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && darkMedia.matches));
};
applyTheme();
darkMedia.addEventListener("change", applyTheme);

export function useTheme() {
  const theme = themeStore.use();
  const choose = (next: Theme) => {
    // "system" is stored as no choice, so the device decides again.
    storageWrite(THEME_KEY, next === "system" ? null : next);
    themeStore.set(next);
    applyTheme();
  };
  return { theme, choose };
}

const plannerListeners = new Set<() => void>();
const subscribePlanner = (onChange: () => void) => {
  plannerListeners.add(onChange);
  addEventListener("storage", onChange);
  return () => {
    plannerListeners.delete(onChange);
    removeEventListener("storage", onChange);
  };
};

const rememberPlanner = (change: (memory: PlannerMemory) => PlannerMemory) => {
  storageWrite(PLANNER_KEY, JSON.stringify(change(parsePlannerMemory(storageRead(PLANNER_KEY)))));
  plannerListeners.forEach((l) => l());
};

/** What the planner remembers on this device, and a way to change it. */
export function usePlannerMemory() {
  const memory = parsePlannerMemory(useSyncExternalStore(subscribePlanner, () => storageRead(PLANNER_KEY)));
  return { memory, remember: rememberPlanner };
}
