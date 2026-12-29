import type { NestExpressApplication } from '@nestjs/platform-express';
import { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';

interface RegisteredUser {
  email: string;
  token: string;
  id: string;
}

describe('StudyFlow API (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let sequence = 0;

  function nextEmail(prefix = 'user'): string {
    sequence += 1;
    return `${prefix}-${Date.now()}-${sequence}@example.test`;
  }

  async function registerUser(displayName = 'Test User'): Promise<RegisteredUser> {
    const email = nextEmail();
    const response = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ email, password: 'password123', displayName })
      .expect(201);
    return {
      email,
      token: response.body.data.token as string,
      id: response.body.data.user.id as string,
    };
  }

  function auth(token: string): { Authorization: string } {
    return { Authorization: `Bearer ${token}` };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.aiRun.deleteMany();
    await prisma.note.deleteMany();
    await prisma.document.deleteMany();
    await prisma.collection.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('health', () => {
    it('reports liveness and echoes request ids', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/health/live')
        .set('X-Request-Id', 'test-request-123')
        .expect(200);
      expect(response.body.data).toEqual({ status: 'ok' });
      expect(response.body.meta.requestId).toBe('test-request-123');
      expect(response.headers['x-request-id']).toBe('test-request-123');
    });

    it('reports readiness including postgres', async () => {
      const response = await request(app.getHttpServer()).get('/v1/health/ready').expect(200);
      expect(response.body.data).toEqual({ status: 'ok', dependencies: { postgres: 'ok' } });
      expect(typeof response.body.meta.requestId).toBe('string');
    });

    it('returns the error envelope for unknown routes', async () => {
      const response = await request(app.getHttpServer()).get('/v1/does-not-exist').expect(404);
      expect(response.body.error).toMatchObject({ code: 'NOT_FOUND', retryable: false });
      expect(typeof response.body.meta.requestId).toBe('string');
    });
  });

  describe('auth', () => {
    it('registers a user, sets an httpOnly cookie, and authenticates via bearer or cookie', async () => {
      const email = nextEmail('alice');
      const response = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          email: `  ${email.toUpperCase()}  `,
          password: 'password123',
          displayName: 'Alice',
        })
        .expect(201);

      expect(response.body.data.user).toMatchObject({
        email,
        displayName: 'Alice',
      });
      expect(response.body.data.user.id).toMatch(/^usr_/);
      expect(response.body.data.user.passwordHash).toBeUndefined();
      expect(typeof response.body.data.token).toBe('string');

      const setCookie = response.headers['set-cookie'] as unknown as string[];
      expect(setCookie[0]).toContain('studyflow_session=');
      expect(setCookie[0]).toContain('HttpOnly');
      const cookiePair = setCookie[0]!.split(';')[0]!;

      const meBearer = await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set(auth(response.body.data.token))
        .expect(200);
      expect(meBearer.body.data.email).toBe(email);

      const meCookie = await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Cookie', cookiePair)
        .expect(200);
      expect(meCookie.body.data.email).toBe(email);

      const meAnonymous = await request(app.getHttpServer()).get('/v1/auth/me').expect(401);
      expect(meAnonymous.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects duplicate emails with 409 CONFLICT', async () => {
      const user = await registerUser();
      const response = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ email: user.email, password: 'password123', displayName: 'Clone' })
        .expect(409);
      expect(response.body.error.code).toBe('CONFLICT');
    });

    it('rejects invalid registration payloads with 422 VALIDATION_FAILED', async () => {
      const response = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ email: 'not-an-email', password: 'short' })
        .expect(422);
      expect(response.body.error.code).toBe('VALIDATION_FAILED');
      const fields = response.body.error.details.fields as Record<string, string[]>;
      expect(fields.email).toBeDefined();
      expect(fields.password).toBeDefined();
      expect(fields.displayName).toBeDefined();
    });

    it('logs in, rejects wrong passwords, and revokes sessions on logout', async () => {
      const user = await registerUser('Bob');
      const wrong = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: user.email, password: 'wrong-password' })
        .expect(401);
      expect(wrong.body.error.code).toBe('UNAUTHENTICATED');
      expect(wrong.body.error.message).toBe('Invalid email or password.');

      const login = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: user.email, password: 'password123' })
        .expect(200);
      const loginToken = login.body.data.token as string;
      expect(loginToken).not.toBe(user.token);

      await request(app.getHttpServer()).post('/v1/auth/logout').set(auth(loginToken)).expect(204);

      await request(app.getHttpServer()).get('/v1/auth/me').set(auth(loginToken)).expect(401);
      // The earlier registration session remains valid.
      await request(app.getHttpServer()).get('/v1/auth/me').set(auth(user.token)).expect(200);
    });
  });

  describe('workspaces, collections, and notes', () => {
    let owner: RegisteredUser;
    let outsider: RegisteredUser;
    let workspaceId: string;
    let collectionId: string;
    let noteId: string;
    let otherWorkspaceId: string;

    beforeAll(async () => {
      owner = await registerUser('Owner');
      outsider = await registerUser('Outsider');
    });

    it('creates a workspace with the caller as OWNER', async () => {
      const response = await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(owner.token))
        .send({ name: '  Cell Biology  ', description: 'Semester notes' })
        .expect(201);
      expect(response.body.data).toMatchObject({
        name: 'Cell Biology',
        description: 'Semester notes',
        role: 'OWNER',
      });
      expect(response.body.data.id).toMatch(/^ws_/);
      workspaceId = response.body.data.id as string;
    });

    it('lists workspaces per membership and enforces access control', async () => {
      const ownerList = await request(app.getHttpServer())
        .get('/v1/workspaces')
        .set(auth(owner.token))
        .expect(200);
      expect(ownerList.body.data.map((w: { id: string }) => w.id)).toContain(workspaceId);

      const outsiderList = await request(app.getHttpServer())
        .get('/v1/workspaces')
        .set(auth(outsider.token))
        .expect(200);
      expect(outsiderList.body.data).toEqual([]);

      await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}`)
        .set(auth(outsider.token))
        .expect(403);
      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}`)
        .set(auth(outsider.token))
        .send({ name: 'Hijacked' })
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}`)
        .set(auth(outsider.token))
        .expect(403);
      await request(app.getHttpServer())
        .get('/v1/workspaces/ws_doesnotexist')
        .set(auth(owner.token))
        .expect(404);
    });

    it('updates a workspace and lists members', async () => {
      const updated = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}`)
        .set(auth(owner.token))
        .send({ name: 'Molecular Cell Biology' })
        .expect(200);
      expect(updated.body.data.name).toBe('Molecular Cell Biology');
      expect(updated.body.data.description).toBe('Semester notes');

      const members = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(owner.token))
        .expect(200);
      expect(members.body.data).toHaveLength(1);
      expect(members.body.data[0]).toMatchObject({
        role: 'OWNER',
        user: { email: owner.email, displayName: 'Owner' },
      });
    });

    it('validates workspace payloads', async () => {
      const response = await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(owner.token))
        .send({ name: '   ' })
        .expect(422);
      expect(response.body.error.code).toBe('VALIDATION_FAILED');
      expect(response.body.error.details.fields.name).toBeDefined();
    });

    it('supports collection CRUD scoped to the workspace', async () => {
      const created = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/collections`)
        .set(auth(owner.token))
        .send({ name: 'Chapter 4', description: 'Respiration' })
        .expect(201);
      expect(created.body.data.id).toMatch(/^col_/);
      expect(created.body.data.workspaceId).toBe(workspaceId);
      collectionId = created.body.data.id as string;

      const list = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/collections`)
        .set(auth(owner.token))
        .expect(200);
      expect(list.body.data).toHaveLength(1);

      const updated = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/collections/${collectionId}`)
        .set(auth(owner.token))
        .send({ name: 'Chapter 4 — Respiration' })
        .expect(200);
      expect(updated.body.data.name).toBe('Chapter 4 — Respiration');

      await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/collections`)
        .set(auth(outsider.token))
        .send({ name: 'No access' })
        .expect(403);

      const other = await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(owner.token))
        .send({ name: 'Other Workspace' })
        .expect(201);
      otherWorkspaceId = other.body.data.id as string;

      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${otherWorkspaceId}/collections/${collectionId}`)
        .set(auth(owner.token))
        .send({ name: 'Cross-workspace' })
        .expect(404);
    });

    it('creates, reads, lists, and updates notes with optimistic concurrency', async () => {
      const created = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(owner.token))
        .send({
          title: 'ATP synthase',
          content: '# ATP synthase\n\nRotates to synthesize ATP.',
          collectionId,
        })
        .expect(201);
      expect(created.body.data).toMatchObject({
        workspaceId,
        collectionId,
        title: 'ATP synthase',
        content: '# ATP synthase\n\nRotates to synthesize ATP.',
        version: 1,
        createdById: owner.id,
        updatedById: null,
      });
      expect(created.body.data.id).toMatch(/^note_/);
      noteId = created.body.data.id as string;

      const invalidCollection = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(owner.token))
        .send({ title: 'Broken ref', collectionId: 'col_missing' })
        .expect(422);
      expect(invalidCollection.body.error.details.fields.collectionId).toBeDefined();

      const list = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(owner.token))
        .expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].content).toBeUndefined();
      expect(list.body.data[0].title).toBe('ATP synthase');

      const filtered = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?collectionId=${collectionId}`)
        .set(auth(owner.token))
        .expect(200);
      expect(filtered.body.data).toHaveLength(1);

      const fetched = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .expect(200);
      expect(fetched.body.data.content).toContain('Rotates');

      const updated = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .send({ title: 'ATP synthase (updated)', version: 1 })
        .expect(200);
      expect(updated.body.data.version).toBe(2);
      expect(updated.body.data.updatedById).toBe(owner.id);
      expect(updated.body.data.content).toContain('Rotates');

      const stale = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .send({ title: 'Stale write', version: 1 })
        .expect(409);
      expect(stale.body.error.code).toBe('CONFLICT');
      expect(stale.body.error.details).toEqual({ currentVersion: 2, expectedVersion: 1 });

      const cleared = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .send({ collectionId: null, version: 2 })
        .expect(200);
      expect(cleared.body.data.collectionId).toBeNull();
      expect(cleared.body.data.version).toBe(3);

      const withoutVersion = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .send({ content: 'Updated without version check' })
        .expect(200);
      expect(withoutVersion.body.data.version).toBe(4);
    });

    it('enforces workspace isolation and role checks on notes', async () => {
      await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(outsider.token))
        .expect(403);

      await request(app.getHttpServer())
        .get(`/v1/workspaces/${otherWorkspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .expect(404);

      const validation = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(owner.token))
        .send({ title: '', content: 123 })
        .expect(422);
      expect(validation.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('deletes notes, collections, and workspaces with cascading cleanup', async () => {
      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(outsider.token))
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .expect(204);
      await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes/${noteId}`)
        .set(auth(owner.token))
        .expect(404);

      // Notes in a deleted collection are kept and become uncategorized.
      const tempNote = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(owner.token))
        .send({ title: 'Kept note', collectionId })
        .expect(201);
      const tempNoteId = tempNote.body.data.id as string;

      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/collections/${collectionId}`)
        .set(auth(owner.token))
        .expect(204);

      const kept = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes/${tempNoteId}`)
        .set(auth(owner.token))
        .expect(200);
      expect(kept.body.data.collectionId).toBeNull();

      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}`)
        .set(auth(owner.token))
        .expect(204);
      await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}`)
        .set(auth(owner.token))
        .expect(404);

      const remainingNotes = await prisma.note.count({ where: { workspaceId } });
      expect(remainingNotes).toBe(0);
    });
  });

  describe('agent runs', () => {
    let owner: RegisteredUser;
    let outsider: RegisteredUser;
    let workspaceId: string;
    const originalFetch = globalThis.fetch;
    let fetchMock: jest.Mock;

    function jsonResponse(data: unknown, status = 200): Response {
      return new Response(JSON.stringify({ data, meta: { requestId: 'ai-req' } }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    async function createRunRow(
      overrides: Partial<Prisma.AiRunUncheckedCreateInput> = {}
    ): Promise<string> {
      const id = `run_test_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      await prisma.aiRun.create({
        data: {
          id,
          workspaceId,
          userId: owner.id,
          agent: 'tutor',
          policy: 'ask',
          status: 'RUNNING',
          input: 'Test input',
          ...overrides,
        },
      });
      return id;
    }

    beforeAll(async () => {
      owner = await registerUser('Run Owner');
      outsider = await registerUser('Run Outsider');
      const response = await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(owner.token))
        .send({ name: 'Run Workspace' })
        .expect(201);
      workspaceId = response.body.data.id as string;
    });

    beforeEach(() => {
      fetchMock = jest.fn();
      globalThis.fetch = fetchMock as unknown as typeof fetch;
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it('enforces authentication, validation, and workspace access on runs', async () => {
      await request(app.getHttpServer()).get('/v1/runs/run_missing').expect(401);
      await request(app.getHttpServer())
        .post('/v1/runs')
        .set(auth(outsider.token))
        .send({ workspaceId, agent: 'tutor', input: 'Hi' })
        .expect(403);
      const missing = await request(app.getHttpServer())
        .get('/v1/runs/run_missing')
        .set(auth(owner.token))
        .expect(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');
      const invalid = await request(app.getHttpServer())
        .post('/v1/runs')
        .set(auth(owner.token))
        .send({ workspaceId, agent: 'unknown', input: '' })
        .expect(422);
      expect(invalid.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('returns 503 when the AI service is unavailable', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));
      const response = await request(app.getHttpServer())
        .post('/v1/runs')
        .set(auth(owner.token))
        .send({ workspaceId, agent: 'tutor', input: 'Explain ATP synthase.' })
        .expect(503);
      expect(response.body.error).toMatchObject({
        code: 'DEPENDENCY_UNAVAILABLE',
        retryable: true,
      });
      expect(typeof response.body.meta.requestId).toBe('string');
    });

    it('creates a run, forwards internal headers, and honors Idempotency-Key', async () => {
      let aiRunId = '';
      fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as { runId: string };
        aiRunId = body.runId;
        return jsonResponse(
          {
            id: body.runId,
            workspaceId,
            agent: 'tutor',
            policy: 'ask',
            status: 'RUNNING',
            summary: null,
            error: null,
            pendingApproval: null,
            usage: null,
            createdAt: '2026-12-29T00:00:00Z',
            startedAt: null,
            finishedAt: null,
          },
          202
        );
      });
      const payload = {
        workspaceId,
        agent: 'tutor',
        input: 'Explain ATP synthase.',
        policy: 'ask',
      };
      const first = await request(app.getHttpServer())
        .post('/v1/runs')
        .set(auth(owner.token))
        .set('X-Request-Id', 'req-run-1')
        .set('X-Trace-Id', 'trace-run-1')
        .set('Idempotency-Key', 'idem-run-1')
        .send(payload)
        .expect(201);
      expect(first.body.data.id).toMatch(/^run_/);
      expect(first.body.data.id).toBe(aiRunId);
      expect(first.body.meta.requestId).toBe('req-run-1');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('http://localhost:8000/internal/v1/agents/runs');
      expect(init.method).toBe('POST');
      const headers = init.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer change-me-dev-internal-token');
      expect(headers['X-Request-Id']).toBe('req-run-1');
      expect(headers['X-Trace-Id']).toBe('trace-run-1');
      expect(headers['Idempotency-Key']).toBe('idem-run-1');
      expect(headers['X-Workspace-Id']).toBe(workspaceId);
      expect(JSON.parse(String(init.body))).toEqual({
        runId: first.body.data.id,
        workspaceId,
        agent: 'tutor',
        input: payload.input,
        policy: 'ask',
        options: { locale: 'en', model: null, maxSteps: 8 },
      });

      const second = await request(app.getHttpServer())
        .post('/v1/runs')
        .set(auth(owner.token))
        .set('Idempotency-Key', 'idem-run-1')
        .send(payload)
        .expect(201);
      expect(second.body.data.id).toBe(first.body.data.id);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const fetched = await request(app.getHttpServer())
        .get(`/v1/runs/${first.body.data.id}`)
        .set(auth(owner.token))
        .expect(200);
      expect(fetched.body.data.id).toBe(first.body.data.id);
      await request(app.getHttpServer())
        .get(`/v1/runs/${first.body.data.id}`)
        .set(auth(outsider.token))
        .expect(403);
    });

    it('cancels an active run and rejects cancelling a terminal run', async () => {
      const runId = await createRunRow();
      fetchMock.mockResolvedValue(jsonResponse({ runId, cancelRequested: true }, 202));
      const cancelled = await request(app.getHttpServer())
        .delete(`/v1/runs/${runId}`)
        .set(auth(owner.token))
        .expect(202);
      expect(cancelled.body.data.status).toBe('CANCELLED');
      expect(cancelled.body.data.finishedAt).not.toBeNull();
      expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
        `http://localhost:8000/internal/v1/agents/runs/${runId}/cancel`
      );
      await request(app.getHttpServer())
        .delete(`/v1/runs/${runId}`)
        .set(auth(owner.token))
        .expect(409);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('resolves a pending tool approval with a matching scope', async () => {
      const pending = {
        id: 'apr_1',
        runId: 'placeholder',
        callId: 'call_1',
        tool: 'search_notes',
        scope: 'workspace:ws_1/notes:read',
        summary: 'Allow search',
        status: 'PENDING',
        requestedAt: '2026-12-29T00:00:00Z',
      };
      const runId = await createRunRow({
        status: 'WAITING_APPROVAL',
        pendingApproval: pending,
      });
      const resolved = {
        ...pending,
        runId,
        status: 'APPROVED',
        resolvedAt: '2026-12-29T00:00:01Z',
      };
      fetchMock.mockResolvedValue(jsonResponse(resolved, 200));
      const mismatch = await request(app.getHttpServer())
        .post(`/v1/runs/${runId}/approvals`)
        .set(auth(owner.token))
        .send({ approvalId: 'apr_1', decision: 'approve', scope: 'wrong-scope' })
        .expect(409);
      expect(mismatch.body.error.code).toBe('CONFLICT');
      expect(fetchMock).not.toHaveBeenCalled();
      const response = await request(app.getHttpServer())
        .post(`/v1/runs/${runId}/approvals`)
        .set(auth(owner.token))
        .send({ approvalId: 'apr_1', decision: 'approve', scope: pending.scope })
        .expect(200);
      expect(response.body.data.status).toBe('APPROVED');
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`http://localhost:8000/internal/v1/agents/runs/${runId}/approvals`);
      expect(JSON.parse(String(init.body))).toEqual({
        approvalId: 'apr_1',
        decision: 'approve',
        scope: pending.scope,
      });
      const run = await request(app.getHttpServer())
        .get(`/v1/runs/${runId}`)
        .set(auth(owner.token))
        .expect(200);
      expect(run.body.data.status).toBe('RUNNING');
      expect(run.body.data.pendingApproval).toBeNull();
    });

    it('proxies the SSE stream and persists terminal state', async () => {
      const runId = await createRunRow();
      const sse = [
        `id: 1\nevent: run.started\ndata: {"runId":"${runId}","agent":"tutor","startedAt":"2026-12-29T00:00:00Z"}\n\n`,
        `id: 2\nevent: message.delta\ndata: {"runId":"${runId}","textDelta":"ATP "}\n\n`,
        `id: 3\nevent: message.delta\ndata: {"runId":"${runId}","textDelta":"synthase"}\n\n`,
        `id: 4\nevent: run.completed\ndata: {"runId":"${runId}","status":"SUCCEEDED","usage":{"inputTokens":3,"outputTokens":2,"totalTokens":5},"finishedAt":"2026-12-29T00:00:02Z"}\n\n`,
      ].join('');
      fetchMock.mockResolvedValue(
        new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
      );
      const response = await request(app.getHttpServer())
        .get(`/v1/runs/${runId}/stream`)
        .set(auth(owner.token))
        .set('Last-Event-ID', '0')
        .expect(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.text).toContain('event: message.delta');
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`http://localhost:8000/internal/v1/agents/runs/${runId}/stream`);
      expect((init.headers as Record<string, string>)['Last-Event-ID']).toBe('0');
      const run = await request(app.getHttpServer())
        .get(`/v1/runs/${runId}`)
        .set(auth(owner.token))
        .expect(200);
      expect(run.body.data.status).toBe('SUCCEEDED');
      expect(run.body.data.summary).toBe('ATP synthase');
      expect(run.body.data.usage).toEqual({ inputTokens: 3, outputTokens: 2, totalTokens: 5 });
    });

    it('returns 503 before stream start when the AI service is unavailable', async () => {
      const runId = await createRunRow();
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));
      const response = await request(app.getHttpServer())
        .get(`/v1/runs/${runId}/stream`)
        .set(auth(owner.token))
        .expect(503);
      expect(response.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    });
  });
});
