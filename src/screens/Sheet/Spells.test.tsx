// «Закляття» block, card and form (0.7, spec/spells.md, decisions 234, 235, 237).
// Test-case format: ID / preconditions / steps / expected.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlockRef } from '../../domain/blocks';
import { EXAMPLE_SPELLS } from '../../domain/exampleSpells';
import { newPublicSheet } from '../../domain/sheet';
import { spellData, type Spell } from '../../domain/spells';
import type { Block, PublicSheet } from '../../domain/types';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setViewport, signedIn } from '../../test/session';
import { many, spell, spellsBlock } from '../../test/spells';

const character = {
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Нір',
  className: '',
  level: 1,
  race: '',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
};
const ref: BlockRef = { sheet: 'public', tabId: 'spells', blockId: 'b1' };

function sheet(items: Record<string, unknown> = {}, edit: (s: PublicSheet) => void = () => {}) {
  const s = newPublicSheet(() => 'x');
  s.tabs.spells!.blocks = { b1: spellsBlock(items) };
  edit(s);
  return s;
}
const itemsIn = (pub: PublicSheet, r: BlockRef) => pub.tabs[r.tabId]!.blocks[r.blockId]!.data.items as Record<string, unknown>;

/** The fake writes change the sheet at once, as the offline cache does. */
function writesLand() {
  const change = (edit: (pub: PublicSheet) => void) => {
    const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
    edit(pub);
    show(pub);
  };
  vi.mocked(actions.addSpells).mockImplementation(async (_c, r: BlockRef, list: Spell[]) =>
    change((pub) => list.forEach((s) => (itemsIn(pub, r)[s.id] = spellData(s)))),
  );
  vi.mocked(actions.changeSpell).mockImplementation(async (_c, r: BlockRef, id: string, changes: object) =>
    change((pub) => (itemsIn(pub, r)[id] = { ...(itemsIn(pub, r)[id] as object), ...changes })),
  );
  vi.mocked(actions.deleteSpell).mockImplementation(async (_c, r: BlockRef, id: string) => change((pub) => delete itemsIn(pub, r)[id]));
}
/** A snapshot from the server (another device). */
const show = (pub: PublicSheet) => {
  data.publicSheets.c1 = ready(pub);
  act(() => push());
};

async function open(pub = sheet(), { mode = 'build', width = 390 }: { mode?: 'build' | 'play'; width?: number } = {}) {
  setViewport(width);
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  writesLand();
  const r = renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
  await userEvent.click(screen.getByRole('tab', { name: 'Закляття' }));
  return r;
}

const block = (name = 'Закляття') => screen.getByRole('region', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => userEvent.click(button(name));
const field = (name: string | RegExp) => screen.getByRole('textbox', { name });
const form = () => screen.queryByRole('form', { name: /закляття$/ });
/** Paste: typing 1500 characters is slow and passes through the same limit. */
const paste = async (el: HTMLElement, text: string) => {
  await userEvent.clear(el);
  await userEvent.click(el);
  await userEvent.paste(text);
};

beforeEach(() => localStorage.clear());

describe('the block', () => {
  it('SP-01 / new character / «Збірка», «Гра» / two buttons with the caption; «Гра» leads to «Збірка»', async () => {
    await open(sheet(), { mode: 'play' });
    expect(block()).toHaveTextContent('Заклять ще немає');
    expect(within(block()).queryByRole('button', { name: 'Додати закляття' })).toBeNull();
    await userEvent.click(within(block()).getByRole('button', { name: 'Перейти в «Збірку»' }));
    expect(block()).toHaveTextContent('Додайте закляття, які знає персонаж');
    expect(button('Додати закляття')).toBeEnabled();
    expect(button('Додати приклади')).toHaveAccessibleDescription("П'ять заклять з D&D 5e для знайомства");
  });

  it('SP-02 / an old sheet / palette «Закляття» in «Нотатки» / the block is added there and works', async () => {
    await open(sheet({}, (s) => delete s.tabs.spells!.blocks.b1));
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    await click('Додати блок «Закляття»');
    expect(actions.addBlock).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ sheet: 'public', tabId: 'notes' }),
      expect.anything(),
      expect.objectContaining({ type: 'spells', title: 'Закляття', mode: 'static', data: { items: {} } }),
    );
  });

  it('SP-03 / empty / «Додати приклади»; delete all / one write of five fixed ids, the button goes and comes back', async () => {
    await open();
    await click('Додати приклади');
    expect(actions.addSpells).toHaveBeenCalledTimes(1);
    expect(actions.addSpells).toHaveBeenCalledWith('c1', ref, EXAMPLE_SPELLS);
    expect(within(block()).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Додати приклади' })).toBeNull();
    expect(screen.getByText('Закляття · 5')).toBeInTheDocument();
    for (const s of EXAMPLE_SPELLS) {
      await click(new RegExp(`^${s.name}(,|$)`));
      await click('Видалити');
    }
    expect(button('Додати приклади')).toBeEnabled();
  });

  it('SP-06, SP-07 / levels and marks / look, screen reader / groups in order; marks seen and read; the legend only with marks', async () => {
    const first = await open(
      sheet({
        a: spell('Щит', { level: 1 }),
        b: spell('Виявлення', { level: 1, concentration: true, ritual: true }),
        c: spell('Вогник', { level: 0 }),
        d: spell('Щось'),
      }),
    );
    expect(within(block()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Заговори', '1 рівень', 'Рівень не вказано']);
    const row = button('Виявлення, концентрація, ритуал');
    expect(row).toHaveTextContent('ВиявленняКР');
    expect(button('Щит')).toHaveTextContent(/^Щит$/);
    expect(within(block()).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Вогник', 'ВиявленняКР', 'Щит', 'Щось']);
    expect(screen.getByText('К — концентрація · Р — ритуал')).toBeInTheDocument();
    first.unmount();
    await open(sheet({ a: spell('Щит') }));
    expect(screen.queryByText('К — концентрація · Р — ритуал')).toBeNull();
  });

  it('SP-21 / 10 and 11 spells / the head, ˅ / «· 10» without ˅; 11 collapse and stay so after reopening', async () => {
    const first = await open(sheet(many(10)), { mode: 'play' });
    expect(screen.getByText('Закляття · 10')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Згорнути/ })).toBeNull();
    first.unmount();
    const second = await open(sheet(many(11)), { mode: 'play' });
    await click(/^Згорнути/);
    expect(screen.getByText('Закляття · 11')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Закляття 1' })).toBeNull();
    second.unmount();
    await open(sheet(many(11)), { mode: 'play' });
    expect(screen.queryByRole('button', { name: 'Закляття 1' })).toBeNull();
    await click(/^Розгорнути/);
    expect(button('Закляття 1')).toBeInTheDocument();
  });

  it('SP-22 / 60 and 40 spells in two blocks / look at both / «Додати закляття» off in both with the reason', async () => {
    await open(sheet(many(60), (s) => (s.tabs.spells!.blocks.b2 = spellsBlock(many(40, 'q'), { title: 'Книга', order: 1 }))));
    const adds = screen.getAllByRole('button', { name: 'Додати закляття' });
    expect(adds).toHaveLength(2);
    for (const b of adds) {
      expect(b).toBeDisabled();
      expect(b).toHaveAccessibleDescription('Не більше 100 заклять');
    }
    expect(screen.getAllByText('Не більше 100 заклять')).toHaveLength(2);
  });

  it('SP-24 / 96 spells and an empty block / look at the empty one / examples off with the reason, adding works', async () => {
    await open(sheet(many(96), (s) => (s.tabs.spells!.blocks.b2 = spellsBlock({}, { title: 'Книга', order: 1 }))));
    const empty = within(block('Книга'));
    expect(empty.getByRole('button', { name: 'Додати приклади' })).toBeDisabled();
    expect(empty.getByRole('button', { name: 'Додати приклади' })).toHaveAccessibleDescription('Не більше 100 заклять');
    await userEvent.click(empty.getByRole('button', { name: 'Додати закляття' }));
    await userEvent.type(field(/Назва/), 'Щит{Enter}');
    expect(actions.addSpells).toHaveBeenCalledWith('c1', { ...ref, blockId: 'b2' }, [expect.objectContaining({ name: 'Щит' })]);
  });

  it('⚙ of the block / open / no «Режим», «Видно майстру» works', async () => {
    await open();
    await click('Налаштування блока «Закляття»');
    const d = screen.getByRole('dialog');
    expect(within(d).queryByText('Режим')).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: 'Ні' }));
    expect(actions.moveBlock).toHaveBeenCalled();
  });
});

describe('the card', () => {
  const full = spell('Виявлення магії', {
    level: 1,
    school: 'divination',
    castingTime: '1 вчинок',
    range: 'на себе',
    components: { v: true, s: true, m: true },
    material: "пір'їна",
    duration: 'до 10 хвилин',
    concentration: true,
    ritual: true,
    description: 'Перший рядок.\nДругий рядок.',
    higherLevels: 'Довше.',
  });

  it('SP-10 / «Гра» / open / everything filled is shown, no buttons that change', async () => {
    await open(sheet({ a: full }), { mode: 'play' });
    await click(/^Виявлення магії/);
    const d = screen.getByRole('dialog', { name: 'Виявлення магії' });
    expect(d).toHaveTextContent('1 рівень · Віщування');
    for (const x of ['Концентрація', 'Ритуал', 'Час виконання1 вчинок', 'Дистанціяна себе', "КомпонентиС, Т, М (пір'їна)", 'Тривалістьдо 10 хвилин', 'На вищих рівняхДовше.'])
      expect(d).toHaveTextContent(x);
    expect(within(d).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Закрити']);
    await userEvent.keyboard('{Escape}');
    expect(button(/^Виявлення магії/)).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Додати закляття' })).toBeNull();
  });

  it('SP-04 / only a name / open / «Рівень не вказано», «Заповнено лише назву.», no empty fields', async () => {
    await open(sheet({ a: spell('Щит') }));
    await click('Щит');
    const d = screen.getByRole('dialog', { name: 'Щит' });
    expect(d).toHaveTextContent('Рівень не вказано');
    expect(d).toHaveTextContent('Заповнено лише назву.');
    expect(within(d).queryAllByRole('term')).toEqual([]);
    expect(within(d).queryByText('На вищих рівнях')).toBeNull();
  });

  it('SP-11 / delete A, change B / «Повернути» / A is back, B stays changed', async () => {
    await open(sheet({ a: spell('Аура', { level: 1 }), b: spell('Буря', { level: 3 }) }));
    await click('Аура');
    await click('Видалити');
    expect(actions.deleteSpell).toHaveBeenCalledWith('c1', ref, 'a');
    expect(screen.getByText('«Аура» видалено')).toBeInTheDocument();
    // Changed on another device while the strip is shown.
    show(sheet({ b: spell('Буря', { level: 3, range: '24 м' }) }));
    await click('Повернути');
    expect(actions.addSpells).toHaveBeenCalledWith('c1', ref, [{ id: 'a', ...spell('Аура', { level: 1 }) }]);
    await click('Буря');
    expect(screen.getByRole('dialog')).toHaveTextContent('24 м');
  });

  it('the card is open / the spell is deleted on another device / the card closes', async () => {
    await open(sheet({ a: spell('Аура'), b: spell('Буря') }));
    await click('Аура');
    show(sheet({ b: spell('Буря') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the form', () => {
  it('SP-04, SP-05 / empty name; then a name only / «Зберегти» / the error, the other fields keep the text; one spell, focus back', async () => {
    await open();
    await click('Додати закляття');
    // 240: no cursor in a field by itself.
    expect(screen.getByRole('heading', { name: 'Нове закляття' })).toHaveFocus();
    await userEvent.type(field('Дистанція'), '24 м');
    await userEvent.type(field(/Назва/), '  ');
    await click('Зберегти');
    expect(field(/Назва/)).toHaveAccessibleDescription('Введіть назву закляття');
    expect(field(/Назва/)).toHaveFocus();
    expect(field('Дистанція')).toHaveValue('24 м');
    expect(actions.addSpells).not.toHaveBeenCalled();
    await userEvent.clear(field('Дистанція'));
    await userEvent.type(field(/Назва/), 'Щит ');
    await userEvent.dblClick(button('Зберегти'));
    expect(actions.addSpells).toHaveBeenCalledTimes(1);
    expect(actions.addSpells).toHaveBeenCalledWith('c1', ref, [{ id: expect.stringMatching(/^s[0-9a-f]{18}$/), ...spell('Щит') }]);
    expect(form()).toBeNull();
    expect(screen.getByRole('heading', { name: 'Рівень не вказано' })).toBeInTheDocument();
    expect(button('Додати закляття')).toHaveFocus();
  });

  it('every field / fill in, «Зберегти» / written as in the data; «Матеріал» only with «М»', async () => {
    await open();
    await click('Додати закляття');
    await userEvent.type(field(/Назва/), 'Коло');
    expect(screen.getByRole('combobox', { name: 'Рівень' })).toHaveDisplayValue('Не вказано');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Рівень' }), 'Заговір');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Школа' }), 'Огородження');
    await userEvent.type(field('Час виконання'), '1 вчинок');
    await userEvent.type(field('Тривалість'), 'Миттєва');
    expect(screen.queryByRole('textbox', { name: 'Матеріал' })).toBeNull();
    for (const x of ['С словесний', 'М матеріальний', 'Концентрація']) await click(x);
    expect(button('М матеріальний')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.type(field('Матеріал'), 'крейда');
    await userEvent.type(field('Опис'), 'Рядок{Enter}другий');
    await userEvent.type(field('На вищих рівнях'), 'Більше');
    await click('Зберегти');
    expect(actions.addSpells).toHaveBeenCalledWith('c1', ref, [
      expect.objectContaining(
        spell('Коло', {
          level: 0,
          school: 'abjuration',
          castingTime: '1 вчинок',
          duration: 'Миттєва',
          components: { v: true, s: false, m: true },
          material: 'крейда',
          concentration: true,
          description: 'Рядок\nдругий',
          higherLevels: 'Більше',
        }),
      ),
    ]);
  });

  it('SP-08 / every text / type and paste one more / the extra character is not entered, the counters', async () => {
    await open();
    await click('Додати закляття');
    await click('М матеріальний');
    const limits: [string | RegExp, number][] = [
      [/Назва/, 60],
      ['Час виконання', 100],
      ['Дистанція', 60],
      ['Матеріал', 200],
      ['Тривалість', 60],
      ['Опис', 1500],
      ['На вищих рівнях', 500],
    ];
    for (const [name, max] of limits) {
      await paste(field(name), 'щ'.repeat(max + 7));
      expect(field(name)).toHaveValue('щ'.repeat(max));
      await userEvent.type(field(name), 'я');
      expect(field(name)).toHaveValue('щ'.repeat(max));
      expect(screen.getAllByText(`${max} / ${max}`).length).toBeGreaterThan(0);
    }
    await paste(field(/Назва/), 'щ'.repeat(49));
    expect(screen.queryByText('49 / 60')).toBeNull();
    await paste(field('Опис'), 'щ'.repeat(1350));
    expect(screen.getByText('1350 / 1500')).toBeInTheDocument();
  });

  it('SP-08 / the 100th spell came from another device while the form was open / «Зберегти» / not added, the reason; the text stays', async () => {
    await open(sheet(many(99)));
    await click('Додати закляття');
    await userEvent.type(field(/Назва/), 'Щит');
    show(sheet(many(100)));
    await click('Зберегти');
    expect(actions.addSpells).not.toHaveBeenCalled();
    expect(within(form()!).getByRole('alert')).toHaveTextContent('Не більше 100 заклять');
    expect(field(/Назва/)).toHaveValue('Щит');
  });

  it('«Змінити» / change one field; nothing / only this field is written; no write', async () => {
    await open(sheet({ a: spell('Аура', { level: 1, range: '9 м' }) }));
    await click('Аура');
    await click('Змінити');
    expect(screen.getByRole('heading', { name: 'Змінити закляття' })).toBeInTheDocument();
    expect(field(/Назва/)).toHaveValue('Аура');
    await click('Зберегти');
    expect(actions.changeSpell).not.toHaveBeenCalled();
    expect(button('Аура')).toHaveFocus();
    await click('Аура');
    await click('Змінити');
    await paste(field('Дистанція'), '18 м');
    // The name is changed on another device meanwhile: it is not written back.
    show(sheet({ a: spell('Сяйво', { level: 1, range: '9 м' }) }));
    expect(field(/Назва/)).toHaveValue('Аура');
    await click('Зберегти');
    expect(actions.changeSpell).toHaveBeenCalledWith('c1', ref, 'a', { range: '18 м' });
    expect(button('Сяйво')).toBeInTheDocument();
  });

  it('SP-14 / the form is open / the spell is deleted on another device, «Зберегти» / the message, nothing written', async () => {
    await open(sheet({ a: spell('Аура') }));
    await click('Аура');
    await click('Змінити');
    await paste(field('Дистанція'), '18 м');
    show(sheet());
    await click('Зберегти');
    const d = screen.getByRole('alertdialog', { name: 'Цього закляття вже немає' });
    expect(d).toHaveTextContent('Його видалено на іншому пристрої, тож зміни не збережено.');
    await userEvent.click(within(d).getByRole('button', { name: 'Гаразд' }));
    expect(form()).toBeNull();
    expect(actions.changeSpell).not.toHaveBeenCalled();
    expect(actions.addSpells).not.toHaveBeenCalled();
  });

  it('a new spell / the block is moved, then deleted on another device / written to its new place; a message', async () => {
    await open();
    await click('Додати закляття');
    await userEvent.type(field(/Назва/), 'Щит');
    const moved = sheet({}, (s) => {
      s.tabs.notes!.blocks.b1 = s.tabs.spells!.blocks.b1 as Block;
      delete s.tabs.spells!.blocks.b1;
    });
    show(moved);
    await click('Зберегти');
    expect(actions.addSpells).toHaveBeenCalledWith('c1', { ...ref, tabId: 'notes' }, [expect.objectContaining({ name: 'Щит' })]);

    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    await click('Додати закляття');
    await userEvent.type(field(/Назва/), 'Аура');
    show(sheet({}, (s) => delete s.tabs.spells!.blocks.b1));
    await click('Зберегти');
    expect(screen.getByRole('alertdialog', { name: 'Цього блока вже немає' })).toBeInTheDocument();
    expect(actions.addSpells).toHaveBeenCalledTimes(1);
  });

  it('SP-23 / unchanged; changed / ✕, «Лишитися», «Вийти» / closes at once; the question, the text kept, nothing written', async () => {
    await open();
    await click('Додати закляття');
    await click('Закрити');
    expect(form()).toBeNull();
    await click('Додати закляття');
    await userEvent.type(field(/Назва/), 'Щит');
    await click('Закрити');
    const d = screen.getByRole('dialog', { name: 'Вийти без збереження?' });
    expect(d).toHaveTextContent('Введене зникне.');
    await click('Лишитися');
    expect(field(/Назва/)).toHaveValue('Щит');
    await click('Закрити');
    await click('Вийти');
    expect(form()).toBeNull();
    expect(actions.addSpells).not.toHaveBeenCalled();
    expect(button('Додати закляття')).toHaveFocus();
  });
});
