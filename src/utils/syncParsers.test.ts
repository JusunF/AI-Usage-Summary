import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeSyncDocumentId,
  parseAnthropicUsageBuckets,
  parseOpenAiUsageBuckets,
} from './syncParsers';

test('makeSyncDocumentId generates deterministic Firestore-safe IDs', () => {
  const id = makeSyncDocumentId('chatgpt', '2026-12-22', 'gpt-4.1-2025-04-14');
  assert.equal(id, 'sync_chatgpt_2026-12-22_gpt-4-1-2025-04-14');
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
});

test('parseOpenAiUsageBuckets merges usage and allocates billed cost accurately', () => {
  const start = Math.floor(Date.UTC(2026, 11, 22) / 1000);
  const records = parseOpenAiUsageBuckets(
    [
      {
        start_time: start,
        results: [
          { model: 'gpt-4.1', input_tokens: 1_000_000, output_tokens: 0, num_model_requests: 15 },
          { model: 'gpt-4.1', input_tokens: 500_000, output_tokens: 100_000, num_model_requests: 5 },
        ],
      },
    ],
    [
      {
        start_time: start,
        results: [{ amount: { value: 4.25, currency: 'usd' } }],
      },
    ],
  );

  assert.equal(records.length, 1);
  assert.equal(records[0].draft.providerId, 'chatgpt');
  assert.equal(records[0].draft.date, '2026-12-22');
  assert.equal(records[0].draft.inputTokens, 1_500_000);
  assert.equal(records[0].draft.outputTokens, 100_000);
  assert.equal(records[0].draft.requests, 20);
  assert.equal(records[0].draft.costUsd, 4.25);
  assert.equal(records[0].draft.costOverridden, true);
  assert.equal(records[0].draft.source, 'api_sync');
});

test('parseAnthropicUsageBuckets aggregates tokens and converts cents to USD', () => {
  const records = parseAnthropicUsageBuckets(
    [
      {
        starting_at: '2026-12-21T00:00:00Z',
        results: [
          {
            model: 'claude-sonnet-4-5',
            uncached_input_tokens: 200_000,
            cache_read_input_tokens: 50_000,
            cache_creation: { ephemeral_5m_input_tokens: 10_000, ephemeral_1h_input_tokens: 0 },
            output_tokens: 40_000,
          },
        ],
      },
    ],
    [
      {
        starting_at: '2026-12-21T00:00:00Z',
        results: [{ amount: '315.5', currency: 'USD' }],
      },
    ],
  );

  assert.equal(records.length, 1);
  assert.equal(records[0].draft.providerId, 'claude');
  assert.equal(records[0].draft.date, '2026-12-21');
  assert.equal(records[0].draft.inputTokens, 260_000);
  assert.equal(records[0].draft.outputTokens, 40_000);
  assert.equal(records[0].draft.costUsd, 3.155);
  assert.equal(records[0].draft.costOverridden, true);
  assert.equal(records[0].draft.source, 'api_sync');
});

test('parsers skip zero-activity buckets cleanly', () => {
  const records = parseAnthropicUsageBuckets(
    [{ starting_at: '2026-12-21T00:00:00Z', results: [{ model: 'claude-sonnet-4-5' }] }],
    [],
  );
  assert.equal(records.length, 0);
});
