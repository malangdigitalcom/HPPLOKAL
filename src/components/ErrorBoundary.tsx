import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Terjadi kesalahan pada aplikasi:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F9F8F6] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6">
            <h1 className="font-display text-lg font-bold text-stone-900">
              Terjadi Gangguan Koneksi atau Izin Data
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-stone-600 break-words">
              {this.state.message || 'Silakan muat ulang halaman atau masuk kembali.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/login')}
              className="mt-4 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
            >
              Kembali ke Halaman Masuk
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
