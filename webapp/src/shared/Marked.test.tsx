import { render, screen } from '@testing-library/react';
import { i18n } from '../i18n';
import { Lives } from './Lives';
import { Marked } from './Marked';
import { spoken } from './marks';

const icons = (name: string) => document.querySelectorAll(`[data-icon="${name}"]`);

test('a text shows its numbers as signs, and still says them', () => {
  const text = 'Nager prend [action 2], et y être coûte [life 1].';
  const { container } = render(
    <p>
      <Marked>{text}</Marked>
    </p>,
  );
  expect(icons('action')).toHaveLength(2);
  expect(icons('life')).toHaveLength(1);
  const said = 'Nager prend 2 actions, et y être coûte 1 point de vie.';
  expect(container).toHaveTextContent(said);
  expect(spoken(text, i18n.t)).toBe(said);
});

test('a roll shows the face it passes on', () => {
  const { container } = render(<Marked>{'Dé : [die 4]'}</Marked>);
  expect(container.querySelectorAll('svg circle')).toHaveLength(4);
  expect(container).toHaveTextContent('Dé : 4 ou plus');
});

test('the lives lost are still there to be counted', () => {
  render(<Lives breath={2} max={5} />);
  expect(screen.getByRole('img', { name: '2 points de vie sur 5' })).toBeInTheDocument();
  expect(icons('life')).toHaveLength(5);
  expect(document.querySelectorAll('[data-spent="true"]')).toHaveLength(3);
});
