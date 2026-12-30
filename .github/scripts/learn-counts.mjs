// Runs only in the Pages packaging job. Keep raw analytics and response bodies in memory.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

function integer(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid count');
  return value;
}

async function json(request, url, headers) {
  for (let attempt=0; ; attempt++) {
    try {
      const response = await request(url, {
        headers:{Accept:'application/json','User-Agent':'LearnStats/1.0 (+https://hkujasonjiang.github.io/learn.html)',...headers},
        redirect:'error', signal:AbortSignal.timeout(20000)
      });
      if (!response.ok) throw Object.assign(Error('Statistics unavailable'),{status:response.status});
      return await response.json();
    } catch (error) {
      if (attempt >= 2 || (error.status && error.status < 500 && error.status !== 429)) throw error;
      await delay(1000 * (attempt+1));
    }
  }
}

// Logs are public. Do not print errors, headers, site statistics or response bodies.
function failure(error) {
  if (Number.isInteger(error.status)) return 'HTTP '+error.status;
  if (error.name === 'TimeoutError') return 'timeout';
  if (error instanceof SyntaxError) return 'invalid JSON';
  if (error instanceof TypeError) return 'network or data type error';
  return 'incomplete response';
}

async function readViews(paths, token, request) {
  const visits = new Map();
  if (!token) return visits;
  // GoatCounter looks up lower(path). The site keeps the original URL casing
  // in its links, and the generator rejects slugs that differ only in case.
  // Short batches fit in a URL and below the API page limit. Filter again by exact
  // pathname so a site-wide response, event or unrelated page can never become a total.
  for (let i=0; i<paths.length; i+=16) {
    if (i) await delay(300);
    const batch = paths.slice(i,i+16).map(p=>p.toLowerCase());
    const url = new URL('https://jasonjiang.goatcounter.com/api/v0/stats/hits');
    url.search = new URLSearchParams({
      start:'2026-12-01T00:00:00Z', limit:'100', path_by_name:'true', include_paths:batch.join(',')
    });
    try {
      const data = await json(request,url,{
        Authorization:'Bearer '+token,'Content-Type':'application/json'
      });
      if (data.more !== false || !(Array.isArray(data.hits) || (data.hits === null && data.total === 0))) {
        throw Error('Incomplete statistics');
      }
      const counts = new Map(batch.map(path => [path,0]));
      for (const hit of data.hits || []) {
        const path = hit.path.toLowerCase();
        if (!hit.event && counts.has(path)) {
          counts.set(path,integer(counts.get(path)+integer(hit.count)));
        }
      }
      for (const [path,count] of counts) visits.set(path,count);
    } catch (error) {
      console.warn('Learn views unavailable for one batch ('+failure(error)+').');
    }
  }
  return visits;
}

async function readDownloads(assets, releases, request) {
  if (!assets.length) return null;
  let total = 0;
  try {
    for (const href of new Set(assets)) {
      const match = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/releases\/download\/([^/?#]+)\/[^/?#]+$/.exec(href);
      if (!match) throw Error('Expected a release attachment');
      const endpoint = 'https://api.github.com/repos/'+match[1]+'/releases/tags/'+match[2];
      if (!releases.has(endpoint)) {
        releases.set(endpoint,json(request,endpoint,{Accept:'application/vnd.github+json'}));
      }
      const release = await releases.get(endpoint);
      const asset = release.assets.find(a => a.browser_download_url === href);
      total = integer(total + integer(asset?.download_count));
    }
    return total;
  } catch (error) {
    console.warn('Learn download counts unavailable for a topic ('+failure(error)+').');
    return null;
  }
}

export async function aggregate(topics, token, request=fetch) {
  const paths = topics.flatMap(topic => topic.paths);
  if (paths.some(p=>!/^\/learn\/[A-Za-z0-9-]+\.html$/.test(p)) || new Set(paths.map(p=>p.toLowerCase())).size !== paths.length) {
    throw Error('Invalid Learn manifest');
  }
  const visits = await readViews(paths, token, request);
  const releases = new Map();
  const result = {};
  for (const {slug,paths,assets} of topics) {
    if (!paths.includes('/learn/'+slug+'.html')) throw Error('Invalid Learn topic');
    const values = paths.map(p=>visits.get(p.toLowerCase()));
    const views = values.includes(undefined) ? null : integer(values.reduce((a,b)=>a+b,0));
    const downloads = await readDownloads(assets,releases,request);
    result[slug] = {views,downloads};
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const topics = JSON.parse(readFileSync('.github/learn-topics.json','utf8'));
  const token = process.env.GOATCOUNTER_TOKEN;
  if (!token) console.warn('Learn view counts disabled. Set GOATCOUNTER_TOKEN in Actions secrets.');
  const counts = await aggregate(topics,token);
  // Keep the previous deployment on transient scheduled failures. A normal site
  // update can still ship independently, with missing values shown as a dash.
  if (process.env.GITHUB_EVENT_NAME === 'schedule' && topics.some(({slug,assets}) =>
    (token && counts[slug].views === null) || (assets.length && counts[slug].downloads === null))) {
    throw Error('Incomplete Learn data. Keeping previous deployment.');
  }
  writeFileSync('learn-counts.json',JSON.stringify(counts)+'\n');
}
