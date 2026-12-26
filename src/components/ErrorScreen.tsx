import { Component, type ReactNode } from 'react';

/** The last net: something broke while drawing a page. Work is saved as it is typed, so opening the page again is safe. */
export class ErrorScreen extends Component<{ children: ReactNode; at: string }, { failed: string | null }> {
  state = { failed: null as string | null };
  static getDerivedStateFromError() {
    return { failed: '' };
  }
  componentDidCatch() {
    this.setState({ failed: this.props.at });
  }
  componentDidUpdate() {
    // Another page may be fine.
    if (this.state.failed && this.state.failed !== this.props.at) this.setState({ failed: null });
  }
  render() {
    if (this.state.failed === null) return this.props.children;
    return (
      <main className="mx-auto max-w-[560px] px-5 py-24">
        <h1 className="font-display text-[clamp(28px,3.1vw,42px)] leading-[1.1] tracking-[-0.03em]">This page did not open</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-ink-2">Your work is saved. Check your connection and open the page again. If it still fails, go back to your projects.</p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="button" onClick={() => window.location.reload()} className="press inline-flex h-11 items-center rounded-[10px] bg-pine px-5 text-[15px] font-semibold text-white hover:bg-pine-deep">
            Open it again
          </button>
          <a href="/projects" className="font-semibold text-pine underline underline-offset-4">
            Go to my projects
          </a>
        </div>
      </main>
    );
  }
}
