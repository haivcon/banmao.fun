import words from "./words.json";
const table: Record<string, string[]> = words;
export function translator(lang: string) {
    return (vi: string, en: string) =>
        lang === "vi" ? vi : (table[en]?.[["zh", "ko", "ru", "id"].indexOf(lang)] ?? en);
}
