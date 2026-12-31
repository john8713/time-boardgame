// 온라인 방의 입구. 나머지 주소는 Cloudflare가 public 폴더의 파일을 바로 보낸다.
export { Room } from './room.js'
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const same = (request, url) => {
  try {
    return new URL(request.headers.get('Origin')).host === url.host
  } catch {
    return false
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (!same(request, url)) return json({ error: '게임 화면에서 접속하세요.' }, 403)
    if (url.pathname === '/api/room' && request.method === 'POST') {
      for (let i = 0; i < 6; i++) {
        const code = [...crypto.getRandomValues(new Uint8Array(5))].map((n) => LETTERS[n % 32]).join('')
        if (await env.ROOMS.get(env.ROOMS.idFromName(code)).open(code)) return json({ code })
      }
      return json({ error: '방을 만들지 못했습니다. 다시 눌러 주세요.' }, 503)
    }
    const m = url.pathname.match(/^\/api\/room\/([A-Z2-9]{5})$/)
    if (!m) return json({ error: '없는 주소입니다.' }, 404)
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: '게임 화면에서 접속하세요.' }, 426)
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request)
  },
}
