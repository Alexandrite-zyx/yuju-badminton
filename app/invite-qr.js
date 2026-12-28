// QR version 6, correction level L, byte mode. No invitation data leaves the browser.
function inviteQR(url) {
  if (typeof url !== 'string' || !url.length || url.length > 134 || /[^\x00-\x7f]/.test(url)) {
    throw new RangeError('二维码需要 1 至 134 个 ASCII 字节，请直接复制邀请链接。')
  }
  const n = 41, blockSize = 68, ecc = 18
  const data = new Uint8Array(2 * blockSize)
  data[0] = 0x40 | (url.length >> 4)
  data[1] = url.length << 4
  for (let i = 0; i < url.length; i++) {
    const byte = url.charCodeAt(i)
    data[i + 1] |= byte >> 4
    data[i + 2] = byte << 4
  }
  for (let i = url.length + 2; i < data.length; i++) {
    data[i] = (i - url.length) % 2 ? 0x11 : 0xec
  }
  // Two Reed-Solomon blocks. Interleave both data and parity codewords.
  function product(a, b) {
    let out = 0
    while (b) {
      if (b & 1) out ^= a
      b >>= 1
      a <<= 1
      if (a >= 256) a ^= 0x11d
    }
    return out
  }
  const poly = new Uint8Array(ecc + 1)
  poly[0] = 1
  for (let i = 1, root = 1; i <= ecc; i++, root = product(root, 2)) {
    for (let j = i; j > 0; j--) poly[j] ^= product(poly[j-1], root)
  }
  const words = new Uint8Array(2 * (blockSize + ecc))
  for (let b = 0; b < 2; b++) {
    const rem = new Uint8Array(blockSize + ecc)
    rem.set(data.subarray(b * blockSize, (b + 1) * blockSize))
    for (let i = 0; i < blockSize; i++) {
      words[i * 2 + b] = data[b * blockSize + i]
      for (let j = 1; j <= ecc; j++) rem[i + j] ^= product(rem[i], poly[j])
    }
    for (let i = blockSize; i < rem.length; i++) words[i * 2 + b] = rem[i]
  }
  function masked(mask, x, y) {
    const p = x * y
    switch (mask) {
      case 0: return (x + y) % 2 === 0
      case 1: return y % 2 === 0
      case 2: return x % 3 === 0
      case 3: return (x + y) % 3 === 0
      case 4: return (Math.floor(y/2) + Math.floor(x/3)) % 2 === 0
      case 5: return p % 2 + p % 3 === 0
      case 6: return (p % 2 + p % 3) % 2 === 0
      case 7: return (p % 3 + x + y) % 2 === 0
    }
  }
  function build(mask) {
    // 0 = vacant. 1 = dark. -1 = light.
    const m = Array.from({length:n}, () => new Int8Array(n))
    function target(cx, cy, r) {
      for (let y = Math.max(0, cy-r); y <= Math.min(n-1, cy+r); y++) {
        for (let x = Math.max(0, cx-r); x <= Math.min(n-1, cx+r); x++) {
          const d = Math.max(Math.abs(x-cx), Math.abs(y-cy))
          m[y][x] = (r === 4 ? d === 3 || d < 2 : d !== 1) ? 1 : -1
        }
      }
    }
    target(3, 3, 4)
    target(n-4, 3, 4)
    target(3, n-4, 4)
    target(n-7, n-7, 2)
    for (let i = 8; i < n-8; i++) m[6][i] = m[i][6] = i % 2 ? -1 : 1
    const raw = (8 | mask) << 10
    let check = raw
    for (let i = 14; i >= 10; i--) if (check & (1 << i)) check ^= 0x537 << (i - 10)
    const format = (raw | check) ^ 0x5412
    for (let i = 0; i < 15; i++) {
      const color = (format >> i) & 1 ? 1 : -1
      if (i < 8) m[i < 6 ? i : i+1][8] = m[8][n-1-i] = color
      else m[8][i === 8 ? 7 : 14-i] = m[n-15+i][8] = color
    }
    m[n-8][8] = 1
    let bit = 0, up = true
    for (let right = n-1; right > 0; right -= 2) {
      if (right === 6) right--
      for (let line = 0; line < n; line++) {
        const y = up ? n-1-line : line
        for (let x = right; x >= right-1; x--) {
          if (m[y][x]) continue
          const dark = !!(words[bit >> 3] & (128 >> (bit % 8)))
          m[y][x] = dark !== masked(mask, x, y) ? 1 : -1
          bit++
        }
      }
      up = !up
    }
    return m
  }
  function penalty(m) {
    let cost = 0, black = 0
    for (let line = 0; line < n * 2; line++) {
      let run = 0, last = 0, pattern = 0
      for (let i = 0; i < n; i++) {
        const c = line < n ? m[line][i] : m[i][line-n]
        run = last === c ? run+1 : 1
        last = c
        if (run >= 5) cost += run === 5 ? 3 : 1
        pattern = ((pattern << 1) | (c > 0 ? 1 : 0)) & 2047
        if (i >= 10 && (pattern === 0x5d0 || pattern === 0x05d)) cost += 40
        if (line >= n) continue
        if (c > 0) black++
        if (i && line && c === m[line][i-1] && c === m[line-1][i] && c === m[line-1][i-1]) cost += 3
      }
    }
    return cost + Math.floor(Math.abs(black * 20 - n * n * 10) / (n * n)) * 10
  }
  let best, low = Infinity
  for (let mask = 0; mask < 8; mask++) {
    const m = build(mask), cost = penalty(m)
    if (cost < low) { best = m; low = cost }
  }
  let path = ''
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n;) {
      if (best[y][x] <= 0) { x++; continue }
      const start = x
      while (x < n && best[y][x] > 0) x++
      path += 'M' + (start + 4) + ' ' + (y + 4) + 'h' + (x - start) + 'v1H' + (start + 4) + 'Z'
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" class="inviteQR" role="img" aria-label="扫码加入本次活动" width="245" height="245" viewBox="0 0 49 49" shape-rendering="crispEdges"><rect width="49" height="49" fill="#fff"/><path fill="#000" d="' + path + '"/></svg>'
}
