import { Component, Fragment, type ReactNode } from "react";

type Failure = "load" | "nowebgl" | "crash";

/** The 3D code itself didn't arrive (offline, or an old file name after a deploy). */
const LOAD = /dynamically imported module|module script failed|Unable to preload|Expected a JavaScript|MIME type/i;

function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

function classify(error: unknown): Failure {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (LOAD.test(message)) return "load";
  return webglAvailable() ? "crash" : "nowebgl";
}

interface Props {
  children: ReactNode;
  /** Classes for the box shown in place of the 3D view, so it keeps the viewer's size. */
  fillClassName: string;
}

interface State {
  failure: Failure | null;
  /** Bumped by "Try again" to mount a fresh copy of the 3D view. */
  attempt: number;
  /** The automatic retry is pending. */
  restarting: boolean;
}

/**
 * Catches anything the 3D view throws and says what actually went wrong: its code didn't load
 * (after a deploy `reloadOnStaleBuild` reloads the page by itself), WebGL really being off, or a
 * one-off crash (one quiet retry, then "Try again").
 */
export class ViewerBoundary extends Component<Props, State> {
  state: State = { failure: null, attempt: 0, restarting: false };
  private retried = false;
  private timer = 0;

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failure: classify(error) };
  }

  componentDidCatch(error: unknown) {
    if (this.state.failure === "crash" && !this.retried) {
      // One quiet retry: a lost or busy graphics context usually works a moment later.
      this.retried = true;
      this.setState({ restarting: true });
      this.timer = window.setTimeout(this.retry, 800);
    }
    console.error("3D view failed:", error);
  }

  componentWillUnmount() {
    window.clearTimeout(this.timer);
  }

  private retry = () => this.setState((s) => ({ failure: null, attempt: s.attempt + 1, restarting: false }));

  render() {
    const { failure, attempt, restarting } = this.state;
    if (failure === null) return <Fragment key={attempt}>{this.props.children}</Fragment>;

    const box = `${this.props.fillClassName} flex-col gap-3`;
    if (failure === "load") {
      return (
        <div className={box} role="status">
          <p>The 3D house couldn't load.</p>
          <button type="button" onClick={() => window.location.reload()} className={BUTTON}>
            Reload the page
          </button>
        </div>
      );
    }
    if (failure === "nowebgl") {
      return (
        <div className={box} role="status">
          <p>The 3D view needs WebGL, which this browser has turned off.</p>
          <button type="button" onClick={this.retry} className={BUTTON}>
            Try again
          </button>
        </div>
      );
    }
    return (
      <div className={box} role="status">
        <p>{restarting ? "Restarting the 3D view…" : "The 3D view stopped."}</p>
        {!restarting && (
          <button type="button" onClick={this.retry} className={BUTTON}>
            Try again
          </button>
        )}
      </div>
    );
  }
}

const BUTTON =
  "inline-flex min-h-11 items-center rounded-md border border-line bg-paper px-4 font-semibold text-ink hover:border-shade";
