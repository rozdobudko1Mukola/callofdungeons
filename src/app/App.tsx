import { RouterProvider, createBrowserRouter } from 'react-router';
import { SessionProvider } from '../data/SessionProvider';
import { ErrorBoundary } from './ErrorBoundary';
import { routes } from './routes';

const router = createBrowserRouter(routes);

export default function App() {
  return (
    <ErrorBoundary>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </ErrorBoundary>
  );
}
