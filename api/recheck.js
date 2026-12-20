const https = require('node:https');
const dns = require('node:dns').promises;
const { BlockList } = require('node:net');
const history = require('../data/dead_sites.json');
const cache = require('../data/daily_check_cache.json');
let streaks = {};
try { streaks = require('../data/website-failure-streaks.json'); } catch { /* Deploys preceding the first review have no streak data yet. */ }

const domains = new Map();
for (const [domain, record] of Object.entries(cache)) if (!record.alive && !streaks[domain]?.archived) domains.set(domain, domain);
for (const site of history) {
  if (cache[site.domain]?.alive || site.official_failures >= 3 || streaks[site.domain]?.archived || !site.domain) continue;
  const host = new URL(site.url).hostname;
  domains.set(site.domain, host);
  domains.set(host, host);
}

// 只连接已解析并校验的公网 IPv4，证书仍按原域名验证。
const excluded = new BlockList();
for (const [ip, prefix] of [
  ['0.0.0.0',8], ['10.0.0.0',8], ['100.64.0.0',10], ['127.0.0.0',8], ['169.254.0.0',16],
  ['172.16.0.0',12], ['192.0.0.0',24], ['192.0.2.0',24], ['192.88.99.0',24], ['192.168.0.0',16],
  ['198.18.0.0',15], ['198.51.100.0',24], ['203.0.113.0',24], ['224.0.0.0',3]
]) excluded.addSubnet(ip, prefix);

async function check(domain, signal) {
  const answers = await dns.lookup(domain, { family: 4, all: true });
  const address = answers.find(record => !excluded.check(record.address))?.address;
  if (!address || signal.aborted) return 0;
  let url = new URL(`https://${domain}/`);
  for (let hop = 0; hop <= 2; hop++) {
    const response = await new Promise((resolve, reject) => {
      https.get(url, {
        signal, agent: false, family: 4,
        lookup: (_, options, done) => done(null, address, 4),
        headers: { 'User-Agent': 'API-Rank/1.0 (website availability)', Accept: 'text/html' }
      }, resolve).on('error', reject);
    });
    const { statusCode, headers } = response;
    if (statusCode === 200 && /^text\/html\b/i.test(headers['content-type'])) {
      let sample = '';
      for await (const chunk of response) {
        sample += chunk.toString('utf8');
        if (sample.length >= 8192) break;
      }
      return { status: statusCode, readable: /<(?:html|head|body|title)\b/i.test(sample) };
    }
    response.destroy();
    if (![301, 302, 303, 307, 308].includes(statusCode) || !headers.location) return statusCode;
    const next = new URL(headers.location, url);
    if (next.origin !== url.origin || next.username || next.password) return statusCode;
    url = next;
  }
  return 0;
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ status: 0 });
  const domain = req.query.domain;
  if (!domains.has(domain)) return res.status(400).json({ status: 0 });
  const signal = AbortSignal.timeout(5000);
  const status = await Promise.race([
    check(domains.get(domain), signal).catch(() => 0),
    new Promise(resolve => signal.addEventListener('abort', () => resolve(0), { once: true }))
  ]);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30');
  return res.json(typeof status === 'number' ? { status, readable: false } : status);
};
