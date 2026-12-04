import { useQuery } from "@tanstack/react-query";
import { getDashboard } from "../api/dashboard";
import { listProtocols } from "../api/protocols";
import { protocolsKey } from "./useProtocols";

export const dashboardKey = ["dashboard"] as const;

/** How many protocols Home reads to count them: one page, newest first. */
export const HOME_PROTOCOL_PAGE_SIZE = 200;

/** Home's summary. Loaded when Home opens and on Refresh only — no automatic refresh. */
export function useDashboard(enabled: boolean) {
  return useQuery({
    queryKey: dashboardKey,
    queryFn: getDashboard,
    enabled,
    retry: false, // a 502 or 403 is an answer to show, not a blip to retry silently
    refetchOnWindowFocus: false,
  });
}

/**
 * Home's Protocols card. The key has the Protocols tab's shape, so an upload or retire (which invalidates ["protocols"])
 * refreshes it too.
 */
export function useHomeProtocols(enabled: boolean) {
  return useQuery({
    queryKey: [...protocolsKey, "list", 0, HOME_PROTOCOL_PAGE_SIZE],
    queryFn: () => listProtocols(0, HOME_PROTOCOL_PAGE_SIZE),
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
