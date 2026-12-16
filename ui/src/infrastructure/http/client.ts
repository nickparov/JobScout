import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import { circuitBreakerRegistry } from './circuitBreaker';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 300;

type RetryConfig = InternalAxiosRequestConfig & {
  retryCount?: number;
};

const api: AxiosInstance = axios.create({
  baseURL: API_BASE,
  headers: { Accept: 'application/json' },
});

// Request interceptor: check circuit breaker before each attempt.
api.interceptors.request.use((config) => {
  const retryConfig = config as RetryConfig;
  // Retries share the same logical call; only the first attempt checks the breaker.
  if ((retryConfig.retryCount ?? 0) === 0) {
    circuitBreakerRegistry.forPath(config.url ?? '').assertCanRequest();
  }
  return config;
});

// Response interceptor: record success or failure, then retry if needed.
api.interceptors.response.use(
  (response) => {
    const path = response.config.url ?? '';
    circuitBreakerRegistry.forPath(path).recordSuccess();
    return response;
  },
  async (error: AxiosError<{ error?: string }>) => {
    const config = error.config as RetryConfig | undefined;
    if (!config) {
      throw toRequestError(error);
    }

    const path = config.url ?? '';
    const attempt = config.retryCount ?? 0;

    if (shouldRetry(error) && attempt < MAX_ATTEMPTS - 1) {
      config.retryCount = attempt + 1;
      await sleep(BASE_DELAY_MS * 2 ** attempt);
      return api.request(config);
    }

    // One failure per logical call (after retries exhausted or non-retryable).
    circuitBreakerRegistry.forPath(path).recordFailure();
    throw toRequestError(error);
  }
);

function shouldRetry(error: AxiosError): boolean {
  if (!error.response) return true; // network / timeout
  const status = error.response.status;
  return status === 429 || status >= 500;
}

function toRequestError(error: AxiosError<{ error?: string }>): Error {
  const fromBody = error.response?.data?.error;
  if (fromBody) return new Error(fromBody);
  if (error.response) {
    return new Error(`Request failed (${error.response.status})`);
  }
  return new Error(error.message || 'Request failed');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

type RequestInitLike = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

/** Shared JSON request helper for UI repositories. */
export async function request<T>(
  path: string,
  init?: RequestInitLike
): Promise<T> {
  const config: AxiosRequestConfig = {
    url: path,
    method: init?.method ?? 'GET',
    headers: init?.headers,
    data: init?.body,
  };

  const response = await api.request<T>(config);
  if (response.status === 204) {
    return undefined as T;
  }
  return response.data;
}

/** Multipart upload helper (single `file` field). */
export async function postMultipartFile<T>(
  path: string,
  file: File
): Promise<T> {
  const body = new FormData();
  body.append('file', file);

  const response = await api.post<T>(path, body);
  return response.data;
}
