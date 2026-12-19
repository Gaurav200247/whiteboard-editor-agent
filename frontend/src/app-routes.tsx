import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import App from './App.tsx';

const HomePage = lazy(() => import('./features/home').then((m) => ({ default: m.HomePage })));

const AppRoutes = () => (
  <BrowserRouter>
    <Routes>
      <Route
        path="/home"
        element={
          <Suspense fallback={null}>
            <HomePage />
          </Suspense>
        }
      />
      <Route path="*" element={<App />} />
    </Routes>
  </BrowserRouter>
);

export default AppRoutes;
