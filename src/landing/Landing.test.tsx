import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import { SIGNED_IN } from '../data/deviceKeys';
import { CREATURE_CARDS, DEMO_HEROES, FIGHT, SHEET_ROWS, nextTurn } from './demoData';
import { Landing } from './Landing';

const part = (name: string) => within(screen.getByRole('region', { name }));

describe('landing (0.10, spec/landing.md)', () => {
  it('index.html looks for the same marker of a signed-in device', () => {
    expect(indexHtml).toContain(`localStorage.getItem('${SIGNED_IN}')`);
  });

  it('LP-01: every «Увійти» is a plain link to the sign-in screen', () => {
    render(<Landing />);
    const links = screen.getAllByRole('link', { name: 'Увійти' });
    expect(links).toHaveLength(3);
    for (const link of links) expect(link).toHaveAttribute('href', '/login');
  });

  it('the numbers of the demos come from the approved data', () => {
    expect(DEMO_HEROES.map((h) => [h.firstName, h.hpMax, h.tiles.map((x) => x.value).join(' ')])).toEqual([
      ['Ратибор', 44, '19 +1 15 6 м'],
      ['Дорнар', 43, '18 0 14 5 м'],
      ['Аелірія', 27, '13 +3 14 6 м'],
      ['Мірко', 38, '15 +4 15 5 м'],
    ]);
    expect(DEMO_HEROES[2]!.blocks).toEqual([
      {
        title: 'Закляття · 14',
        rows: [
          { name: 'Вогняний заряд', value: 'заговір' },
          { name: 'Щит', value: '1 рівень' },
          { name: 'Туманний крок', value: '2 рівень' },
          { name: 'Вогняна куля', value: '3 рівень' },
        ],
      },
      {
        title: 'Комірки',
        rows: [
          { name: '1 рівень', value: '4 / 4' },
          { name: '2 рівень', value: '3 / 3' },
          { name: '3 рівень', value: '2 / 2' },
        ],
      },
    ]);
    expect(DEMO_HEROES[3]!.blocks[1]!.rows).toEqual([
      { name: '◆ Скритність', value: '+10' },
      { name: '● Спритність рук', value: '+7' },
      { name: '● Уважність', value: '+5' },
    ]);
    expect(SHEET_ROWS.weapons).toEqual([
      { name: 'Короткий лук', value: '+7 · 1к6+4' },
      { name: 'Кинджал', value: '+7 · 1к4+4' },
    ]);
    const goblin = CREATURE_CARDS['srd-goblin']!;
    expect(goblin).toMatchObject({ name: 'Гоблін', about: 'маленький гуманоїд · КЗ 15 · ХП 7 · 6 м' });
    expect(goblin.abilities.map((a) => a.value)).toEqual(['−1', '+2', '0', '0', '−1', '−1']);
  });

  it('«Оберіть героя»: the choice, ХП inside 0…max, the link carries the hero', async () => {
    render(<Landing />);
    const p = part('Оберіть героя');
    expect(p.getByRole('button', { name: 'Боєць' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(p.getByRole('button', { name: 'Плюс 1 ХП' }));
    expect(p.getByText('44', { exact: true })).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Чарівниця' }));
    expect(p.getByRole('heading', { name: "Аелірія Зоряне Полум'я" })).toBeInTheDocument();
    expect(p.getByRole('link', { name: 'Увійти й узяти: Аелірія' })).toHaveAttribute('href', '/login?hero=aeliria');
    await userEvent.click(p.getByRole('button', { name: 'Мінус 1 ХП' }));
    expect(p.getByText('26', { exact: true })).toBeInTheDocument();
  });

  it('«Лишіть те, чим граєте»: remove, add, move up, count; empty', async () => {
    render(<Landing />);
    const p = part('Лишіть те, чим граєте');
    const blocks = () => p.queryAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(blocks()).toEqual(['Закляття', 'Зброя', 'Запаси']);
    await userEvent.click(p.getByRole('button', { name: 'Запаси: вище' }));
    expect(blocks()).toEqual(['Закляття', 'Запаси', 'Зброя']);
    expect(p.getByText('Запаси: місце 2 з 3')).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Стріли: менше' }));
    expect(p.getByText('19')).toBeInTheDocument();
    for (const name of ['Закляття', 'Зброя', 'Ресурс ±']) await userEvent.click(p.getByRole('button', { name }));
    expect(p.getByText('Порожньо. Додайте блок кнопкою вище.')).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Текст' }));
    expect(blocks()).toEqual(['Нотатки']);
    expect(p.getByRole('button', { name: 'Нотатки: вище' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('LP-17: 0 ХП is skipped, the round grows after the last one', async () => {
    render(<Landing />);
    const p = part('Скільки залишилося ХП?');
    for (let i = 0; i < 7; i++) await userEvent.click(p.getByRole('button', { name: 'Гоблін 1: мінус 1 ХП' }));
    expect(p.getByText('0 / 7')).toBeInTheDocument();
    expect(p.getByText('Гоблін 1 упав. Черга його пропустить.')).toBeInTheDocument();
    expect(p.getByRole('button', { name: 'Гоблін 1: мінус 1 ХП' })).toBeDisabled();
    const next = p.getByRole('button', { name: 'Наступний хід' });
    await userEvent.click(next);
    expect(p.getByText('Хід: Аелірія.')).toBeInTheDocument();
    for (let i = 0; i < 3; i++) await userEvent.click(next);
    expect(p.getByText('Хід: Ратибор.')).toBeInTheDocument();
    expect(p.getByRole('heading', { name: 'Раунд 1' })).toBeInTheDocument();
    await userEvent.click(next);
    expect(p.getByRole('heading', { name: 'Раунд 2' })).toBeInTheDocument();
    expect(p.getAllByRole('listitem')[0]).toHaveTextContent('Мірко · хід');
  });

  it('nextTurn: nobody else stands: the same one goes again', () => {
    const fighters = FIGHT.map((f, i) => ({ ...f, hp: i === 2 ? f.hp : 0 }));
    expect(nextTurn({ fighters, turn: 2, round: 1 })).toMatchObject({ turn: 2, round: 2 });
  });

  it('«А як він виглядає?»: the card reaches the player without the note of the master', async () => {
    render(<Landing />);
    const player = within(part('А як він виглядає?').getByRole('region', { name: 'У гравця' }));
    expect(player.getByText('Майстер ще нічого не показав')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Показати гравцям' }));
    expect(player.getByRole('heading', { name: 'Гоблін' })).toBeInTheDocument();
    expect(player.queryByText(/Нотатка майстра/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Сховати від усіх' }));
    expect(player.getByText('Майстер ще нічого не показав')).toBeInTheDocument();
  });

  it('SL-01, SL-02: «Комірки»: spend, bring back, the limits', async () => {
    render(<Landing />);
    const p = part('Ще одну вогняну кулю?');
    const spend = p.getByRole('button', { name: '3 рівень: витратити комірку' });
    expect(p.getByRole('img', { name: '3 рівень: доступно 1 з 2' })).toHaveTextContent('1/2');
    await userEvent.click(spend);
    expect(p.getByText('3 рівень: комірок більше немає.')).toBeInTheDocument();
    expect(spend).toBeDisabled();
    const back = p.getByRole('button', { name: '3 рівень: повернути комірку' });
    await userEvent.click(back);
    expect(p.getByText('3 рівень: лишилося 1 з 2.')).toBeInTheDocument();
    await userEvent.click(back);
    expect(back).toBeDisabled();
    expect(p.getByRole('button', { name: '1 рівень: повернути комірку' })).toBeDisabled();
  });

  const names = () =>
    within(part('Як звали того корчмаря?').getByRole('list', { name: 'Нотатки' }))
      .getAllByRole('button', { name: /^Дії: / })
      .map((b) => b.getAttribute('aria-label')!.slice(5));

  it('NT-01, NT-02: a new note is in the list from its first character, saved by itself', async () => {
    render(<Landing />);
    const p = part('Як звали того корчмаря?');
    expect(names()).toEqual(['Імена', 'Сесія 7', 'Таємниця старости', 'Сесія 6']);
    await userEvent.click(p.getByRole('button', { name: 'Нотатка' }));
    expect(names()).toHaveLength(4);
    expect(p.getByLabelText('НАЗВА')).not.toHaveFocus();
    await userEvent.type(p.getByLabelText('НАЗВА'), 'Сесія 8');
    expect(names()).toEqual(['Імена', 'Сесія 8', 'Сесія 7', 'Таємниця старости', 'Сесія 6']);
    expect(p.getByText('Зберігаємо…')).toBeInTheDocument();
    expect(await p.findByText('Збережено', {}, { timeout: 2000 })).toBeInTheDocument();
  });

  it('NT-03, NT-04: search by name, pin, remove and undo', async () => {
    render(<Landing />);
    const p = part('Як звали того корчмаря?');
    const search = p.getByRole('textbox', { name: 'Пошук за назвою' });
    await userEvent.type(search, ' СЕСІЯ ');
    expect(names()).toEqual(['Сесія 7', 'Сесія 6']);
    await userEvent.clear(search);
    await userEvent.type(search, 'дракон');
    expect(p.getByText(/^Нічого не знайдено/)).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.click(p.getByRole('button', { name: 'Дії: Сесія 6' }));
    await userEvent.click(p.getByRole('button', { name: 'Закріпити' }));
    expect(names()).toEqual(['Імена', 'Сесія 6', 'Сесія 7', 'Таємниця старости']);
    await userEvent.click(p.getByRole('button', { name: 'Дії: Імена' }));
    await userEvent.click(p.getByRole('button', { name: 'Видалити' }));
    expect(names()).not.toContain('Імена');
    expect(p.getByText('Виберіть нотатку зі списку')).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Повернути' }));
    expect(names()[0]).toBe('Імена');
  });

  it('SP-01, SP-02, SP-03: «Закляття»: the description, an empty name, a new spell in its group', async () => {
    render(<Landing />);
    const p = within(part('Ще одну вогняну кулю?').getByRole('region', { name: 'Закляття' }));
    const fireball = p.getByRole('button', { name: 'Вогняна куля' });
    await userEvent.click(fireball);
    expect(fireball).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(p.getByRole('button', { name: 'Додати закляття' }));
    await userEvent.type(p.getByLabelText('Опис'), 'Гріє чай.');
    await userEvent.click(p.getByRole('button', { name: 'Зберегти' }));
    expect(p.getByRole('alert')).toHaveTextContent('Введіть назву закляття');
    expect(p.getByLabelText('Опис')).toHaveValue('Гріє чай.');
    await userEvent.type(p.getByLabelText('Назва'), ' Гарячий чай ');
    await userEvent.selectOptions(p.getByLabelText('Рівень'), 'Заговір');
    await userEvent.click(p.getByRole('button', { name: 'Зберегти' }));
    expect(p.getByRole('heading', { name: 'Закляття · 5' })).toBeInTheDocument();
    expect(p.getAllByRole('button').map((b) => b.textContent!.slice(0, -1)).slice(0, 2)).toEqual(['Вогняний заряд', 'Гарячий чай']);
    expect(p.getByText('Гріє чай.')).toBeInTheDocument();
    expect(p.getByRole('button', { name: 'Додати закляття' })).toHaveFocus();
  });

  it('BS-01, BS-02: the bestiary: filter, search, another card shown to the players', async () => {
    render(<Landing />);
    const p = part('А як він виглядає?');
    const list = () => within(p.getByRole('list', { name: 'Істоти' })).queryAllByRole('button').map((b) => b.firstChild!.textContent);
    expect(list()).toEqual(['Вовк', 'Гоблін', 'Зомбі', 'Скелет']);
    await userEvent.click(p.getByRole('button', { name: '1/4' }));
    expect(list()).toHaveLength(10);
    await userEvent.type(p.getByRole('textbox', { name: 'Пошук за назвою' }), 'трол');
    expect(list()).toEqual(['Троль']);
    await userEvent.click(p.getByRole('button', { name: 'Показати гравцям' }));
    await userEvent.click(p.getByRole('button', { name: /^Троль/ }));
    expect(p.getByRole('button', { name: 'Показати гравцям' })).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Показати гравцям' }));
    const player = within(p.getByRole('region', { name: 'У гравця' }));
    expect(player.getByRole('heading')).toHaveTextContent('Троль');
    expect(player.getByText('Гоблін')).toBeInTheDocument();
    await userEvent.type(p.getByRole('textbox', { name: 'Пошук за назвою' }), 'ейбус');
    expect(p.getByText('Нічого не знайдено')).toBeInTheDocument();
  });
});
