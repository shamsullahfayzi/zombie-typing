// Cloudflare Worker: serves the leaderboard API. The game's own files are static
// assets and never reach this code (see wrangler.jsonc).
import { checkEntry } from '../src/score.js'

const LIMIT = 50
// shortcut: a short list of common words, extend it or remove rows by hand when needed
const RUDE = /fuck|shit|cunt|nigg|fagg|bitch|whore|rape|hitler/i

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers })

async function list(url, env) {
    const mode = url.searchParams.get('mode') === 'waves' ? 'waves' : 'round'
    const { results } = await env.DB.prepare(
        'SELECT id, name, mode, result, difficulty, kills, wave, wpm, accuracy, score, date FROM scores WHERE mode = ? ORDER BY score DESC, id LIMIT ?'
    ).bind(mode, LIMIT).all()
    return json(results, 200, { 'cache-control': 'no-store' })
}

async function add(request, env) {
    // Requiring JSON also stops other websites from posting through a visitor's browser.
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'json only' }, 415)
    // the address is used for counting requests only, it is never stored
    const { success } = await env.LIMITER.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })
    if (!success) return json({ error: 'too many scores' }, 429)

    const body = await request.text()
    let raw = null
    try { raw = body.length < 1000 ? JSON.parse(body) : null } catch { /* handled as invalid */ }
    const entry = checkEntry(raw)
    if (!entry || RUDE.test(entry.name.replace(/[^a-z]/gi, ''))) return json({ error: 'invalid score' }, 400)

    const { name, mode, result, difficulty, kills, wave, wpm, accuracy, score } = entry
    const { meta } = await env.DB.prepare(
        'INSERT INTO scores (name, mode, result, difficulty, kills, wave, wpm, accuracy, score, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(name, mode, result, difficulty, kills, wave, wpm, accuracy, score, new Date().toISOString()).run()
    return json({ id: meta.last_row_id }, 201)
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url)
        if (url.pathname !== '/api/scores') return json({ error: 'not found' }, 404)
        try {
            if (request.method === 'GET') return await list(url, env)
            if (request.method === 'POST') return await add(request, env)
            return json({ error: 'method not allowed' }, 405, { allow: 'GET, POST' })
        } catch (error) {
            console.error(error)
            return json({ error: 'server error' }, 500)
        }
    },
}
