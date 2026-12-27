import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { Indexed, Library } from '../domain/spriteLibrary';
import { ReviewBar, SpriteReview, useSpriteReview } from './SpriteReview';

vi.mock('../i18n/useT', () => ({ useT: () => (key: string) => key }));
vi.mock('./CatalogAtlas', () => ({ CatalogDialog: ({ children }: { children: React.ReactNode }) => <dialog>{children}</dialog> }));

const rows = ['Pine', 'Oak'].map((name, page): Indexed => ({
  name, section: 'plants', kind: 'Trees', source: 'vale', area: 512, size: '17–32', tags: [], flags: [], text: name,
  e: { id: name, name, shelf: 'vale', category: 'trees', mat: 'wood', page, rect: [0, 0, 16, 32], pivot: [8, 31], cost: {} },
}));
const catalog = { pages: { vale: ['p.png', 'o.png'] }, normals: { vale: [undefined, 'o-n.png'] } } as Library;

function Preview({ start }: { start: number }) {
  const state = useSpriteReview(rows, rows);
  const review = { ...state, ready: true, marks: new Map([['Oak', { status: 'fix' as const, note: 'Remove black edge' }]]) };
  return <>
    <ReviewBar review={review} />
    <SpriteReview review={review} session={{ queue: rows, start }} catalog={catalog} />
  </>;
}

it('renders the selected frame at its native size with its rating, note and available map controls', () => {
  const oak = renderToStaticMarkup(<Preview start={1} />);
  expect(oak).toContain('2/2 · Oak');
  expect(oak).toContain('width="16" height="32"');
  expect(oak).toContain('Remove black edge');
  expect(oak).toContain('ctNormal');
  expect(oak).toContain('crStart · 2');
  expect(oak).toContain('aria-pressed="true">2 · crFix');
  const pine = renderToStaticMarkup(<Preview start={0} />);
  expect(pine).toContain('1/2 · Pine');
  expect(pine).not.toContain('ctNormal');
  expect(pine).not.toContain('Remove black edge');
});
