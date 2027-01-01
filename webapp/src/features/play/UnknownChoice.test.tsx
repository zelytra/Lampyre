import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ActionOption } from '../../protocol/ActionOption';
import { option, view } from '../../test/views';
import { UnknownChoice } from './UnknownChoice';

const draw = (type: 'explore' | 'reveal') => option({ type }, { cost: 1 });

function show(options: ActionOption[]) {
  const onChoose = vi.fn();
  const onClose = vi.fn();
  render(<UnknownChoice view={view({ options })} onChoose={onChoose} onClose={onClose} />);
  return { onChoose, onClose };
}

test('pressing an unknown room asks whether to reveal it or to go in', async () => {
  const { onChoose } = show([draw('explore'), draw('reveal')]);
  expect(screen.getByRole('dialog')).toHaveAccessibleName("Vers l'inconnu");
  expect(screen.getByRole('button', { name: /Révéler.*Tu restes/ })).toHaveTextContent('1 action');
  await userEvent.click(screen.getByRole('button', { name: /Explorer.*Tu y entres/ }));
  expect(onChoose).toHaveBeenCalledWith({ type: 'explore' });
});

test('the choice can be left without playing', async () => {
  const { onChoose, onClose } = show([draw('explore'), draw('reveal')]);
  await userEvent.keyboard('{Escape}');
  expect(onClose).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(onClose).toHaveBeenCalledTimes(2);
  expect(onChoose).not.toHaveBeenCalled();
});
