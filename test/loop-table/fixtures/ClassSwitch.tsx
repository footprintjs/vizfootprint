import { Component } from 'react';

/** A class component, its props typed inline on `Component<P>`. */
export class ClassSwitch extends Component<{ readonly onFlip: () => void }> {
  override render() {
    return <button onClick={this.props.onFlip} />;
  }
}
