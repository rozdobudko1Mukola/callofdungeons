// «Зброя» block, card and form (0.8, spec/weapons.md, decisions 247, 248, 254).
// Test-case format: ID / preconditions / steps / expected.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlockRef } from '../../domain/blocks';
import type { PublicSheet } from '../../domain/types';
import { weaponData, type Weapon } from '../../domain/weapons';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setViewport, signedIn } from '../../test/session';
import { sheetBefore08 } from '../../test/sheets';
import { many, weapon, weaponsBlock } from '../../test/weapons';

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
const ref: BlockRef = { sheet: 'public', tabId: 'combat', blockId: 'b1' };

function sheet(items: Record<string, unknown> = {}, edit: (s: PublicSheet) => void = () => {}) {
  const s = sheetBefore08(() => 'x');
  s.tabs.combat!.blocks = { b1: weaponsBlock(items) };
  edit(s);
  return s;
}
const itemsIn = (pub: PublicSheet, r: BlockRef) => pub.tabs[r.tabId]!.blocks[r.blockId]!.data.items as Record<string, object>;

/** A snapshot from the server (another device). */
const show = (pub: PublicSheet) => {
  data.publicSheets.c1 = ready(pub);
  act(() => push());
};
/** The fake writes change the sheet at once, as the offline cache does. */
function writesLand() {
  const change = (edit: (pub: PublicSheet) => void) => {
    const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
    edit(pub);
    show(pub);
  };
  vi.mocked(actions.addWeapon).mockImplementation(async (_c, r: BlockRef, w: Weapon) => change((pub) => (itemsIn(pub, r)[w.id] = weaponData(w))));
  vi.mocked(actions.changeWeapon).mockImplementation(async (_c, r: BlockRef, id: string, changes: object) =>
    change((pub) => Object.assign(itemsIn(pub, r)[id]!, changes)),
  );
  vi.mocked(actions.orderWeapons).mockImplementation(async (_c, r: BlockRef, orders: Record<string, number>) =>
    change((pub) => Object.entries(orders).forEach(([id, order]) => Object.assign(itemsIn(pub, r)[id]!, { order }))),
  );
  vi.mocked(actions.deleteWeapon).mockImplementation(async (_c, r: BlockRef, id: string) => change((pub) => delete itemsIn(pub, r)[id]));
}

function open(pub = sheet(), mode: 'build' | 'play' = 'build') {
  setViewport(390);
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  writesLand();
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

const block = (name = 'Зброя') => screen.getByRole('region', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => userEvent.click(button(name));
const field = (name: string | RegExp) => screen.getByRole('textbox', { name });
const form = () => screen.queryByRole('form', { name: /зброя$|зброю$/ });
const names = () => within(block()).getAllByRole('listitem').map((l) => l.textContent);
/** Paste: typing 1000 characters is slow and passes through the same limit. */
const paste = async (el: HTMLElement, text: string) => {
  await userEvent.clear(el);
  await userEvent.click(el);
  await userEvent.paste(text);
};
const three = () => ({ a: weapon('Меч', { attack: '+7', damage: '1к8+4' }), b: weapon('Лук', { order: 1 }), c: weapon('Спис', { order: 2 }) });

beforeEach(() => localStorage.clear());

describe('the block', () => {
  it('WP-01 / empty block / «Гра», «Збірка» / the text and the way to «Збірка»; one button', async () => {
    open(sheet(), 'play');
    expect(block()).toHaveTextContent('Зброї ще немає');
    expect(within(block()).queryByRole('button', { name: 'Додати зброю' })).toBeNull();
    await click('Перейти в «Збірку»');
    expect(block()).toHaveTextContent('Додайте зброю, з якою ходить персонаж');
    expect(button('Додати зброю')).toBeEnabled();
  });

  it('WP-02 / an old sheet / open; palette «Зброя» in «Нотатки» / nothing written by itself; the block is added there', async () => {
    open(sheet({}, (s) => (s.tabs.combat!.blocks = {})));
    expect(screen.queryByRole('region', { name: 'Зброя' })).toBeNull();
    expect(actions.addBlock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    await click('Додати блок «Зброя»');
    expect(actions.addBlock).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ sheet: 'public', tabId: 'notes' }),
      expect.anything(),
      expect.objectContaining({ type: 'weapons', title: 'Зброя', mode: 'static', data: { items: {} } }),
    );
  });

  it('WP-03, WP-17 / with and without numbers / look, screen reader / «—» in the row, read as «не вказано»; the number of weapons in the head', () => {
    open(sheet(three()), 'play');
    expect(names()).toEqual(['Меч+71к8+4', 'Лук——', 'Спис——']);
    expect(button('Меч, попадання +7, шкода 1к8+4')).toBeInTheDocument();
    expect(button('Лук, попадання не вказано, шкода не вказано')).toBeInTheDocument();
    expect(screen.getByText('Зброя · 3')).toBeInTheDocument();
  });

  it('11 weapons / ˅ / the block collapses', async () => {
    open(sheet(many(11)), 'play');
    await click(/^Згорнути/);
    expect(screen.queryByRole('button', { name: /^Кинджал/ })).toBeNull();
  });

  it('WP-05 / 20 and 10 weapons in two blocks / look at both / «Додати зброю» off in both with the reason', () => {
    open(sheet(many(20), (s) => (s.tabs.combat!.blocks.b2 = weaponsBlock(many(10, 'q'), { title: 'У сумці', order: 8 }))));
    const adds = screen.getAllByRole('button', { name: 'Додати зброю' });
    expect(adds).toHaveLength(2);
    for (const b of adds) {
      expect(b).toBeDisabled();
      expect(b).toHaveAccessibleDescription('Не більше 30');
    }
  });

  it('⚙ of the block / open / no «Режим»', async () => {
    open();
    await click('Налаштування блока «Зброя»');
    const d = screen.getByRole('dialog');
    expect(within(d).queryByText('Режим')).toBeNull();
    expect(within(d).getByText('Видно майстру')).toBeInTheDocument();
  });
});

describe('the card', () => {
  const full = weapon('Довгий меч', {
    attack: '+7',
    damage: '1к8+4',
    damageType: 'slashing',
    twoHanded: '1к10+4',
    range: '6/18 м',
    properties: ['thrown', 'versatile'],
    description: 'Батьків меч.\nСтарий.',
  });

  it('WP-07, WP-17 / «Гра» / open / everything filled is shown, the properties as words, no buttons that change', async () => {
    open(sheet({ a: full }), 'play');
    await click(/^Довгий меч/);
    const d = screen.getByRole('dialog', { name: 'Довгий меч' });
    for (const x of ['Попадання+7', 'Шкода1к8+4рубана', 'Двома руками1к10+4', 'Дистанція6/18 м', 'Батьків меч.']) expect(d).toHaveTextContent(x);
    const properties = within(d).getByRole('list', { name: 'Властивості' });
    expect(within(properties).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Метальна', 'Універсальна']);
    expect(within(d).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Закрити']);
    expect(d).not.toHaveTextContent('Місце');
    expect(screen.queryByRole('button', { name: 'Додати зброю' })).toBeNull();
  });

  it('WP-03 / only a name; a type without damage / open / «Заповнено лише назву.» and no empty fields; «—» and the type', async () => {
    open(sheet({ a: weapon('Меч'), b: weapon('Факел', { damageType: 'fire', order: 1 }) }), 'play');
    await click(/^Меч/);
    expect(screen.getByRole('dialog')).toHaveTextContent('Заповнено лише назву.');
    expect(within(screen.getByRole('dialog')).queryAllByRole('term')).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await click(/^Факел/);
    expect(screen.getByRole('dialog')).toHaveTextContent('Шкода—вогнем');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Попадання');
  });

  it('WP-06 / three weapons / «Нижче», «Нижче», «Вище» / one write each, the card stays with the place; the ends off, the focus is not lost', async () => {
    open(sheet(three()));
    await click(/^Меч/);
    expect(screen.getByRole('status')).toHaveTextContent('Місце 1 з 3');
    expect(button('Вище')).toBeDisabled();
    await click('Нижче');
    expect(actions.orderWeapons).toHaveBeenCalledTimes(1);
    expect(actions.orderWeapons).toHaveBeenCalledWith('c1', ref, { a: 1, b: 0 });
    expect(screen.getByRole('status')).toHaveTextContent('Місце 2 з 3');
    expect(button('Нижче')).toHaveFocus();
    await click('Нижче');
    expect(button('Нижче')).toBeDisabled();
    expect(button('Вище')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(names().map((x) => x!.slice(0, 3))).toEqual(['Лук', 'Спи', 'Меч']);
  });

  it('WP-06 / one weapon / open / both off', async () => {
    open(sheet({ a: weapon('Меч') }));
    await click(/^Меч/);
    expect(screen.getByRole('status')).toHaveTextContent('Місце 1 з 1');
    expect(button('Вище')).toBeDisabled();
    expect(button('Нижче')).toBeDisabled();
  });

  it('WP-08 / delete A, change B / «Повернути» / A is back at its place, B stays changed', async () => {
    open(sheet(three()));
    await click(/^Меч/);
    await click('Видалити');
    expect(actions.deleteWeapon).toHaveBeenCalledWith('c1', ref, 'a');
    expect(screen.getByText('«Меч» видалено')).toBeInTheDocument();
    const { b, c } = three();
    show(sheet({ b: { ...b, attack: '+4' }, c }));
    await click('Повернути');
    expect(actions.addWeapon).toHaveBeenCalledWith('c1', ref, { id: 'a', ...three().a });
    expect(names()).toEqual(['Меч+71к8+4', 'Лук+4—', 'Спис——']);
  });

  it('WP-18 / the card is open / the weapon is deleted on another device, then comes back / the card closes and stays closed', async () => {
    open(sheet(three()));
    await click(/^Меч/);
    const { b, c } = three();
    show(sheet({ b, c }));
    expect(screen.queryByRole('dialog')).toBeNull();
    show(sheet(three()));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(actions.orderWeapons).not.toHaveBeenCalled();
  });
});

describe('the form', () => {
  it('WP-03, WP-04 / empty name; then a name only / «Зберегти» / the error, the other fields keep the text; one weapon after the last', async () => {
    open(sheet(three()));
    await click('Додати зброю');
    expect(screen.getByRole('heading', { name: 'Нова зброя' })).toHaveFocus();
    await userEvent.type(field('Попадання'), '+7');
    await click('Зберегти');
    expect(field(/Назва/)).toHaveAccessibleDescription('Введіть назву зброї');
    expect(field(/Назва/)).toHaveFocus();
    expect(field('Попадання')).toHaveValue('+7');
    expect(actions.addWeapon).not.toHaveBeenCalled();
    await userEvent.clear(field('Попадання'));
    await userEvent.type(field(/Назва/), 'Кинджал ');
    await userEvent.dblClick(button('Зберегти'));
    expect(actions.addWeapon).toHaveBeenCalledTimes(1);
    expect(actions.addWeapon).toHaveBeenCalledWith('c1', ref, { id: expect.stringMatching(/^w[0-9a-f]{18}$/), ...weapon('Кинджал', { order: 3 }) });
    expect(form()).toBeNull();
    expect(button('Додати зброю')).toHaveFocus();
  });

  it('every field / fill in, «Зберегти» / written as in the data', async () => {
    open();
    await click('Додати зброю');
    await userEvent.type(field(/Назва/), 'Спис');
    await userEvent.type(field('Попадання'), '+5');
    await userEvent.type(field('Шкода'), '1к6+3');
    const type = screen.getByRole('combobox', { name: 'Вид шкоди' });
    expect(within(type).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Не вказано', 'Рубана', 'Колота', 'Дробильна', 'Вогнем', 'Холодом', 'Електрикою', 'Звуком', 'Кислотою', 'Отрутою',
      'Випромінюванням', 'Некротичною енергією', 'Психічною енергією', 'Силовим полем',
    ]);
    await userEvent.selectOptions(type, 'Колота');
    await userEvent.type(field('Шкода двома руками'), '1к8+3');
    await userEvent.type(field('Дистанція'), '6/18 м');
    const properties = screen.getByRole('group', { name: 'Властивості' });
    expect(within(properties).getAllByRole('button')).toHaveLength(10);
    for (const x of ['Універсальна', 'Метальна']) await click(x);
    await userEvent.type(field('Опис'), 'Рядок{Enter}другий');
    await click('Зберегти');
    expect(actions.addWeapon).toHaveBeenCalledWith(
      'c1',
      ref,
      expect.objectContaining(
        weapon('Спис', {
          attack: '+5',
          damage: '1к6+3',
          damageType: 'piercing',
          twoHanded: '1к8+3',
          range: '6/18 м',
          properties: ['thrown', 'versatile'],
          description: 'Рядок\nдругий',
        }),
      ),
    );
  });

  it('WP-05 / every text / type and paste one more / the extra character is not entered', async () => {
    open();
    await click('Додати зброю');
    const limits: [string | RegExp, number][] = [
      [/Назва/, 60],
      ['Попадання', 10],
      ['Шкода', 30],
      ['Шкода двома руками', 30],
      ['Дистанція', 30],
      ['Опис', 1000],
    ];
    for (const [name, max] of limits) {
      await paste(field(name), 'щ'.repeat(max + 7));
      expect(field(name)).toHaveValue('щ'.repeat(max));
      await userEvent.type(field(name), 'я');
      expect(field(name)).toHaveValue('щ'.repeat(max));
    }
  });

  it('WP-05 / the 30th weapon came from another device while the form was open / «Зберегти» / not added, the reason; the text stays', async () => {
    open(sheet(many(29)));
    await click('Додати зброю');
    await userEvent.type(field(/Назва/), 'Меч');
    show(sheet(many(30)));
    await click('Зберегти');
    expect(actions.addWeapon).not.toHaveBeenCalled();
    expect(within(form()!).getByRole('alert')).toHaveTextContent('Не більше 30');
    expect(field(/Назва/)).toHaveValue('Меч');
  });

  it('WP-08 / «Змінити»; its place changes elsewhere / one field; a property on and off / only this field is written; no write', async () => {
    open(sheet(three()));
    await click(/^Меч/);
    await click('Змінити');
    await click('Важка');
    await click('Важка');
    await click('Зберегти');
    expect(actions.changeWeapon).not.toHaveBeenCalled();
    expect(button(/^Меч/)).toHaveFocus();
    await click(/^Меч/);
    await click('Змінити');
    await paste(field('Попадання'), '+8');
    show(sheet({ ...three(), a: { ...three().a, order: 9 } }));
    await click('Зберегти');
    expect(actions.changeWeapon).toHaveBeenCalledWith('c1', ref, 'a', { attack: '+8' });
  });

  it('WP-11 / the form is open / the weapon, then the block is deleted on another device; «Зберегти» / the messages, nothing written', async () => {
    open(sheet(three()));
    for (const [pub, title, text] of [
      [sheet(), 'Цієї зброї вже немає', 'Її видалено на іншому пристрої, тож зміни не збережено.'],
      [sheet({}, (s) => (s.tabs.combat!.blocks = {})), 'Цього блока вже немає', 'Його видалено на іншому пристрої, тож зброю не збережено.'],
    ] as const) {
      show(sheet(three()));
      await click(/^Меч/);
      await click('Змінити');
      await paste(field('Попадання'), '+8');
      show(pub);
      await click('Зберегти');
      expect(screen.getByRole('alertdialog', { name: title })).toHaveTextContent(text);
      await click('Гаразд');
      expect(form()).toBeNull();
    }
    expect(actions.changeWeapon).not.toHaveBeenCalled();
    expect(actions.addWeapon).not.toHaveBeenCalled();
  });

  it('changed / ✕, «Лишитися», «Вийти» / the question, the text kept, nothing written', async () => {
    open();
    await click('Додати зброю');
    await userEvent.type(field(/Назва/), 'Меч');
    await click('Закрити');
    expect(screen.getByRole('dialog', { name: 'Вийти без збереження?' })).toHaveTextContent('Введене зникне.');
    await click('Лишитися');
    expect(field(/Назва/)).toHaveValue('Меч');
    await click('Закрити');
    await click('Вийти');
    expect(form()).toBeNull();
    expect(actions.addWeapon).not.toHaveBeenCalled();
  });
});
