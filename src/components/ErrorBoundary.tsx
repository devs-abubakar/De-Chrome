import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('De-chrome caught a render error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-3 bg-zinc-950 p-6 text-center text-zinc-100">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="max-w-md text-xs text-zinc-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-2 cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-900 active:scale-95"
          >
            Reload New Tab
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
