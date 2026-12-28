/**
 * Translation contract: every non-English locale is checked against English, key by key.
 * - no stray keys (a key English doesn't have is a typo or a leftover),
 * - identical {{interpolation}} variables per key,
 * - complete plural sets for the locale's CLDR categories (+ `_zero` where English has one),
 * - coverage: 100% for the namespaces listed in FULLY_TRANSLATED, reported for the rest.
 */
import { NAMESPACES, resources, type Namespace } from './index';

type Locale = keyof typeof resources;
type Flat = Map<string, string>;

/** Namespaces that must be fully translated per locale. The rest fall back to English key by key. */
const FULLY_TRANSLATED: Record<Exclude<Locale, 'en'>, readonly Namespace[]> = {
  hi: ['common', 'onboarding', 'auth', 'driver', 'station', 'account'],
};

/** Values that are legitimately the same in every language (brands, licences, formats, codes). */
const SAME_AS_ENGLISH_OK = new Set<string>([
  'explore.attribution',
  'about.openSource.maplibre.title',
  'about.openSource.openfreemap.title',
  'about.openSource.osm.title',
  'about.openSource.expo.title',
  'about.openSource.mdi.title',
  'wallet.methodHint.CARD',
]);

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function flatten(value: unknown, prefix = '', out: Flat = new Map()): Flat {
  if (typeof value === 'string') {
    out.set(prefix, value);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => flatten(v, prefix ? `${prefix}.${i}` : String(i), out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    // Numbers/booleans/null are not valid translations; record them so the shape check fails loudly.
    out.set(prefix, `<<non-string ${String(value)}>>`);
  }
  return out;
}

function variables(text: string): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(/\{\{\s*([^},\s]+)[^}]*\}\}/g)) names.add(m[1]!);
  for (const m of text.matchAll(/\$t\(([^)]+)\)/g)) names.add(`$t(${m[1]!.trim()})`);
  return [...names].sort();
}

const pluralBase = (key: string) => key.replace(PLURAL_SUFFIX, '');
const pluralCategories = (locale: string) => new Intl.PluralRules(locale).resolvedOptions().pluralCategories as string[];

function analyse(locale: Exclude<Locale, 'en'>, ns: Namespace) {
  const en = flatten(resources.en[ns]);
  const tr = flatten(resources[locale][ns]);
  const enPluralBases = new Set([...en.keys()].filter((k) => PLURAL_SUFFIX.test(k)).map(pluralBase));
  const categories = pluralCategories(locale);

  const stray: string[] = [];
  const variableMismatch: string[] = [];
  for (const [key, text] of tr) {
    const base = pluralBase(key);
    const isPluralForm = PLURAL_SUFFIX.test(key) && enPluralBases.has(base);
    const reference = en.get(key) ?? (isPluralForm ? (en.get(`${base}_other`) ?? en.get(`${base}_one`)) : undefined);
    if (reference === undefined) {
      stray.push(key);
      continue;
    }
    const want = variables(reference);
    const got = variables(text);
    if (want.join('|') !== got.join('|')) variableMismatch.push(`${key}: expected [${want.join(', ')}] got [${got.join(', ')}]`);
  }

  const incompletePlurals: string[] = [];
  for (const base of enPluralBases) {
    const present = [...tr.keys()].some((k) => pluralBase(k) === base && PLURAL_SUFFIX.test(k));
    if (!present) continue; // a wholly missing plural group is a coverage gap, reported below
    const required = [...categories, ...(en.has(`${base}_zero`) ? ['zero'] : [])];
    const missing = required.filter((c) => !tr.has(`${base}_${c}`));
    if (missing.length) incompletePlurals.push(`${base}: missing ${missing.map((c) => `_${c}`).join(', ')}`);
    // Hindi uses `_one` for 0 and 1, so it must show the number rather than hard-code "1".
    const one = tr.get(`${base}_one`);
    if (one !== undefined && variables(en.get(`${base}_other`) ?? '').includes('count') && !variables(one).includes('count')) {
      incompletePlurals.push(`${base}_one: must contain {{count}} (it is also used for 0 in ${locale})`);
    }
  }

  const missing = [...en.keys()].filter((k) => !tr.has(k));
  const untranslated = [...tr.entries()]
    .filter(([k, v]) => en.get(k) === v && !SAME_AS_ENGLISH_OK.has(k))
    // Only flag prose: two or more English words outside {{variables}} (not single tokens like an email placeholder).
    .filter(([, v]) => /\s/.test(v.trim()) && (v.replace(/\{\{[^}]*\}\}/g, '').match(/[A-Za-z]{2,}/g) ?? []).length >= 2)
    .map(([k]) => k);
  const coverage = en.size === 0 ? 1 : (en.size - missing.length) / en.size;
  return { en, stray, variableMismatch, incompletePlurals, missing, untranslated, coverage };
}

const LOCALES = Object.keys(resources).filter((l): l is Exclude<Locale, 'en'> => l !== 'en');

describe.each(LOCALES)('%s translations', (locale) => {
  it('registers every namespace', () => {
    expect(Object.keys(resources[locale]).sort()).toEqual([...NAMESPACES].sort());
  });

  describe.each([...NAMESPACES])('%s', (ns) => {
    const report = analyse(locale, ns);

    it('has no keys that English lacks', () => {
      expect(report.stray).toEqual([]);
    });

    it('keeps every {{variable}} exactly', () => {
      expect(report.variableMismatch).toEqual([]);
    });

    it('has complete plural sets', () => {
      expect(report.incompletePlurals).toEqual([]);
    });

    if (FULLY_TRANSLATED[locale].includes(ns)) {
      it('is 100% translated', () => {
        expect(report.missing).toEqual([]);
        expect(report.coverage).toBe(1);
      });

      it('has no English prose left untranslated', () => {
        expect(report.untranslated).toEqual([]);
      });
    }
  });

  it('reports coverage per namespace', () => {
    const lines = NAMESPACES.map((ns) => {
      const r = analyse(locale, ns);
      return `${ns.padEnd(10)} ${(r.coverage * 100).toFixed(1).padStart(5)}%  (${r.en.size - r.missing.length}/${r.en.size})`;
    });
    // Visible in `jest --verbose` output; translators use it to see what's left.
    console.info(`[i18n] ${locale} coverage\n${lines.join('\n')}`);
    expect(lines).toHaveLength(NAMESPACES.length);
  });
});
