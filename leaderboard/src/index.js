// 綁雞咕咕樂 線上排行榜（Cloudflare Worker + D1）
//   GET  /scores?limit=50          → { scores: [{ name, score, char, created_at }, ...] }  由高到低
//   POST /scores  {name, score, char} → { rank, total }  這筆分數目前的名次與總筆數
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

    if (url.pathname === '/scores' && req.method === 'GET') {
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10) || 50));
      const { results } = await env.DB
        .prepare('SELECT name, score, char, created_at FROM scores ORDER BY score DESC, created_at ASC LIMIT ?')
        .bind(limit).all();
      return json({ scores: results });
    }

    if (url.pathname === '/scores' && req.method === 'POST') {
      let body;
      try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
      // 只做格式整理，不做防作弊
      const name = (String(body.name ?? '').trim().slice(0, 10)) || '玩家';
      const score = Math.floor(Number(body.score));
      const char = String(body.char ?? '').slice(0, 16);
      if (!Number.isFinite(score) || score < 0) return json({ error: 'bad score' }, 400);

      await env.DB.prepare('INSERT INTO scores (name, score, char, created_at) VALUES (?, ?, ?, ?)')
        .bind(name, score, char, Date.now()).run();
      const higher = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE score > ?').bind(score).first();
      const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores').first();
      return json({ rank: higher.n + 1, total: total.n });
    }

    return json({ error: 'not found' }, 404);
  },
};
