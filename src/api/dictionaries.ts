import http from "./http";

export interface DictionaryItem {
  value: string;
  label: string;
  sort?: number;
  tagType?: string;
  status?: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
type CacheEntry = { items: Promise<DictionaryItem[]>; expiresAt: number };
const dictionaryCache = new Map<string, CacheEntry>();

/** Invalidate one dictionary, or all dictionaries when no code is supplied. */
export function invalidateDictionaryCache(dictCode?: string) {
  if (dictCode === undefined) dictionaryCache.clear();
  else dictionaryCache.delete(dictCode.trim());
}

export function getDictionaries(codes: string[]) {
  return http.get<Record<string, DictionaryItem[]>>("/iqc/dictionaries", { params: { codes: codes.join(",") } }).then((response) => response.data);
}

/** Batch uncached codes while sharing pending requests for overlapping batches. */
export async function getCachedDictionaries(codes: string[]): Promise<Record<string, DictionaryItem[]>> {
  const uniqueCodes = [...new Set(codes.map(code => code.trim()).filter(Boolean))];
  const now = Date.now();
  const missing = uniqueCodes.filter(code => (dictionaryCache.get(code)?.expiresAt ?? 0) <= now);
  if (missing.length) {
    const request = getDictionaries(missing);
    for (const code of missing) {
      const entry: CacheEntry = {
        expiresAt: Infinity,
        items: request.then(groups => {
          entry.expiresAt = Date.now() + CACHE_TTL_MS;
          return groups[code] ?? [];
        }).catch(error => {
          if (dictionaryCache.get(code) === entry) dictionaryCache.delete(code);
          throw error;
        }),
      };
      dictionaryCache.set(code, entry);
    }
  }
  return Object.fromEntries(await Promise.all(uniqueCodes.map(async code =>
    [code, await dictionaryCache.get(code)!.items] as const)));
}

export function dictionaryLabel(items: DictionaryItem[], value?: string) {
  return items.find((item) => item.value === value)?.label || value || "—";
}
