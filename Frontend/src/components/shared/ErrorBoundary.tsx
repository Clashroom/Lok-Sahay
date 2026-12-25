import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangleGovIcon, RefreshGovIcon } from '../icons/GovIcons';

export interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('[UI ErrorBoundary]', error.name, info.componentStack?.slice(0, 240));
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        role="alert"
        aria-live="assertive"
        className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-4 sm:p-6"
      >
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 sm:p-8 shadow-sm text-center space-y-5">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center">
            <AlertTriangleGovIcon className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[#0B2545]">
              Something went wrong loading this page
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              This may be caused by a temporary connection issue. Your saved drafts and submitted
              records remain safe.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReset}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshGovIcon className="w-4 h-4" />
              <span>Reload Page</span>
            </button>
          </div>
          <a
            href="/"
            className="inline-block text-xs font-semibold text-slate-600 hover:text-[#0B2545] underline underline-offset-4"
          >
            Return to Home
          </a>
        </div>
      </main>
    );
  }
}
