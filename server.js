'use strict';
const http = require('node:http');
const {readFileSync} = require('node:fs');
const {hostname} = require('node:os');
const {join} = require('node:path');
const page = readFileSync(join(__dirname, 'index.html'));
const buckets = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1];
const states = ['Label created', 'In transit', 'Out for delivery', 'Delivered'];

function snapshot(stats) {
  const cpu = process.cpuUsage();
  return {
    host: hostname(), ...stats,
    rss: process.memoryUsage().rss,
    cpu: (cpu.user + cpu.system) / 1e6,
    uptime: process.uptime()
  };
}

function exposition(s) {
  const lines = [
    '# TYPE parcel_requests_total counter',
    ...[200, 400, 503].map(code => `parcel_requests_total{code="${code}"} ${s.counts[code]}`),
    '# TYPE parcel_duration_seconds histogram',
    ...buckets.map((n,i) => `parcel_duration_seconds_bucket{le="${n}"} ${s.hist[i]}`),
    `parcel_duration_seconds_bucket{le="+Inf"} ${s.total}`,
    `parcel_duration_seconds_count ${s.total}`,
    `parcel_duration_seconds_sum ${s.sum}`,
    '# TYPE parcel_resident_bytes gauge',
    `parcel_resident_bytes ${s.rss}`,
    '# TYPE parcel_cpu_seconds_total counter',
    `parcel_cpu_seconds_total ${s.cpu}`
  ];
  return lines.join('\n') + '\n';
}

function createServer(frontend) {
  const stats = {counts:{200:0,400:0,503:0}, total:0, sum:0, hist:buckets.map(() => 0)};
  return http.createServer((req,res) => {
    if (frontend && frontend(req, res)) return;
    function reply(code, data, type='application/json') {
      res.writeHead(code, {'Content-Type':type, 'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff'});
      res.end(type === 'application/json' ? JSON.stringify(data) : data);
    }
    if (req.method !== 'GET') return reply(405, {error:'GET only'});
    const path = req.url.split('?')[0];
    if (path === '/') return reply(200,page,'text/html; charset=utf-8');
    if (path === '/healthz' || path === '/readyz') return reply(200,{ready:true});
    if (path === '/stats') return reply(200,snapshot(stats));
    if (path === '/metrics') return reply(200,exposition(snapshot(stats)),'text/plain; version=0.0.4; charset=utf-8');
    if (!path.startsWith('/parcel/')) return reply(404,{error:'Unknown route'});
    const start = process.hrtime.bigint();
    const id = path.slice(8);
    const code = !/^PB[0-9]{4}$/.test(id) ? 400 : id === 'PB0000' ? 503 : 200;
    // Simulate an upstream lookup. The sentinel ID exercises the 5xx alert.
    setTimeout(() => {
      const elapsed = Number(process.hrtime.bigint() - start) / 1e9;
      stats.counts[code]++;
      stats.total++;
      stats.sum += elapsed;
      buckets.forEach((n,i) => { if (elapsed <= n) stats.hist[i]++; });
      const status = code === 400 ? 'Expected PB and four digits' :
        code === 503 ? 'Simulated upstream outage' : states[Number(id.slice(2)) % 4];
      reply(code, {id:code === 400 ? null : id, status, host:hostname(), ms:Math.round(elapsed*1000)});
    }, code === 503 ? 275 : 10 + Math.floor(Math.random()*65));
  });
}

if (require.main === module) {
  const server = createServer();
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '127.0.0.1';
  server.listen(port, host, () => console.log(`PulseBay on http://${host}:${port}`));
  process.on('SIGTERM', () => server.close());
}
module.exports = {createServer};
