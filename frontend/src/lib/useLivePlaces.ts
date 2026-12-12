import type { PlaceStatus } from "./types";
import { useLiveTopic } from "./useLiveTopic";

/** The crowd snapshot, kept live over the WebSocket. */
export function useLivePlaces() {
  const { data, live, error, refetch } = useLiveTopic<PlaceStatus[]>("/api/places", "/topic/places");
  return { places: data, live, error, refetch };
}
