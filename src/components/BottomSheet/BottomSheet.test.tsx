import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';

// Drag down by the handle or the header (0.4-fixes item 8).
const HEIGHT = 400;

function setup(props: Partial<Parameters<typeof BottomSheet>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <BottomSheet title="Налаштування" onClose={onClose} {...props}>
      <p>Вміст</p>
    </BottomSheet>,
  );
  const dialog = screen.getByRole(props.modal ? 'alertdialog' : 'dialog');
  dialog.getBoundingClientRect = () => ({ height: HEIGHT, width: 390, top: 0, left: 0, bottom: HEIGHT, right: 390, x: 0, y: 0, toJSON: () => ({}) });
  const grab = screen.getByRole('heading', { name: 'Налаштування' }).parentElement!.parentElement!;
  return { onClose, dialog, grab };
}

/** A drag from y 100 down by `dy` in steps taking `ms` each. */
function dragDown(el: HTMLElement, dy: number, ms = 50, steps = 4) {
  let t = 1000;
  const now = vi.spyOn(performance, 'now').mockImplementation(() => t);
  fireEvent.pointerDown(el, { pointerId: 1, clientY: 100, pointerType: 'touch' });
  for (let i = 1; i <= steps; i++) {
    t += ms;
    fireEvent.pointerMove(el, { pointerId: 1, clientY: 100 + (dy * i) / steps, pointerType: 'touch' });
  }
  fireEvent.pointerUp(el, { pointerId: 1, clientY: 100 + dy, pointerType: 'touch' });
  now.mockRestore();
}

describe('BottomSheet: drag down (0.4-fixes item 8)', () => {
  it('FX-20 / drag the header down past a third / closes', () => {
    const { onClose, grab } = setup();
    dragDown(grab, HEIGHT * 0.4);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('FX-21 / drag down a little, slowly, and release / snaps back, stays open', () => {
    const { onClose, grab, dialog } = setup();
    dragDown(grab, 40, 200);
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog.style.transform).toBe('');
  });

  it('FX-22 / a short fast flick / closes', () => {
    const { onClose, grab } = setup();
    dragDown(grab, 60, 10);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('FX-23 / a notice (modal) / dragging does nothing', () => {
    const { onClose, grab } = setup({ modal: true });
    dragDown(grab, HEIGHT * 0.8);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a tap on ✕ still closes; a tiny move is not a drag', () => {
    const { onClose } = setup();
    const x = screen.getByRole('button', { name: 'Закрити' });
    fireEvent.pointerDown(x, { pointerId: 1, clientY: 100, pointerType: 'touch' });
    fireEvent.pointerMove(x, { pointerId: 1, clientY: 103, pointerType: 'touch' });
    fireEvent.pointerUp(x, { pointerId: 1, clientY: 103, pointerType: 'touch' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(x);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a scrolled body scrolls back to the top before the sheet moves', () => {
    const { onClose, grab, dialog } = setup();
    const body = screen.getByText('Вміст').parentElement!;
    body.scrollTop = 100;
    dragDown(grab, 80, 200);
    expect(body.scrollTop).toBe(20);
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog.style.transform).toBe('');
  });
});

describe('BottomSheet: no automatic cursor (0.6, decision 240)', () => {
  function Opener() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Відкрити
        </button>
        {open && (
          <BottomSheet title="Форма" onClose={() => setOpen(false)} closeButton={false}>
            <input aria-label="Назва" />
          </BottomSheet>
        )}
      </>
    );
  }

  it('AC-07 / keyboard / open, Tab, Esc / focus on the sheet, the first Tab to its first element, Esc returns it to the button', async () => {
    render(<Opener />);
    await userEvent.click(screen.getByRole('button', { name: 'Відкрити' }));
    expect(screen.getByRole('dialog', { name: 'Форма' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('textbox', { name: 'Назва' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Відкрити' })).toHaveFocus();
  });
});
