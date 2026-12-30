// Run from a pod for service-level traffic, or from your laptop for a local demo.
const base = process.env.BASE_URL || 'http://127.0.0.1:8080';
const faults = process.argv.includes('--faults');
(async () => {
  const counts = {};
  for (let i=0; i<300; i++) {
    const id = faults && i%4 === 0 ? 'PB0000' : 'PB'+(3000+i);
    const res = await fetch(base+'/parcel/'+id, {signal:AbortSignal.timeout(3000)});
    await res.text();
    counts[res.status] = (counts[res.status] || 0) + 1;
    if ((i+1)%50 === 0) console.log(i+1, counts);
    await new Promise(done=>setTimeout(done,250));
  }
})().catch(err => { console.error(err.message); process.exitCode=1; });
