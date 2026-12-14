import { Component, type ReactNode } from 'react';
import type { WorkspaceFigure } from './citation.js';

/** Guard a synchronous chart factory before producing the combined sentence, including on the server. */
export function draw(figure: WorkspaceFigure, emphasized: boolean) {
  try {
    return { figure, chart: figure.render(emphasized) };
  } catch {
    return;
  }
}

/** React renders descendants later. Retire just this slot when a child chart fails. */
export class FigureBoundary extends Component<{ children: ReactNode; onFailure(): void }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFailure();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
