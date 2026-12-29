import { createStudyFlowClient, isStudyFlowApiError } from '@studyflow/sdk';

export const api = createStudyFlowClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001',
  credentials: 'include',
});

export function isUnauthenticated(error: unknown): boolean {
  return isStudyFlowApiError(error) && error.status === 401;
}

export function getErrorMessage(error: unknown): string {
  if (isStudyFlowApiError(error)) {
    const fields = error.details?.fields as Record<string, string[] | undefined> | undefined;
    if (fields) {
      const firstMessage = Object.values(fields)[0]?.[0];
      if (firstMessage) return firstMessage;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Try again.';
}
