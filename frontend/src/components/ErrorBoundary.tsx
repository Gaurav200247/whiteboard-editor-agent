import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches render-time throws so one broken component cannot blank the
 * whole app. React has no hook equivalent — this must be a class.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ErrorBoundary] Render failed:", error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        role="alert"
        className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-background p-6 text-foreground"
      >
        <div className="max-w-md space-y-2 text-center">
          <h1 className="text-lg font-semibold">Something broke</h1>
          <p className="text-sm text-default-500">
            The interface hit an unexpected error. Your board is saved
            locally and should still be there.
          </p>
          <pre className="max-h-40 overflow-auto rounded-lg bg-default-100 p-3 text-left text-xs text-default-600">
            {error.message}
          </pre>
        </div>
        <div className="flex gap-2">
          <button
            onClick={this.handleReset}
            className="rounded-lg bg-accent px-3 py-1.5 text-sm text-accent-foreground transition-colors hover:bg-accent/90"
          >
            Try again
          </button>
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg bg-default-100 px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-default-200"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
