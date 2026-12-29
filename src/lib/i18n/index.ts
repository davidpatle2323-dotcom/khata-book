import { en, type Dictionary } from "./en";
import { hi } from "./hi";

export type AppLanguage = "EN" | "HI";

const DICTIONARIES: Record<AppLanguage, Dictionary> = {
  EN: en,
  HI: hi,
};

export function getDictionary(language: AppLanguage): Dictionary {
  return DICTIONARIES[language] ?? en;
}
