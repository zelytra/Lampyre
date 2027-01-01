import { act, render, screen } from '@testing-library/react';
import { Retry } from './Retry';

it('tries again a moment after what it holds has failed', () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  let reachable = false;
  const Model = () => {
    if (!reachable) throw new Error('offline');
    return <p>here</p>;
  };
  const onRetry = vi.fn(() => {
    reachable = true;
  });
  render(
    <Retry onRetry={onRetry}>
      <Model />
    </Retry>,
  );
  expect(screen.queryByText('here')).not.toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(5000);
  });
  expect(onRetry).toHaveBeenCalledOnce();
  expect(screen.getByText('here')).toBeInTheDocument();
  vi.useRealTimers();
});
