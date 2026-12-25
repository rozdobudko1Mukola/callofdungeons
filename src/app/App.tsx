import { RouterProvider, createBrowserRouter } from 'react-router';
import { SessionProvider } from '../data/SessionProvider';
import { ErrorBoundary } from './ErrorBoundary';
import { routes } from './routes';
import { ScreenReporter } from './ScreenReporter';

const router = createBrowserRouter(routes);

export default function App() {
  return (
    <ErrorBoundary>
      <SessionProvider>
        <ScreenReporter router={router} />
        <RouterProvider router={router} />
      </SessionProvider>
    </ErrorBoundary>
  );
}
