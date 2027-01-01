import { Component, type ReactNode } from 'react';

const WAIT = 3000;

interface RetryProps {
  /** Forgets the failure, for the next try to be a real one. */
  onRetry: () => void;
  children: ReactNode;
}

/** Leaves out what cannot be loaded, and tries again: the game goes on without it. */
export class Retry extends Component<RetryProps, { failed: boolean }> {
  state = { failed: false };
  private timer?: ReturnType<typeof setTimeout>;

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.timer = setTimeout(() => {
      this.props.onRetry();
      this.setState({ failed: false });
    }, WAIT);
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
