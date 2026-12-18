// Hover tooltips on desktop (decision 108; tasks/0.3-playtest-desktop.md DT-03…DT-06).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TooltipLayer } from './TooltipLayer';
import { tooltipFor } from './tooltipTarget';

const html = (markup: string) => {
  document.body.innerHTML = markup;
  return document.body;
};

describe('tooltipFor', () => {
  it('DT-03: an icon-only button or mark gives its screen-reader text; data-tip wins', () => {
    const b = html(`
      <button id="sort" aria-label="Сортувати за ініціативою"><svg class="lucide lucide-arrow-down-wide-narrow"></svg></button>
      <span id="eye" role="img" aria-label="Видно майстру"><svg></svg></span>
      <span id="tag" data-tip="Статичний: у грі не змінюється"><svg></svg></span>`);
    expect(tooltipFor(b.querySelector('#sort svg')!)?.text).toBe('Сортувати за ініціативою');
    expect(tooltipFor(b.querySelector('#eye')!)?.text).toBe('Видно майстру');
    expect(tooltipFor(b.querySelector('#tag svg')!)?.text).toBe('Статичний: у грі не змінюється');
  });

  it('DT-04: ⋮ and «−» / «+» give none; a button with words gives none', () => {
    const b = html(`
      <button id="more" aria-label="Меню: Арін"><svg class="lucide lucide-ellipsis-vertical"></svg></button>
      <button id="minus" aria-label="Мінус 1 ХП"><svg class="lucide lucide-minus"></svg></button>
      <button id="plus" aria-label="Плюс 1 ХП"><svg class="lucide lucide-plus"></svg></button>
      <button id="words" aria-label="Наступний хід"><svg></svg>Наступний хід</button>`);
    for (const id of ['more', 'minus', 'plus', 'words']) expect(tooltipFor(b.querySelector(`#${id}`)!)).toBeNull();
  });

  it('DT-05: a short text that is not cut gives none', () => {
    const b = html(`<span id="name" style="text-overflow: ellipsis; overflow: hidden; white-space: nowrap">Арін</span>`);
    expect(tooltipFor(b.querySelector('#name')!)).toBeNull();
  });
});

describe('TooltipLayer', () => {
  const media = (hover: boolean) =>
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (q: string) => ({ matches: q === '(hover: hover)' ? hover : false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    );
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('DT-03: hover on a device with hover → the text after a short delay; hidden from screen readers', () => {
    vi.useFakeTimers();
    media(true);
    render(
      <>
        <button aria-label="Прибрати з бою">
          <svg />
        </button>
        <TooltipLayer />
      </>,
    );
    fireEvent.mouseOver(screen.getByRole('button', { name: 'Прибрати з бою' }));
    act(() => vi.advanceTimersByTime(500));
    const tip = screen.getByTestId('tooltip');
    expect(tip).toHaveTextContent('Прибрати з бою');
    expect(tip).toHaveAttribute('aria-hidden', 'true');
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId('tooltip')).not.toBeInTheDocument();
  });

  it('DT-06: touch device (no hover) → no tooltip', () => {
    vi.useFakeTimers();
    media(false);
    render(
      <>
        <button aria-label="Прибрати з бою">
          <svg />
        </button>
        <TooltipLayer />
      </>,
    );
    fireEvent.mouseOver(screen.getByRole('button', { name: 'Прибрати з бою' }));
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByTestId('tooltip')).not.toBeInTheDocument();
  });
});
