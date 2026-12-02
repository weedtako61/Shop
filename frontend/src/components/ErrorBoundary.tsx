import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props { children: ReactNode; }
interface State { hasError: boolean; }
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };
  static getDerivedStateFromError(): State { return { hasError: true }; }
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Ошибка интерфейса AUTOFIT', error.name, info.componentStack);
  }
  render(): ReactNode {
    if (this.state.hasError) return <main className="mx-auto max-w-xl px-5 py-24 text-center"><h1 className="text-2xl font-semibold">Что-то пошло не так</h1><p className="mt-3 text-muted">Обновите страницу, чтобы продолжить покупки.</p><button onClick={() => window.location.reload()} className="mt-6 rounded-lg bg-accent px-5 py-3 font-semibold text-white">Обновить страницу</button></main>;
    return this.props.children;
  }
}
