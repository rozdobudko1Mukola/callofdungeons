import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const PATH = '/campaigns/k1/settings/conditions';

function setup(settings: object = { conditions: DEFAULT_CONDITIONS }) {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Загублені копальні', masterUid: 'u1', settings: { distanceUnit: 'm', weightUnit: 'kg', ...settings } });
}

const lastWrite = () => actions.updateConditionList.mock.calls.at(-1)![1];

describe('«Стани» of the campaign (0.3, 125–128)', () => {
  it('SL-01: 14 standard names with ✎ and ✕, «+ Додати стан»; ← to the settings', async () => {
    setup();
    const { router } = renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { level: 1, name: 'Стани' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(14);
    expect(screen.queryByText('Виснаження')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Змінити Отруєний' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Видалити Отруєний' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Додати стан' })).toBeEnabled();
    expect(screen.queryByText('є опис')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'До налаштувань' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/settings');
  });

  it('SL-02: ✎ «Отруєний» → description with two lines → «Зберегти»: one write, «Виснаження» kept', async () => {
    setup();
    renderApp(signedIn(), [PATH]);
    await userEvent.click(screen.getByRole('button', { name: 'Змінити Отруєний' }));
    const sheet = screen.getByRole('dialog', { name: 'Отруєний' });
    expect(within(sheet).getByLabelText(/Назва/)).toHaveValue('Отруєний');
    expect(sheet).toHaveFocus(); // AC-03
    await userEvent.type(within(sheet).getByLabelText(/Опис/), '– перешкода на атаки{Enter}– перешкода на перевірки');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Зберегти' }));
    expect(actions.updateConditionList).toHaveBeenCalledTimes(1);
    expect(lastWrite()).toEqual({
      conditions: DEFAULT_CONDITIONS,
      descriptions: { Отруєний: '– перешкода на атаки\n– перешкода на перевірки' },
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('SL-02: reopening shows both lines; SL-04 rename keeps the description under the new name', async () => {
    setup({ conditions: ['Отруєний'], conditionDescriptions: { Отруєний: 'раз\nдва' } });
    renderApp(signedIn(), [PATH]);
    expect(screen.getByText('є опис')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Змінити Отруєний' }));
    const sheet = screen.getByRole('dialog', { name: 'Отруєний' });
    expect(within(sheet).getByLabelText(/Опис/)).toHaveValue('раз\nдва');
    const name = within(sheet).getByLabelText(/Назва/);
    await userEvent.clear(name);
    await userEvent.type(name, 'Отрута');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Зберегти' }));
    expect(lastWrite()).toEqual({ conditions: ['Отрута'], descriptions: { Отрута: 'раз\nдва' } });
  });

  it('CD-01 (145): a description that reaches the screen after ✎ fills «Опис»; once typed in, it stays', async () => {
    setup({ conditions: ['Отруєний'] });
    renderApp(signedIn(), [PATH]);
    await userEvent.click(screen.getByRole('button', { name: 'Змінити Отруєний' }));
    const field = within(screen.getByRole('dialog', { name: 'Отруєний' })).getByLabelText(/Опис/);
    expect(field).toHaveValue('');
    setup({ conditions: ['Отруєний'], conditionDescriptions: { Отруєний: 'раз' } });
    act(() => push());
    expect(field).toHaveValue('раз');
    await userEvent.type(field, ' два');
    setup({ conditions: ['Отруєний'], conditionDescriptions: { Отруєний: 'інше' } });
    act(() => push());
    expect(field).toHaveValue('раз два');
  });

  it('SL-07: «отруєний» when «Отруєний» exists — error under the field, the description stays', async () => {
    setup();
    renderApp(signedIn(), [PATH]);
    await userEvent.click(screen.getByRole('button', { name: 'Додати стан' }));
    const sheet = screen.getByRole('dialog', { name: 'Новий стан' });
    expect(sheet).toHaveFocus(); // AC-03
    await userEvent.type(within(sheet).getByLabelText(/Назва/), 'отруєний');
    await userEvent.type(within(sheet).getByLabelText(/Опис/), 'текст');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Зберегти' }));
    expect(within(sheet).getByText('Такий стан уже є в списку')).toBeInTheDocument();
    expect(within(sheet).getByLabelText(/Опис/)).toHaveValue('текст');
    expect(actions.updateConditionList).not.toHaveBeenCalled();
    // Empty name: error, nothing written.
    await userEvent.clear(within(sheet).getByLabelText(/Назва/));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Зберегти' }));
    expect(within(sheet).getByText('Введіть назву стану')).toBeInTheDocument();
    expect(within(sheet).getByLabelText(/Назва/)).toHaveFocus(); // AC-06
    expect(actions.updateConditionList).not.toHaveBeenCalled();
  });

  it('SL-05: 30 stored states — «+ Додати стан» inactive with «Не більше 30 станів»', () => {
    setup({ conditions: Array.from({ length: 30 }, (_, i) => `Стан ${i + 1}`) });
    renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('button', { name: 'Додати стан' })).toBeDisabled();
    expect(screen.getByText('Не більше 30 станів')).toBeInTheDocument();
  });

  it('SL-06: the description stops at 500 characters', async () => {
    setup({ conditions: ['А'] });
    renderApp(signedIn(), [PATH]);
    await userEvent.click(screen.getByRole('button', { name: 'Змінити А' }));
    const field = within(screen.getByRole('dialog')).getByLabelText(/Опис/);
    await userEvent.click(field);
    await userEvent.paste('б'.repeat(501));
    expect((field as HTMLTextAreaElement).value).toHaveLength(500);
    expect(screen.getByText('500 / 500')).toBeInTheDocument();
  });

  it('✕ removes at once with its description', async () => {
    setup({ conditions: ['А'], conditionDescriptions: { А: 'x' } });
    renderApp(signedIn(), [PATH]);
    await userEvent.click(screen.getByRole('button', { name: 'Видалити А' }));
    expect(lastWrite()).toEqual({ conditions: [], descriptions: {} });
  });

  it('empty list: «Станів ще немає» and «+ Додати стан»', () => {
    setup({ conditions: [] });
    renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { name: 'Станів ще немає' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Додати стан' })).toBeEnabled();
  });

  it('SL-09: offline — the strip; adding still writes (the queue sends it later)', async () => {
    setOnline(false);
    setup({ conditions: ['А'] });
    renderApp(signedIn(), [PATH]);
    expect(screen.getByText('Немає мережі.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Додати стан' }));
    const sheet = screen.getByRole('dialog', { name: 'Новий стан' });
    await userEvent.type(within(sheet).getByLabelText(/Назва/), 'Б');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Зберегти' }));
    expect(lastWrite()).toEqual({ conditions: ['А', 'Б'], descriptions: {} });
  });

  it('a write refused by the server shows the error strip, not silently dropped', async () => {
    actions.updateConditionList.mockRejectedValue(new Error('permission-denied'));
    setup({ conditions: ['А'] });
    renderApp(signedIn(), [PATH]);
    await userEvent.click(screen.getByRole('button', { name: 'Видалити А' }));
    expect(await screen.findByText('Не вдалося зберегти список станів. Спробуйте ще раз')).toBeInTheDocument();
  });

  it('loading: skeleton; no copy: error with retry', () => {
    data.campaigns.k1 = { status: 'loading' };
    const { unmount } = renderApp(signedIn(), [PATH]);
    expect(screen.getByText('Завантаження станів')).toBeInTheDocument();
    unmount();
    // Still loading and offline: no copy on the device.
    setOnline(false);
    renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося відкрити стани');
  });
});
