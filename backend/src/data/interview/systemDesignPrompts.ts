import type { DesignPrompt } from '../../shared/interview/types.js';

export const systemDesignPrompts: DesignPrompt[] = [
  {
    id: 'url-shortener', title: 'Design a URL Shortener at 50K RPS',
    brief: 'Design a service that creates short links and redirects readers. Let link owners expire links and view basic click counts.',
    targets: ['50,000 peak redirects per second', 'p95 redirects within 80 ms', '99.95% redirect availability'],
    checkpoints: ['Create and redirect API contracts', 'Identifier uniqueness and expiry', 'Hot links and cache expiry', 'Behavior during a data store outage'],
    capacity: { dailyUsers: 10_000_000, readsPerUser: 72, writesPerUser: 0.2, payloadBytes: 350, peakMultiplier: 6 },
  },
  {
    id: 'distributed-rate-limiter', title: 'Design a Distributed Rate Limiter',
    brief: 'Enforce per-account request budgets across several points of presence. Customers should be able to read their limits and usage.',
    targets: ['250,000 checks per second', 'p99 decision latency within 10 ms', 'Policy changes visible within 30 seconds'],
    checkpoints: ['Decision and policy APIs', 'Counter key, interval and clock assumptions', 'Hot accounts and regional coordination', 'Failure policy when a counter store is unavailable'],
    capacity: { dailyUsers: 8_000_000, readsPerUser: 300, writesPerUser: 300, payloadBytes: 100, peakMultiplier: 9 },
  },
  {
    id: 'collaborative-editor', title: 'Design a Real-Time Collaborative Code Editor',
    brief: 'Let small teams edit the same document, see presence, reconnect, and replay saved versions.',
    targets: ['100,000 concurrent connections', 'p95 edit propagation within 150 ms in-region', 'Support offline reconnect'],
    checkpoints: ['Session and edit protocol', 'Document history and conflict handling', 'Large rooms and slow clients', 'Reconnect and snapshot recovery'],
    capacity: { dailyUsers: 900_000, readsPerUser: 90, writesPerUser: 150, payloadBytes: 180, peakMultiplier: 7 },
  },
  {
    id: 'notification-fanout', title: 'Design a Notification Fan-Out Pipeline',
    brief: 'Deliver product updates over in-app, email, and push channels while respecting audience preferences and quiet hours.',
    targets: ['20 million deliveries per day', 'Routine events delivered within 60 seconds', 'Priority notifications within 10 seconds'],
    checkpoints: ['Publishing and subscription APIs', 'Preferences, delivery state and idempotency', 'Fan-out spikes and provider throughput', 'Retry, dead-letter and deduplication policies'],
    capacity: { dailyUsers: 5_000_000, readsPerUser: 9, writesPerUser: 4, payloadBytes: 550, peakMultiplier: 15 },
  },
  {
    id: 'photo-delivery', title: 'Design a Photo Upload and Delivery Service',
    brief: 'Let users upload photos, share albums, and view responsive thumbnails from mobile clients.',
    targets: ['10 million uploads per day', 'p95 thumbnail retrieval within 120 ms', 'Retain originals for one year'],
    checkpoints: ['Upload authorization and retrieval API', 'Metadata and blob lifecycle', 'Derivative generation and CDN coverage', 'Partial uploads, retries and visibility changes'],
    capacity: { dailyUsers: 5_000_000, readsPerUser: 28, writesPerUser: 2, payloadBytes: 750_000, peakMultiplier: 5 },
  },
  {
    id: 'inventory-reservation', title: 'Design a Ticket Inventory Reservation Service',
    brief: 'Support short-lived holds on limited event inventory, confirm a hold, and return abandoned tickets to sale.',
    targets: ['25,000 peak reservation attempts per second', 'No overselling', 'Holds expire after five minutes'],
    checkpoints: ['Availability, hold and confirmation APIs', 'Inventory state and concurrent writes', 'Demand spikes on a single event', 'Expiry, retries and reconciliation'],
    capacity: { dailyUsers: 4_000_000, readsPerUser: 24, writesPerUser: 4, payloadBytes: 500, peakMultiplier: 14 },
  },
  {
    id: 'metrics-stream', title: 'Design an Application Metrics Pipeline',
    brief: 'Collect metrics from customer applications, aggregate time windows, and serve recent time series to dashboards.',
    targets: ['1 million samples per second at peak', 'Recent data visible within 15 seconds', 'Thirty days of detailed retention'],
    checkpoints: ['Ingestion and time-range queries', 'Series identity and time buckets', 'High-cardinality dimensions', 'Late data, retries and regional outages'],
    capacity: { dailyUsers: 500_000, readsPerUser: 500, writesPerUser: 5400, payloadBytes: 120, peakMultiplier: 32 },
  },
  {
    id: 'offline-sync', title: 'Design an Offline-Friendly Notes Sync Service',
    brief: 'Keep notes synchronized across multiple devices, including edits made while a device is offline.',
    targets: ['2 million daily active users', 'p95 sync within two seconds for online devices', 'Support 30 days of offline work'],
    checkpoints: ['Sync cursors and deletion semantics', 'Version metadata and conflicts', 'Batching and incremental catch-up', 'Lost writes, repeated delivery and recovery'],
    capacity: { dailyUsers: 2_000_000, readsPerUser: 45, writesPerUser: 12, payloadBytes: 1200, peakMultiplier: 8 },
  },
];
