import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { App } from './App';
import { ImportPage } from './pages/import/ImportPage';
import { JobsPage } from './pages/jobs/JobsPage';
import { OpsPage } from './pages/ops/OpsPage';
import { StatsPage } from './pages/stats/StatsPage';
import { WritePage } from './pages/write/WritePage';
import { initTheme } from './theme';
import './styles.css';

initTheme();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: 1,
    },
  },
});

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<App />}>
            <Route index element={<Navigate to="/jobs" replace />} />
            <Route path="jobs" element={<JobsPage />} />
            <Route path="write" element={<WritePage />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="ops" element={<OpsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
);
