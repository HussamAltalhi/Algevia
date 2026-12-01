import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';

interface Labels {
  title: string;
  body: string;
  retry: string;
  home: string;
  details: string;
}
interface Props {
  /** Changing this key (the route) clears a caught error. */
  resetKey: string;
  labels: Labels;
  children: ReactNode;
}
interface State {
  error: Error | null;
  attempt: number;
}

/** Catches render errors of one page so the rest of Algevia (header, navigation, other pages) keeps working.
 * Before AUD-008 there was no boundary: one bad record turned the whole application into a blank page. */
export class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Algevia page error:', error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  retry = () => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));

  render() {
    const { error, attempt } = this.state;
    if (!error) return <Fragment key={attempt}>{this.props.children}</Fragment>;
    const l = this.props.labels;
    return (
      <div role="alert" className="rounded-lg border border-line bg-surface p-4">
        <h2 className="text-lg font-semibold">{l.title}</h2>
        <p className="mt-1 text-sm text-sub">{l.body}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={this.retry}
            className="focus-ring rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink"
          >
            {l.retry}
          </button>
          <a href="#/dashboard" className="focus-ring rounded-md border border-control px-3 py-1.5 text-sm">
            {l.home}
          </a>
        </div>
        <details className="mt-3 text-xs text-sub">
          <summary>{l.details}</summary>
          <pre className="code mt-1 whitespace-pre-wrap">{String(error.message || error)}</pre>
        </details>
      </div>
    );
  }
}
