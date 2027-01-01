import { Component, type ReactNode } from 'react';

interface Props {
  fallback: ReactNode;
  children: ReactNode;
}

const hasWebgl = () => document.createElement('canvas').getContext('webgl2') !== null;

/** Without WebGL the board is lost, but every action has a button: the game goes on. */
export class BoardBoundary extends Component<Props, { broken: boolean }> {
  state = { broken: !hasWebgl() };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    return this.state.broken ? this.props.fallback : this.props.children;
  }
}
