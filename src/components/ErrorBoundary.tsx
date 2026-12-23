import React from 'react';
import { RefreshCw } from 'lucide-react';
import { VelvoraLogo } from './VelvoraBrand';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering issue occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('VELVORA UI error boundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F7F9] px-6 text-center text-[#0F141E] dark:bg-[#0B0E14] dark:text-[#F1F4F9]">
        <VelvoraLogo size={48} />
        <h1 className="mt-5 font-display text-xl font-semibold tracking-tight">
          Something interrupted VELVORA
        </h1>
        <p className="mt-2 max-w-sm text-sm text-[#5C6575] dark:text-[#8E98AA]">
          {this.state.message}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2451F5] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF]"
        >
          <RefreshCw className="h-4 w-4" />
          Reload app
        </button>
      </div>
    );
  }
}
