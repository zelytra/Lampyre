import { fireEvent, render, screen, within } from '@testing-library/react';
import { i18n } from '../../i18n';
import { Guide } from './Guide';
import { STEPS } from './steps';

const open = () => {
  const onClose = vi.fn();
  render(<Guide onClose={onClose} />);
  return onClose;
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const title = () => screen.getByRole('heading', { level: 3 }).textContent;

test('it goes one step at a time, both ways', () => {
  open();
  expect(title()).toBe("Trouver l'autre sortie");
  expect(screen.getByText(`1 / ${STEPS.length}`)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Précédent' })).not.toBeInTheDocument();
  press('Suivant');
  expect(title()).toBe('Une manche');
  expect(screen.getByText(`2 / ${STEPS.length}`)).toBeInTheDocument();
  press('Précédent');
  expect(title()).toBe("Trouver l'autre sortie");
});

test('the arrows of the keyboard turn the pages', () => {
  open();
  const dialog = screen.getByRole('dialog', { name: 'Comment on joue' });
  fireEvent.keyDown(dialog, { key: 'ArrowRight' });
  expect(title()).toBe('Une manche');
  fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
  fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
  expect(title()).toBe("Trouver l'autre sortie");
});

test('it speaks the language of the game', async () => {
  await i18n.changeLanguage('en');
  open();
  expect(screen.getByRole('dialog', { name: 'How to play' })).toBeInTheDocument();
  expect(title()).toBe('Find the other way out');
  expect(
    screen.getByText('The lift cable has snapped. You are all at the bottom of the pit.'),
  ).toBeInTheDocument();
});

test('the last step closes it', () => {
  const onClose = open();
  for (let step = 1; step < STEPS.length; step += 1) press('Suivant');
  expect(title()).toBe('Qui rentre\u00a0?');
  expect(onClose).not.toHaveBeenCalled();
  press("C'est parti");
  expect(onClose).toHaveBeenCalled();
});

test('a chapter is one press away, and shows its steps', () => {
  open();
  const chapters = screen.getByRole('navigation', { name: 'Chapitres' });
  expect(within(chapters).queryByRole('button', { name: 'Leur échapper' })).not.toBeInTheDocument();
  press('Les rôdeurs');
  expect(title()).toBe('Un rôdeur te suit');
  press('Leur échapper');
  expect(title()).toBe('Leur échapper');
  expect(screen.getByRole('button', { name: 'Leur échapper' })).toHaveAttribute(
    'aria-current',
    'step',
  );
});

test('the chapter being read is brought into view: a phone has no room for them all', () => {
  const shown: (string | null)[] = [];
  Element.prototype.scrollIntoView = function () {
    shown.push(this.textContent);
  };
  open();
  press('La fin');
  press('Aide-mémoire');
  expect(shown.slice(-2)).toEqual(['La fin', 'Aide-mémoire']);
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});

test('the cheat sheet has every room, every danger and every explorer', () => {
  open();
  press('Aide-mémoire');
  for (const name of ['Terrain accidenté', 'Nuit noire', 'Secousse', 'Éboulement'])
    expect(screen.getByText(name)).toBeInTheDocument();
  // The cards of the explorers, whose powers can be played.
  expect(screen.getAllByRole('group')).toHaveLength(8);
  press('Ton tour');
  expect(title()).toBe('Deux actions par tour');
});

describe('the picture', () => {
  const played: { play: () => void; pause: () => void; cancel: () => void; currentTime: number }[] =
    [];

  beforeEach(() => {
    played.length = 0;
    Element.prototype.animate = vi.fn(() => {
      const playing = { play: vi.fn(), pause: vi.fn(), cancel: vi.fn(), currentTime: 0 };
      played.push(playing);
      return playing as unknown as Animation;
    });
  });

  afterEach(() => {
    delete (Element.prototype as Partial<Element>).animate;
    vi.unstubAllGlobals();
  });

  const [, second, third] = STEPS[0].beats;

  test('it can be paused, and goes on from there', () => {
    open();
    press('Mettre en pause');
    expect(played.length).toBeGreaterThan(0);
    for (const { pause, play } of played) {
      expect(pause).toHaveBeenCalledTimes(1);
      expect(play).not.toHaveBeenCalled();
    }
    press('Reprendre');
    for (const { play } of played) expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Mettre en pause' })).toBeInTheDocument();
  });

  test('a line that is pressed brings it back to what the line says, and plays it', () => {
    open();
    press('Mettre en pause');
    press(/^Rejoignez-la tous/);
    for (const { currentTime, play } of played) {
      expect(currentTime).toBe(third);
      expect(play).toHaveBeenCalled();
    }
    expect(screen.getByRole('button', { name: 'Mettre en pause' })).toBeInTheDocument();
  });

  test('the next page plays, even if this one was paused', () => {
    open();
    press('Mettre en pause');
    press('Suivant');
    expect(screen.getByRole('button', { name: 'Mettre en pause' })).toBeInTheDocument();
  });

  test('who wants no motion sees each line standing still, unless they ask for more', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    open();
    press(/^Découvrez-le salle après salle/);
    for (const { currentTime, play } of played) {
      expect(currentTime).toBeGreaterThan(second);
      expect(currentTime).toBeLessThan(third);
      expect(play).not.toHaveBeenCalled();
    }
    press('Reprendre');
    for (const { play } of played) expect(play).toHaveBeenCalledTimes(1);
  });
});
