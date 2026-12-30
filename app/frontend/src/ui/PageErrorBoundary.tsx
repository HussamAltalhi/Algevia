import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';
import { unsavedCount } from '../learning/store.ts';
import { useHeading } from './arrive.ts';

interface Labels {
  title: string;
  /** the title of the browser's tab */
  tab: string;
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

/** A file of the app did not arrive (Chromium and Firefox, Safari, a style sheet): the connection failed, or an update has
 *  replaced it. React keeps such a failure as long as the page is loaded. */
const fileMissing = (e: Error) =>
  /dynamically imported module|importing a module script|unable to preload css/i.test(e.message);

/** Stands in place of the page, so it has the page's heading: the tab and a screen reader say what happened. */
function Failure({ l, error, retry }: { l: Labels; error: Error; retry: () => void }) {
  const heading = useHeading(l.tab);
  return (
    <div role="alert" className="rounded-lg border border-line bg-surface p-4">
      <h1 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
        {l.title}
      </h1>
      <p className="mt-1 text-sm text-sub">{l.body}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={retry}
          className="focus-ring rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink"
        >
          {l.retry}
        </button>
        <a
          href="#/dashboard"
          className="link-btn focus-ring inline-flex items-center rounded-md border border-control px-3 py-1.5 text-sm"
        >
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

  retry = () => {
    // only loading everything again helps; not while something exists in this tab only (the notice above offers to store it)
    if (this.state.error && fileMissing(this.state.error) && !unsavedCount()) location.reload();
    else this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render() {
    const { error, attempt } = this.state;
    if (!error) return <Fragment key={attempt}>{this.props.children}</Fragment>;
    return <Failure l={this.props.labels} error={error} retry={this.retry} />;
  }
}

/** Around a dialog of the frame that is loaded when it is opened (search, shortcuts). It stands outside the page, so without
 *  this a file that did not arrive would take the whole application with it. */
export class DialogBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error('Algevia dialog error:', error);
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
