import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import raw from '../src/data/projectsCatalog.json' with { type:'json' };
import { checkProjectSql } from '../src/shared/projects/sqlChecks.js';
import { filesForChecks, starterThrough, testEntry, type GuidedProject } from '../src/shared/projects/types.js';

const projects = raw as unknown as GuidedProject[];
test('project catalog has four independent three-step paths and reserved test entrypoints', () => {
  assert.equal(projects.length,4);
  for (const project of projects) {
    assert.deepEqual(project.milestones.map(step=>step.order),[0,1,2]);
    assert(project.milestones.every(step=>step.reviewChecklist.length));
    assert.equal(Object.hasOwn(starterThrough(project,0),testEntry),false);
  }
  const [,ttl] = projects[0].milestones;
  const files = filesForChecks(ttl,starterThrough(projects[0],1));
  assert.match(files[testEntry],/\.\/protocol.ts/);
  assert.match(files[testEntry],/\.\/store.ts/);
});

test('PostgreSQL project schema and cohort tests run against a fresh real database', async () => {
  const [schema,cohorts] = projects[3].milestones;
  assert(schema.sql && cohorts.sql);
  const files = {
    'schema.sql': "CREATE TABLE accounts(id INTEGER PRIMARY KEY); CREATE TABLE subscriptions(id integer PRIMARY KEY, account_id integer NOT NULL REFERENCES accounts(id), started_on date NOT NULL, monthly_cents integer NOT NULL CHECK (monthly_cents >= 0), status text NOT NULL);",
    'cohorts.sql': "CREATE VIEW cohort_mrr AS SELECT to_char(started_on,'YYYY-MM') AS month, sum(monthly_cents) AS mrr_cents FROM subscriptions WHERE status='active' GROUP BY 1;",
  };
  for (const [input,expected] of [[files,true],[{'schema.sql':'RESET ROLE;'},false]] as const) {
    const db=await PGlite.create();
    try { const rows=await checkProjectSql(db,schema.sql,input);assert.equal(rows.every(row=>row.passed),expected,JSON.stringify(rows)); }
    finally { await db.close(); }
  }
  const db=await PGlite.create();
  try { const rows=await checkProjectSql(db,cohorts.sql,files);assert(rows.every(row=>row.passed),JSON.stringify(rows)); }
  finally { await db.close(); }
});

test('server unlocks the next milestone only after independent checks and approved review', async () => {
  const { setupLearner } = await import('./ai/support.js');
  const { user } = await setupLearner();
  const { createProjectRouter } = await import('../src/routes/projectRoutes.js');
  const { getPlatformStateRepository } = await import('../src/services/platformStateRepository.js');
  const { errorHandler } = await import('../src/middleware/errorHandler.js');
  // Exercise the real route handlers in-process, with deterministic independent judge and provider responses.
  const express = (await import('express')).default;
  let pass = false, approval = false, reviewed = 0;
  const router = createProjectRouter(async () => [{testId:'fixture',passed:pass}],
    async (_user,step) => { reviewed++; return {milestoneId:step.id,passed:approval,summary:'Project review',findings:[]}; });
  const app = express();
  app.use(express.json(),(req,_res,next)=>{req.user=user; next();});
  app.use('/projects',router);
  app.use(errorHandler);
  const http = await import('node:http');
  const support = await import('./ai/support.js');
  const { once } = await import('node:events');
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const address=server.address(); assert(address && typeof address === 'object');
  support.allowTestLoopbackHttp(address.port);
  const project = projects[0];
  const route=(milestoneId:string, filesSnapshot:Record<string,string> = {}) => new Promise<{status:number;data:any}>((resolve,reject)=>{
    const body=JSON.stringify({milestoneId,filesSnapshot});
    const req=http.request({hostname:'127.0.0.1',port:address.port,path:'/projects/'+project.id+'/review',method:'POST',
      headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}},res=>{
      let text='';res.setEncoding('utf8').on('data',chunk=>text+=chunk);res.on('end',()=>resolve({status:res.statusCode!,data:JSON.parse(text)}));
    }); req.on('error',reject);req.end(body);
  });
  try {
    assert.equal((await route('expiry')).status,409);
    assert.equal((await route('parser',{'store.ts':'unauthorized starter'})).status,409);
    assert.equal((await route('parser')).data.review,null);
    assert.equal(reviewed,0);
    pass=true;
    assert.equal((await route('parser')).data.progress.unlockedMilestone,0);
    approval=true;
    const approved=await route('parser');
    assert.equal(approved.status,200,JSON.stringify(approved.data));
    assert.deepEqual(approved.data.progress.completedMilestones,['parser']);
    assert.equal(approved.data.progress.unlockedMilestone,1);
    assert.equal((await route('parser')).status,409);
    assert.equal((await getPlatformStateRepository().getProjectProgress(user.id,project.id))?.unlockedMilestone,1);
  } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }
});
