"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { scValToNative } from "@stellar/stellar-sdk";
import { getSorobanClient } from "@/lib/contracts/stellar";
import type { ChainEvent, EventType } from "@/types";

/**
 * Polls the Soroban RPC `getEvents` endpoint at a configurable interval,
 * filtered by contract ID, and returns a live-updated list of typed events.
 *
 * ## Approach
 *
 * Soroban RPC does not yet support WebSocket-based event streaming. Instead,
 * we use **long-polling via `getEvents`** with a cursor-based approach:
 *
 * 1. On mount, we fetch events from the latest ledger.
 * 2. Every `intervalMs` (default 5000ms), we call `getEvents` with
 *    `startLedger = lastSeenLedger + 1` to get new events only.
 * 3. New events are deduplicated by their unique event ID and appended
 *    to the state.
 * 4. The `latestEvent` state is updated whenever new events arrive, which
 *    pages can use to trigger data re-fetches.
 *
 * This is the standard pattern for Soroban event streaming until WebSocket
 * support is available.
 */
export function useEventStream(
  contractId: string,
  intervalMs: number = 5000,
) {
  const [events, setEvents] = useState<ChainEvent[]>([]);
  const [latestEvent, setLatestEvent] = useState<ChainEvent | null>(null);
  const lastSeenLedger = useRef<number>(0);
  const seenIds = useRef<Set<string>>(new Set());

  const fetchEvents = useCallback(async () => {
    if (!contractId) return;

    try {
      const server = getSorobanClient();

      // Use startLedger for ledger-range mode (cursor mode not needed).
      // On first call, use a recent ledger so we don't fetch all history.
      if (lastSeenLedger.current === 0) {
        try {
          const ledger = await server.getLatestLedger();
          // Request the current ledger on the first poll. Starting from an
          // arbitrary old ledger is invalid once the RPC prunes its history.
          lastSeenLedger.current = Math.max(ledger.sequence - 1, 0);
        } catch {
          // Try again on the next interval instead of querying ledger 1,
          // which public RPC servers no longer retain.
          return;
        }
      }

      const response = await server.getEvents({
        startLedger: lastSeenLedger.current + 1,
        filters: [{ contractIds: [contractId] }],
        limit: 50,
      });

      if (!response.events || response.events.length === 0) return;

      const newEvents: ChainEvent[] = [];

      for (const evt of response.events) {
        const id = `${evt.ledger}-${evt.txHash}-${evt.transactionIndex}-${evt.operationIndex}`;
        if (seenIds.current.has(id)) continue;
        seenIds.current.add(id);

        const topicStrs = evt.topic.map((t) => {
          try {
            return String(scValToNative(t));
          } catch {
            return String(t);
          }
        });
        const topicJoined = topicStrs.join(",");
        const eventType = parseEventType(topicJoined);

        let valueStr = "";
        try {
          valueStr = String(scValToNative(evt.value));
        } catch {
          valueStr = String(evt.value);
        }

        newEvents.push({
          id,
          type: eventType,
          bountyId: parseBountyId(topicJoined),
          timestamp: evt.ledger,
          data: { topics: topicJoined, value: valueStr },
        });
      }

      if (newEvents.length > 0) {
        setEvents((prev) => [...prev, ...newEvents]);
        setLatestEvent(newEvents[newEvents.length - 1]!);
      }

      const maxLedger = Math.max(
        ...response.events.map((e) => e.ledger),
        lastSeenLedger.current,
      );
      lastSeenLedger.current = maxLedger;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const ledgerRange = message.match(
        /startLedger must be within the ledger range:\s*\d+\s*-\s*(\d+)/,
      );
      if (ledgerRange?.[1]) {
        // The RPC has pruned the cursor's ledger range. Resume at its newest
        // retained ledger on the next poll rather than continually failing.
        lastSeenLedger.current = Math.max(Number(ledgerRange[1]) - 1, 0);
      }
      console.warn("Event stream poll failed:", err);
    }
  }, [contractId]);

  useEffect(() => {
    (async () => {
      await fetchEvents();
    })();
    const timer = setInterval(fetchEvents, intervalMs);
    return () => clearInterval(timer);
  }, [fetchEvents, intervalMs]);

  const clear = useCallback(() => {
    setEvents([]);
    setLatestEvent(null);
    lastSeenLedger.current = 0;
    seenIds.current.clear();
  }, []);

  return { events, latestEvent, clear };
}

function parseEventType(raw: string): EventType {
  const lower = raw.toLowerCase();
  if (lower.includes("created")) return "bounty_created";
  if (lower.includes("funded")) return "bounty_funded";
  if (lower.includes("submitted")) return "work_submitted";
  if (lower.includes("approved")) return "work_approved";
  if (lower.includes("dispute")) return "dispute_raised";
  if (lower.includes("resolved")) return "dispute_resolved";
  if (lower.includes("cancelled")) return "bounty_cancelled";
  if (lower.includes("badge")) return "badge_minted";
  return "bounty_created";
}

function parseBountyId(raw: string): number {
  const num = parseInt(raw.replace(/\D/g, ""), 10);
  return isNaN(num) ? 0 : num;
}
