import { render } from '@testing-library/react';
import { artOf } from '../art/art';
import { RoleBadge } from './RoleBadge';

vi.mock('../art/art', () => ({ artOf: vi.fn() }));

test('a role shows its picture when there is one', () => {
  vi.mocked(artOf).mockReturnValue('/medic.webp');
  const { container } = render(<RoleBadge role="medic" />);
  expect(container.querySelector('image')).toHaveAttribute('href', '/medic.webp');
  expect(container.querySelector('path')).toBeNull();
});

test('a role without a picture keeps its drawing', () => {
  vi.mocked(artOf).mockReturnValue(undefined);
  const { container } = render(<RoleBadge role="medic" />);
  expect(container.querySelector('image')).toBeNull();
  expect(container.querySelector('path')).toBeInTheDocument();
});
