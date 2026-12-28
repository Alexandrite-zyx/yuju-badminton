import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {roomApi} from '../../room-api.mjs'

export const dynamic='force-dynamic'
export async function POST(request: Request) {
  const user = await getChatGPTUser()
  return roomApi(request, env.DB, user?.userId ?? null)
}
