const {test} = require('node:test');
const {once} = require('node:events');
const assert = require('node:assert/strict');
const {createServer} = require('./server');
async function start(t) {
  const server = createServer().listen(0,'127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return (route,options) => fetch('http://127.0.0.1:'+server.address().port+route,options);
}
test('probes and dashboard do not count as traffic', async t => {
  const get = await start(t);
  for (const url of ['/healthz','/readyz','/','/metrics']) {
    assert.equal((await get(url)).status,200);
  }
  assert.equal((await (await get('/stats')).json()).total,0);
});
test('parcel status', async t => {
  const get = await start(t);
  assert.equal((await (await get('/parcel/PB2042')).json()).status,'Out for delivery');
});
test('invalid ID, unknown route, and invalid method',async t=>{
  const get = await start(t);
  assert.equal((await get('/parcel/invalid')).status,400);
  assert.equal((await get('/not-found')).status,404);
  assert.equal((await get('/parcel/PB2321',{method:'POST'})).status,405);
});
test('simulated outage increments 503 series',async t=>{
  const get = await start(t);
  assert.equal((await get('/parcel/PB0000')).status,503);
  assert.match(await (await get('/metrics')).text(),/parcel_requests_total\{code="503"\} 1\n/);
});
test('concurrent requests produce cumulative buckets and a bounded label set',async t=>{
  const get = await start(t);
  await Promise.all(Array.from({length:20},(_,i)=>get('/parcel/PB'+(1100+i))));
  const data = await (await get('/metrics')).text();
  const buckets = [...data.matchAll(/_bucket\{[^}]+\} (\d+)/g)].map(m=>+m[1]);
  assert.deepEqual(buckets,[...buckets].sort((a,b)=>a-b));
  assert.equal(buckets.at(-1),20);
  assert.match(data,/parcel_duration_seconds_count 20\n/);
  assert.doesNotMatch(data,/PB11/);
});
