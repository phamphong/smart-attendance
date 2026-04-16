export interface ApiResponse<T> {
  data: T;
  meta?: {
    total?: number;
    cursor?: string;
    hasMore?: boolean;
  };
  error?: null;
}

export interface ApiError {
  data: null;
  meta?: null;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResult<T> = ApiResponse<T> | ApiError;
