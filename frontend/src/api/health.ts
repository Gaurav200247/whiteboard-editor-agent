import { BASE_URL } from "./BASE_URL";

export interface HealthResponse {
  status: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${BASE_URL}/health`);
  if (!res.ok) {
    throw new Error(`Server returned ${res.status}`);
  }
  return res.json();
}

export const healthQueryOptions = {
  queryKey: ["health"],
  queryFn: fetchHealth,
  refetchInterval: 60_000,
} as const;
