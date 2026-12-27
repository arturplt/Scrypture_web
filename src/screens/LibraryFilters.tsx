import { useMemo } from 'react';
import { defaults, features, scopes, sections, shapes, sizeBands, sorts, type Filters, type Indexed, type Section } from '../domain/spriteLibrary';
import type { Key } from '../i18n';
import { useT } from '../i18n/useT';

export const sectionKey = (s: Section) => ('ctGroup.' + s) as Key;
const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));

export function LibraryFilters({ rows, filters: f, change, reset }: {
  rows: Indexed[]; filters: Filters; change: (filters: Filters) => void; reset: () => void;
}) {
  const t = useT();
  const counts = useMemo(() => {
    const totals = new Map<string, number>([['', rows.length]]);
    for (const { section } of rows) totals.set(section, (totals.get(section) ?? 0) + 1);
    return totals;
  }, [rows]);
  const options = useMemo(() => {
    const group = rows.filter(r => !f.section || r.section === f.section);
    const byKind = group.filter(r => !f.kind || r.kind === f.kind);
    const bySource = byKind.filter(r => !f.source || r.source === f.source);
    return { kinds: unique(group.map(r => r.kind)), sources: unique(byKind.map(r => r.source)), materials: unique(bySource.map(r => r.e.mat)) };
  }, [rows, f.section, f.kind, f.source]);
  const select = (key: keyof Filters, title: Key, values: readonly string[], label = (v: string) => v) =>
    <label>{t(title)}
      <select value={f[key]} onChange={ev => change({ ...f, [key]: ev.target.value,
        ...(key === 'kind' ? { source: '', material: '' } : key === 'source' ? { material: '' } : {}) })}>
        {key !== 'sort' && <option value="">{t('bdAll')}</option>}
        {f[key] && !values.includes(f[key]) && <option value={f[key]}>{label(f[key])}</option>}
        {values.map(v => <option key={v} value={v}>{label(v)}</option>)}
      </select>
    </label>;
  return <>
    <div className="ct-scopes">
      {scopes.map(scope => <button type="button" className="ct-mini" key={scope} aria-pressed={scope === f.scope}
        onClick={() => change({ ...defaults, scope, query: f.query, sort: f.sort })}>{t(scope)}</button>)}
    </div>
    <div className="ct-search">
      <input className="input" type="search" placeholder={t('ctSearch')} aria-label={t('bdSearch')} value={f.query} onChange={ev => change({ ...f, query: ev.target.value })} />
      <button type="button" className="ct-mini" onClick={reset}>{t('ctReset')}</button>
    </div>
    <div className="ct-sections">
      {(['', ...sections] as const).map(section => <button type="button" className="ct-mini" key={section} aria-pressed={section === f.section} disabled={!!section && !counts.has(section)}
        onClick={() => change({ ...f, section, kind: '', source: '', material: '' })}>
        {section ? t(sectionKey(section)) : t('bdAll')} <span className="ct-dim">{counts.get(section) ?? 0}</span>
      </button>)}
    </div>
    <div className="ct-filters">
      {select('kind', 'ctKind', options.kinds)}
      {select('size', 'ctSide', sizeBands, v => v + ' px')}
      {select('shape', 'ctShape', shapes, v => t(v as Key))}
      {select('source', 'ctSource', options.sources)}
      {select('material', 'ctMaterial', options.materials)}
      {select('feature', 'ctFeature', features, v => t(v as Key))}
      {select('sort', 'sort', sorts, v => t(v as Key))}
    </div>
  </>;
}
