;(() => {
  'use strict'
  const payload = '__YUJU_SNAPSHOT__'
  const notice = () => {
    $('phoneStorage').textContent = stored
      ? '比分仅存于本机浏览器，不与电脑同步。请保留页面并及时备份。'
      : '浏览器未能保存，请在离开前下载备份'
  }
  $('screen').insertAdjacentHTML('beforebegin',
    '<aside style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;font-size:12px;line-height:1.5;color:var(--muted)">' +
    '<span id="phoneStorage"></span>' +
    btn('backup', '备份', 'download', 'plain', '', '下载本机活动备份') + '</aside>')
  notice()
  if (!payload) return

  // Accept one event only. The phone owns its history and address book.
  const eventOnly = ({settings, players, matches, overrides, liveStarts}) =>
    ({settings, players, matches, overrides: overrides ?? {}, liveStarts})
  let incoming
  try {
    const bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0))
    const parsed = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes))
    incoming = checkState({...eventOnly(parsed), history: [], book: []})
    const starts = incoming.liveStarts
    if (starts != null && (typeof starts !== 'object' || Array.isArray(starts) ||
        Object.entries(starts).some(([r, t]) => !incoming.matches.some(m => String(m.r) === r) ||
          !Number.isSafeInteger(t) || !Number.isFinite(new Date(t).getTime())))) throw Error()
  } catch {
    dialog('无法载入电脑赛程',
      '<p class="ask">活动数据不完整或格式有误。手机赛程未改变，请在电脑上重新选择羽局备份。</p>',
      btn('close', '继续手机原赛程', '', 'btn primary'))
    return
  }

  const same = (a, b) => JSON.stringify(eventOnly(a)) === JSON.stringify(eventOnly(b))
  const pristine = same(state, {settings: initial, players: defaultRoster(), matches: openingDraw}) &&
    !state.history.length && !state.book.length
  const unchanged = same(state, incoming)
  const details = ({settings, players, matches}) =>
    '「' + esc(settings.title) + '」<br>' + (settings.date ? esc(settings.date) + ' · ' : '') +
    players.length + ' 人 · 已记 ' + matches.filter(m => m.score).length + '/' + matches.length + ' 场'
  const previous = unchanged ? '与手机赛程相同，现有记录将保留。' :
    pristine ? '载入后将替换手机上的初始示例。' :
    '手机当前活动' + details(state) + '<br>载入后，原赛程及比分会归档到手机的历史活动。'
  handlers.phoneLoad = () => {
    if (unchanged) return dismiss()
    const history = pristine ? [] : [snapshotOf(state), ...state.history]
    const next = checkState({...incoming, history, book: state.book, priorResults: state.priorResults || []})
    tab = 'schedule'
    draft = null
    current = next.matches.find(m => !m.score)?.r ?? 0
    commit(next, '已载入电脑赛程', true)
    notice()
  }
  dialog('收到电脑赛程',
    '<p class="ask">' + details(incoming) + '</p><p class="ask">' + previous + '</p>' +
    '<p class="ask">手机和电脑分别记分，不会自动同步。' + (stored ? '' : '当前浏览器无法保存，请及时备份。') + '</p>',
    btn('close', '继续手机原赛程', '', 'btn') + btn('phoneLoad', '载入本次活动', '', 'btn primary'))
})()
