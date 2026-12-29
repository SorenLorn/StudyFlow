import type { NestExpressApplication } from '@nestjs/platform-express';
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
      expect(response.body.data).toEqual({
        status: 'ok',
        dependencies: { postgres: 'ok', redis: 'ok' },
      });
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
      expect(ownerList.body.data.items.map((w: { id: string }) => w.id)).toContain(workspaceId);
      expect(ownerList.body.data.total).toBe(1);

      const outsiderList = await request(app.getHttpServer())
        .get('/v1/workspaces')
        .set(auth(outsider.token))
        .expect(200);
      expect(outsiderList.body.data).toEqual({ items: [], total: 0, limit: 50, offset: 0 });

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
      expect(list.body.data.items).toHaveLength(1);
      expect(list.body.data.items[0].content).toBeUndefined();
      expect(list.body.data.items[0].title).toBe('ATP synthase');

      const filtered = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?collectionId=${collectionId}`)
        .set(auth(owner.token))
        .expect(200);
      expect(filtered.body.data.items).toHaveLength(1);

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
  describe('member management', () => {
    let owner: RegisteredUser;
    let adminUser: RegisteredUser;
    let viewer: RegisteredUser;
    let editor: RegisteredUser;
    let workspaceId: string;

    beforeAll(async () => {
      owner = await registerUser('Owner');
      adminUser = await registerUser('Future Admin');
      viewer = await registerUser('Viewer');
      editor = await registerUser('Editor');
      const ws = await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(owner.token))
        .send({ name: 'Shared Lab' })
        .expect(201);
      workspaceId = ws.body.data.id as string;
    });

    it('adds existing users by email and validates role rules', async () => {
      const added = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(owner.token))
        .send({ email: `  ${adminUser.email.toUpperCase()} `, role: 'EDITOR' })
        .expect(201);
      expect(added.body.data.role).toBe('EDITOR');
      expect(added.body.data.user.email).toBe(adminUser.email);

      const unknown = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(owner.token))
        .send({ email: 'nobody@example.test', role: 'VIEWER' })
        .expect(422);
      expect(unknown.body.error.details.fields.email).toBeDefined();

      const duplicate = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(owner.token))
        .send({ email: adminUser.email, role: 'VIEWER' })
        .expect(409);
      expect(duplicate.body.error.code).toBe('CONFLICT');

      const ownerRole = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(owner.token))
        .send({ email: viewer.email, role: 'OWNER' })
        .expect(422);
      expect(ownerRole.body.error.code).toBe('VALIDATION_FAILED');

      await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(owner.token))
        .send({ email: viewer.email, role: 'VIEWER' })
        .expect(201);

      // An EDITOR cannot add members; the owner can.
      await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(adminUser.token))
        .send({ email: editor.email, role: 'EDITOR' })
        .expect(403);

      const editorAdd = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(owner.token))
        .send({ email: editor.email, role: 'EDITOR' })
        .expect(201);
      expect(editorAdd.body.data.role).toBe('EDITOR');

      // EDITORs cannot add members.
      await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(editor.token))
        .send({ email: owner.email, role: 'VIEWER' })
        .expect(403);
    });

    it('enforces role permissions and the last-owner invariant', async () => {
      const members = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/members`)
        .set(auth(viewer.token))
        .expect(200);
      expect(members.body.data).toHaveLength(4);
      const byEmail = (email: string) =>
        members.body.data.find(
          (member: { user: { email: string } }) => member.user.email === email
        ) as { id: string; role: string };
      const ownerMember = byEmail(owner.email);
      const adminMember = byEmail(adminUser.email);
      const viewerMember = byEmail(viewer.email);
      const editorMember = byEmail(editor.email);

      // VIEWER can read but not write.
      await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(viewer.token))
        .send({ title: 'Viewer note' })
        .expect(403);

      // Owner promotes adminUser to ADMIN.
      const promoted = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${adminMember.id}`)
        .set(auth(owner.token))
        .send({ role: 'ADMIN' })
        .expect(200);
      expect(promoted.body.data.role).toBe('ADMIN');

      // ADMIN cannot grant ADMIN, modify the OWNER, or assign OWNER.
      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${viewerMember.id}`)
        .set(auth(adminUser.token))
        .send({ role: 'ADMIN' })
        .expect(403);
      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${ownerMember.id}`)
        .set(auth(adminUser.token))
        .send({ role: 'VIEWER' })
        .expect(403);
      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${viewerMember.id}`)
        .set(auth(adminUser.token))
        .send({ role: 'OWNER' })
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/members/${ownerMember.id}`)
        .set(auth(adminUser.token))
        .expect(403);

      // ADMIN can promote a VIEWER to EDITOR and remove an EDITOR.
      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${viewerMember.id}`)
        .set(auth(adminUser.token))
        .send({ role: 'EDITOR' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(viewer.token))
        .send({ title: 'Now an editor' })
        .expect(201);

      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/members/${editorMember.id}`)
        .set(auth(adminUser.token))
        .expect(204);
      await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}`)
        .set(auth(editor.token))
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/members/${editorMember.id}`)
        .set(auth(adminUser.token))
        .expect(404);

      // The last owner cannot be demoted or removed.
      const demoteLast = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${ownerMember.id}`)
        .set(auth(owner.token))
        .send({ role: 'VIEWER' })
        .expect(409);
      expect(demoteLast.body.error.code).toBe('CONFLICT');
      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/members/${ownerMember.id}`)
        .set(auth(owner.token))
        .expect(409);

      // Promoting a second OWNER allows the original owner to step down.
      const secondOwner = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${adminMember.id}`)
        .set(auth(owner.token))
        .send({ role: 'OWNER' })
        .expect(200);
      expect(secondOwner.body.data.role).toBe('OWNER');
      const steppedDown = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/${ownerMember.id}`)
        .set(auth(owner.token))
        .send({ role: 'ADMIN' })
        .expect(200);
      expect(steppedDown.body.data.role).toBe('ADMIN');

      // Members can leave the workspace themselves.
      await request(app.getHttpServer())
        .delete(`/v1/workspaces/${workspaceId}/members/${viewerMember.id}`)
        .set(auth(viewer.token))
        .expect(204);
      await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}`)
        .set(auth(viewer.token))
        .expect(403);

      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/members/mem_missing`)
        .set(auth(adminUser.token))
        .send({ role: 'VIEWER' })
        .expect(404);
    });
  });

  describe('search, sorting, and pagination', () => {
    let user: RegisteredUser;
    let workspaceId: string;
    let collectionId: string;

    beforeAll(async () => {
      user = await registerUser('Searcher');
      const ws = await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(user.token))
        .send({ name: 'Biology Lab', description: 'Cells and genetics' })
        .expect(201);
      workspaceId = ws.body.data.id as string;
      await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(user.token))
        .send({ name: 'Chemistry Notes' })
        .expect(201);
      await request(app.getHttpServer())
        .post('/v1/workspaces')
        .set(auth(user.token))
        .send({ name: 'History Reading' })
        .expect(201);

      const col = await request(app.getHttpServer())
        .post(`/v1/workspaces/${workspaceId}/collections`)
        .set(auth(user.token))
        .send({ name: 'Chapter 1' })
        .expect(201);
      collectionId = col.body.data.id as string;

      for (const title of ['Beta', 'Alpha', 'Gamma']) {
        await request(app.getHttpServer())
          .post(`/v1/workspaces/${workspaceId}/notes`)
          .set(auth(user.token))
          .send({ title })
          .expect(201);
      }
    });

    it('paginates and searches workspaces', async () => {
      const firstPage = await request(app.getHttpServer())
        .get('/v1/workspaces?limit=2&offset=0')
        .set(auth(user.token))
        .expect(200);
      expect(firstPage.body.data).toMatchObject({ total: 3, limit: 2, offset: 0 });
      expect(firstPage.body.data.items).toHaveLength(2);

      const secondPage = await request(app.getHttpServer())
        .get('/v1/workspaces?limit=2&offset=2')
        .set(auth(user.token))
        .expect(200);
      expect(secondPage.body.data.items).toHaveLength(1);

      const search = await request(app.getHttpServer())
        .get('/v1/workspaces?q=CELLS')
        .set(auth(user.token))
        .expect(200);
      expect(search.body.data.total).toBe(1);
      expect(search.body.data.items[0].name).toBe('Biology Lab');

      await request(app.getHttpServer())
        .get('/v1/workspaces?limit=500')
        .set(auth(user.token))
        .expect(422);
      await request(app.getHttpServer())
        .get('/v1/workspaces?limit=abc')
        .set(auth(user.token))
        .expect(422);
    });

    it('paginates, searches, sorts, and filters notes', async () => {
      const byTitle = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?sort=title_asc&limit=2&offset=1`)
        .set(auth(user.token))
        .expect(200);
      expect(byTitle.body.data).toMatchObject({ total: 3, limit: 2, offset: 1 });
      expect(byTitle.body.data.items.map((note: { title: string }) => note.title)).toEqual([
        'Beta',
        'Gamma',
      ]);

      const search = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?q=AMM`)
        .set(auth(user.token))
        .expect(200);
      expect(search.body.data.total).toBe(1);
      expect(search.body.data.items[0].title).toBe('Gamma');

      const invalidSort = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?sort=title_desc`)
        .set(auth(user.token))
        .expect(422);
      expect(invalidSort.body.error.code).toBe('VALIDATION_FAILED');

      const beta = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?q=beta`)
        .set(auth(user.token))
        .expect(200);
      const betaId = beta.body.data.items[0].id as string;
      await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/notes/${betaId}`)
        .set(auth(user.token))
        .send({ content: 'touched' })
        .expect(200);

      const latest = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes`)
        .set(auth(user.token))
        .expect(200);
      expect(latest.body.data.items[0].title).toBe('Beta');

      const oldest = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?sort=updated_asc`)
        .set(auth(user.token))
        .expect(200);
      expect(oldest.body.data.items[0].title).not.toBe('Beta');

      const moved = await request(app.getHttpServer())
        .patch(`/v1/workspaces/${workspaceId}/notes/${betaId}`)
        .set(auth(user.token))
        .send({ collectionId })
        .expect(200);
      expect(moved.body.data.collectionId).toBe(collectionId);
      const filtered = await request(app.getHttpServer())
        .get(`/v1/workspaces/${workspaceId}/notes?collectionId=${collectionId}`)
        .set(auth(user.token))
        .expect(200);
      expect(filtered.body.data.total).toBe(1);
      expect(filtered.body.data.items[0].id).toBe(betaId);
    });
  });
});
