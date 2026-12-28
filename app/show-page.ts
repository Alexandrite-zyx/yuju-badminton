import base from './client.html?raw'
import style from './shared.css?raw'
import qr from './invite-qr.js?raw'
import logic from './shared.js?raw'

const page = base
  .replace('<title>羽局 · Elo 羽毛球轮转赛</title>', '<title>羽局 · 多人轮转赛</title><meta name="robots" content="noindex,nofollow,noarchive">')
  .replace('</style>', () => style + '</style>')
  .replace('<main class="wrap">', '<main class="wrap"><div id="syncTop"></div>')
  .replace('<body>', '<body><script>if(/^#(join|host)=/.test(location.hash))document.body.className="teamBoot"</script><div id="teamLoad"><strong>羽局</strong><span>正在打开共享赛程…</span></div>')
  .replace('</body>', () => '<script>\n'+qr+'\n;\n'+logic+'\n</script></body>')

export function showPage() {
  return new Response(page,{
    headers:{
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'"
    }
  })
}
