import { createTheme, ThemeProvider } from '@mui/material/styles';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { App } from './App';
import { errorToastStore } from './components/errorToast/errorToastStore';
import { DiscoverPage } from './pages/discover/DiscoverPage';
import { ImportPage } from './pages/import/ImportPage';
import { JobsPage } from './pages/jobs/JobsPage';
import { StatsPage } from './pages/stats/StatsPage';
import { WritePage } from './pages/write/WritePage';
import { initTheme } from './theme';
import './styles.css';

initTheme();

const muiTheme = createTheme();

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      errorToastStore.showError(error);
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      errorToastStore.showError(error);
    },
  }),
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
    <ThemeProvider theme={muiTheme}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<App />}>
              <Route index element={<Navigate to="/jobs" replace />} />
              <Route path="jobs" element={<JobsPage />} />
              <Route path="write" element={<WritePage />} />
              <Route path="import" element={<ImportPage />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="discover" element={<DiscoverPage />} />
              <Route path="*" element={<Navigate to="/jobs" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>
);
