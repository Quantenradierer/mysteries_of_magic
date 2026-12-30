// Subscribes React views to active locale changes so switching languages re-renders mounted UI.
import { useSyncExternalStore } from "react";
import { getLocale, subscribeLocale, type Locale } from "i18n";

/** Returns the active locale and re-renders the calling component whenever `setLocale` switches it. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}
