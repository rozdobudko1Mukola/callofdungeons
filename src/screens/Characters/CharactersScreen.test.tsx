import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { data, ready } from '../../test/mocks';
import { renderApp, setViewport, signedIn } from '../../test/session';

const character = (over: object) => ({
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Арін',
  className: 'Паладин',
  level: 3,
  race: 'людина',
  summary: {},
  lastChangedAt: null,
  createdAt: new Date('2026-12-16'),
  ...over,
});

describe('17 «Персонажі»', () => {
  it('CHARS-1: cards with class, level, race and campaign; free one dashed with hint', () => {
    data.myCharacters = ready([
      character({ id: 'c1', campaignId: 'k2' }),
      character({ id: 'c3', name: 'Торвін', className: 'Воїн', level: 2, race: 'дварф', createdAt: new Date('2026-12-01') }),
    ]);
    data.campaigns.k2 = ready({ id: 'k2', name: 'Тіні Ейрдейлу', settings: {} });
    renderApp(signedIn(), ['/characters']);
    const arin = screen.getByRole('link', { name: 'Арін, Паладин рів. 3 · людина, Тіні Ейрдейлу' });
    expect(arin).toHaveAttribute('href', '/characters/c1');
    const torvin = screen.getByRole('link', { name: 'Торвін, Воїн рів. 2 · дварф, Без кампанії' });
    expect(torvin.className).toContain('free');
    expect(screen.getByText('Щоб потрапити в кампанію, скажіть майстру код персонажа з меню листа ≡')).toBeInTheDocument();
    expect(within(torvin).getByText('Без кампанії')).toBeInTheDocument();
  });

  it('CHARS-2: without class and race the card still reads well', () => {
    data.myCharacters = ready([character({ className: '', race: '', level: 1 })]);
    renderApp(signedIn(), ['/characters']);
    expect(screen.getByRole('link', { name: 'Арін, рів. 1, Без кампанії' })).toBeInTheDocument();
  });

  it('CHARS-3: empty list: both actions in the empty state', () => {
    data.myCharacters = ready([]);
    renderApp(signedIn(), ['/characters']);
    expect(screen.getByRole('heading', { name: 'Персонажів ще немає' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Створити персонажа' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Відновити з файлу' })).toBeEnabled();
  });

  it('CHARS-4: pinned actions open the form and restore', async () => {
    data.myCharacters = ready([character({})]);
    const { router } = renderApp(signedIn(), ['/characters']);
    await userEvent.click(screen.getByRole('button', { name: 'Відновити з файлу' }));
    expect(router.state.location.pathname).toBe('/characters/restore');
  });

  it('CHARS-5: bottom menu marks the current tab and switches tabs', async () => {
    data.myCharacters = ready([]);
    data.myMemberships = ready([]);
    const { router } = renderApp(signedIn(), ['/characters']);
    const nav = screen.getByRole('navigation', { name: 'Головне меню' });
    expect(within(nav).getByRole('link', { name: 'Персонажі' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(within(nav).getByRole('link', { name: 'Кампанії' }));
    expect(router.state.location.pathname).toBe('/campaigns');
  });
});

describe('0.4 home screen on tablet and desktop (171, 177)', () => {
  const four = () =>
    ready([0, 1, 2, 3].map((i) => character({ id: `c${i}`, name: `Герой ${i}`, createdAt: new Date(2026, 11, 10 - i) })));

  it('HL-03 / desktop / «Персонажі» / grid of cards in the phone order; «Відновити з файлу» then «Створити персонажа» in the header', () => {
    setViewport(1440);
    data.myCharacters = four();
    renderApp(signedIn(), ['/characters']);
    const main = screen.getByRole('main');
    expect(main.className).toContain('grid');
    expect(within(main).getAllByRole('link').map((a) => a.textContent)).toEqual([
      expect.stringContaining('Герой 0'),
      expect.stringContaining('Герой 1'),
      expect.stringContaining('Герой 2'),
      expect.stringContaining('Герой 3'),
    ]);
    const header = screen.getByRole('banner');
    expect(within(header).getAllByRole('button').map((b) => b.textContent)).toEqual(['Відновити з файлу', 'Взяти готового', 'Створити персонажа']);
  });

  it('portrait tablet / «Персонажі» / both buttons bottom right, not in the header', () => {
    setViewport(820);
    data.myCharacters = four();
    renderApp(signedIn(), ['/characters']);
    expect(within(screen.getByRole('banner')).queryByRole('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Створити персонажа' })).toBeInTheDocument();
  });

  it('HL-04 / desktop, no characters / — / empty state with its buttons, none in the header', () => {
    setViewport(1440);
    data.myCharacters = ready([]);
    renderApp(signedIn(), ['/characters']);
    expect(screen.getByRole('heading', { name: 'Персонажів ще немає' })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).queryByRole('button')).toBeNull();
    expect(screen.getByRole('main').className).not.toContain('grid');
  });

  it('HL-08 / phone / — / actions pinned under the list, main action first; not in the header', () => {
    data.myCharacters = four();
    renderApp(signedIn(), ['/characters']);
    expect(within(screen.getByRole('banner')).queryByRole('button')).toBeNull();
    const buttons = screen.getAllByRole('button').filter((b) => /готового|персонажа|файлу/.test(b.textContent ?? ''));
    expect(buttons.map((b) => b.textContent)).toEqual(['Створити персонажа', 'Взяти готового', 'Відновити з файлу']);
  });
});
