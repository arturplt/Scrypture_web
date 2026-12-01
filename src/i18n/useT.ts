import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useAppState } from '../data/hooks';
import { DATE_LOCALE, effectiveLang, langsVersion, loadLang, makeT, subscribeLangs, type Lang, type TFn } from './index';

/** Current language (after the Latin lock), translator and date locale. */
export function useI18n(): { t: TFn; lang: Lang; locale: string } {
  const saved = useAppState(s => s.settings.language);
  const done = useAppState(s => s.stats.totalTasksCompleted);
  const lang = effectiveLang(saved, done);
  const ver = useSyncExternalStore(subscribeLangs, langsVersion);   // (a language that was still downloading has arrived)
  useEffect(() => { void loadLang(lang); }, [lang]);
  return useMemo(() => ({ t: makeT(lang), lang, locale: DATE_LOCALE[lang] }), [lang, ver]);
}
export const useT = () => useI18n().t;
