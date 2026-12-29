/* global TextEncoder, ReadableStream, Response */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudyFlowClient, isStudyFlowApiError, RUN_EVENT_NAMES } from '../dist/index.js';

function sseResponse(frames) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(frames));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

function frame(id, event, data) {
  return `id: ${id}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

test('subscribeRun delivers known events, ignores unknown events, and stops at the terminal event', async () => {
  const received = [];
  let closed = false;
  const body =
    ': ping\n\n' +
    frame(1, 'run.started', {
      runId: 'run_1',
      agent: 'tutor',
      startedAt: '2026-12-29T00:00:00Z',
    }) +
    frame(2, 'message.delta', { runId: 'run_1', textDelta: 'Hello' }) +
    frame(3, 'future.event', { runId: 'run_1', payload: true }) +
    frame(4, 'run.completed', {
      runId: 'run_1',
      status: 'SUCCEEDED',
      finishedAt: '2026-12-29T00:00:01Z',
    }) +
    frame(5, 'message.delta', { runId: 'run_1', textDelta: 'must not arrive' });

  const client = createStudyFlowClient({
    baseUrl: 'http://api.test',
    reconnect: false,
    fetch: async () => sseResponse(body),
  });

  await client.runs.subscribe('run_1', {
    reconnect: false,
    onEvent: (event) => received.push(event),
    onClose: () => {
      closed = true;
    },
  });

  assert.deepEqual(
    received.map((event) => event.event),
    ['run.started', 'message.delta', 'run.completed']
  );
  assert.equal(received[1].data.textDelta, 'Hello');
  assert.equal(closed, true);
});

test('subscribeRun reconnects with Last-Event-ID and deduplicates an already seen id', async () => {
  const calls = [];
  const bodies = [
    frame(1, 'run.started', {
      runId: 'run_2',
      agent: 'explainer',
      startedAt: '2026-12-29T00:00:00Z',
    }),
    frame(1, 'run.started', {
      runId: 'run_2',
      agent: 'explainer',
      startedAt: '2026-12-29T00:00:00Z',
    }) +
      frame(2, 'message.delta', { runId: 'run_2', textDelta: 'Resumed' }) +
      frame(3, 'run.completed', {
        runId: 'run_2',
        status: 'SUCCEEDED',
        finishedAt: '2026-12-29T00:00:02Z',
      }),
  ];

  const client = createStudyFlowClient({
    baseUrl: 'http://api.test',
    fetch: async (url, init) => {
      calls.push({
        url,
        lastEventId: init.headers['Last-Event-ID'] ?? null,
      });
      const body = bodies.shift();
      if (!body) throw new Error('unexpected extra fetch');
      return sseResponse(body);
    },
  });

  const events = [];
  const reconnects = [];
  await client.runs.subscribe('run_2', {
    reconnect: true,
    reconnectDelayMs: 1,
    onEvent: (event) => events.push(event),
    onReconnect: (info) => reconnects.push(info),
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].lastEventId, null);
  assert.equal(calls[1].lastEventId, '1');
  assert.deepEqual(reconnects, [{ attempt: 1, lastEventId: '1' }]);
  assert.deepEqual(
    events.map((event) => `${event.id}:${event.event}`),
    ['1:run.started', '2:message.delta', '3:run.completed']
  );
});

test('subscribeRun maps non-2xx responses to StudyFlowApiError', async () => {
  const client = createStudyFlowClient({
    baseUrl: 'http://api.test',
    fetch: async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 'DEPENDENCY_UNAVAILABLE',
            message: 'AI service unavailable.',
            retryable: true,
          },
          meta: { requestId: 'req-1' },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  await assert.rejects(
    () => client.runs.subscribe('run_missing', { onEvent: () => undefined }),
    (error) => {
      assert.equal(isStudyFlowApiError(error), true);
      assert.equal(error.code, 'DEPENDENCY_UNAVAILABLE');
      assert.equal(error.status, 503);
      assert.equal(error.retryable, true);
      assert.equal(error.requestId, 'req-1');
      return true;
    }
  );
});

test('runs.create sends Idempotency-Key and unwraps the data envelope', async () => {
  let captured;
  const run = {
    id: 'run_3',
    workspaceId: 'ws_1',
    agent: 'tutor',
    policy: 'ask',
    status: 'RUNNING',
    createdAt: '2026-12-29T00:00:00Z',
  };
  const client = createStudyFlowClient({
    baseUrl: 'http://api.test',
    fetch: async (url, init) => {
      captured = { url, init };
      return new Response(JSON.stringify({ data: run, meta: { requestId: 'req-3' } }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  const result = await client.runs.create(
    { workspaceId: 'ws_1', agent: 'tutor', input: 'Explain ATP synthase.' },
    { idempotencyKey: 'idem-3' }
  );
  assert.deepEqual(result, run);
  assert.equal(captured.url, 'http://api.test/v1/runs');
  assert.equal(captured.init.method, 'POST');
  assert.equal(captured.init.headers['Idempotency-Key'], 'idem-3');
  assert.equal(JSON.parse(captured.init.body).input, 'Explain ATP synthase.');
});

test('SDK exports the canonical event names and terminal event set', () => {
  assert.deepEqual(RUN_EVENT_NAMES, [
    'run.started',
    'message.delta',
    'tool.call',
    'tool.result',
    'tool.approval.required',
    'tool.approval.resolved',
    'citation',
    'run.completed',
    'run.failed',
    'run.cancelled',
  ]);
});

test('documents content, chunk, and reindex methods use the contracted paths', async () => {
  const calls = [];
  const client = createStudyFlowClient({
    baseUrl: 'http://api.test',
    fetch: async (url, init) => {
      calls.push({ url, method: init.method });
      return new Response(JSON.stringify({ data: {}, meta: { requestId: 'req-doc' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  await client.documents.content('doc_1');
  await client.documents.chunk('doc_1', 'chk_2');
  await client.documents.reindex('doc_1');

  assert.deepEqual(calls, [
    { url: 'http://api.test/v1/documents/doc_1/content', method: 'GET' },
    { url: 'http://api.test/v1/documents/doc_1/chunks/chk_2', method: 'GET' },
    { url: 'http://api.test/v1/documents/doc_1/reindex', method: 'POST' },
  ]);
});
