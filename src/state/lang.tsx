// 界面语言:没选过就跟随系统,选过记在本机。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { I18nManager, Platform, Settings } from 'react-native';
import { detectLang, type I18n, type Lang, makeI18n, parseLang } from '../lib/i18n';

const KEY = 'lang.v1';

function systemLang(): Lang {
  // iOS 上 Intl 给的是应用本地化语言,系统首选语言要从 AppleLanguages 读
  const locale =
    Platform.OS === 'ios'
      ? (Settings.get('AppleLanguages') as string[] | undefined)?.[0]
      : I18nManager.getConstants().localeIdentifier;
  return detectLang(locale ?? Intl.DateTimeFormat().resolvedOptions().locale);
}

const Context = createContext<(I18n & { setLang: (lang: Lang) => void }) | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(systemLang);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        const l = parseLang(saved);
        if (l) set(l);
      })
      .catch(() => {});
  }, []);
  const value = useMemo(
    () => ({
      ...makeI18n(lang),
      setLang: (next: Lang) => {
        set(next);
        AsyncStorage.setItem(KEY, next).catch(() => {});
      },
    }),
    [lang],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useI18n = () => useContext(Context)!;
