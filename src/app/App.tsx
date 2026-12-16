import { RouterProvider, createBrowserRouter } from 'react-router';
import { SessionProvider } from '../data/SessionProvider';
import { routes } from './routes';

const router = createBrowserRouter(routes);

export default function App() {
  return (
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  );
}
