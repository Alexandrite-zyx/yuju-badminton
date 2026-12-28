/* Doubles rotation engine. A flow assigns the exact number of appearances,
   then legal swaps improve the draw without changing any hard constraints. */
(() => {
  'use strict';
  const list = (n, make) => Array.from({length: n}, (_, i) => make(i));
  const sum = xs => xs.reduce((s, x) => s + x, 0);

  function randomSource(seed) {
    let x = (seed == null ? Math.random() * 4294967296 : Number(seed)) >>> 0;
    return () => {
      x = (x + 0x6D2B79F5) >>> 0;
      let z = Math.imul(x ^ x >>> 15, x | 1);
      z ^= z + Math.imul(z ^ z >>> 7, z | 61);
      return ((z ^ z >>> 14) >>> 0) / 4294967296;
    };
  }

  function shuffle(xs, rand) {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  }

  function network(size, source, sink) {
    const graph = list(size, () => []);
    function edge(from, to, cap) {
      const f = {to, cap}, rev = {to: from, cap: 0};
      f.reverse = rev;
      rev.reverse = f;
      graph[from].push(f);
      graph[to].push(rev);
      return f;
    }
    const depth = new Int32Array(size), cursor = new Int32Array(size);
    function send(v, left) {
      if (v === sink) return left;
      for (; cursor[v] < graph[v].length; cursor[v]++) {
        const e = graph[v][cursor[v]];
        if (e.cap && depth[e.to] === depth[v] + 1) {
          const sent = send(e.to, Math.min(left, e.cap));
          if (sent) {
            e.cap -= sent;
            e.reverse.cap += sent;
            return sent;
          }
        }
      }
      return 0;
    }
    function fill() {
      let total = 0;
      for (;;) {
        const queue = [source];
        depth.fill(-1);
        depth[source] = 0;
        for (let i = 0; i < queue.length; i++) {
          const v = queue[i];
          for (const e of graph[v]) {
            if (!e.cap || depth[e.to] !== -1) continue;
            depth[e.to] = depth[v] + 1;
            queue.push(e.to);
          }
        }
        if (depth[sink] < 0) return total;
        cursor.fill(0);
        let f;
        while ((f = send(source, 1e6))) total += f;
      }
    }
    return {edge, fill};
  }

  // Fill one court per round before filling second courts, and so on.
  // Spread any partial layer evenly over just the rounds where it fits.
  function distribute(total, capacities) {
    const rounds = capacities.length;
    if (capacities.every(c => c === capacities[0]))
      return list(rounds, r => Math.round((r+1) * total / rounds) - Math.round(r * total / rounds));
    const counts = capacities.map(() => 0);
    while (total > 0) {
      const available = capacities.reduce((s, cap, r) => s + (counts[r] < cap), 0);
      const take = Math.min(available, total);
      let j = 0;
      for (let r = 0; r < counts.length; r++) {
        if (counts[r] >= capacities[r]) continue;
        counts[r] += Math.round((j + 1) * take / available) - Math.round(j * take / available);
        j++;
      }
      total -= take;
    }
    return counts;
  }

  function allocate(players, rounds, capacities, games, locked, used, need, rand, mode, sameType, noExtraWomen, preferredCounts) {
    const n = players.length;
    let order = shuffle(list(n, i => i), rand);
    // When both counts are even, spread pairs of each gender around the
    // cycle. This keeps mixed matches possible without uneven byes.
    if ((mode === 'mixed' || sameType) && n % 2 === 0) {
      const women = order.filter(i => players[i].gender === 'F');
      const men = order.filter(i => players[i].gender !== 'F');
      if (women.length % 2 === 0) {
        const count = women.length;
        let carry = Math.floor(rand() * n);
        order = [];
        for (let k = 0; k < n / 2; k++) {
          carry += count;
          const group = carry >= n ? women : men;
          order.push(group.pop(), group.pop());
          if (carry >= n) carry -= n;
        }
      }
    }
    const total = n * games / 4, remaining = sum(need);
    const floor = [], ceiling = [], ideal = preferredCounts || distribute(total, capacities);
    for (let r = 0; r < rounds; r++) {
      let candidates = 0, mandatory = 0, men = 0;
      for (let i = 0; i < n; i++) {
        if (used[i * rounds + r] || !need[i]) continue;
        candidates++;
        if (noExtraWomen && players[i].gender !== 'F') men++;
        if (games === rounds) mandatory++;
      }
      floor.push(4 * Math.ceil(mandatory / 4));
      ceiling.push(4 * Math.min(capacities[r] - locked[r], Math.floor(candidates / 4), noExtraWomen ? men : Infinity));
    }
    // Without locks a repeated permutation gives an exact, evenly spaced
    // initial solution. No four-person game or round can contain duplicates.
    if (remaining === n * games) {
      let j = 0;
      const cycle = ideal.map(m => list(4 * m, () => order[j++ % n]));
      if (!noExtraWomen || cycle.every(row => row.filter(i => players[i].gender !== 'F').length >= row.length/4))
        return cycle;
    }
    let nodes = 0;
    function assign(low, high) {
      if (sum(low) > remaining || sum(high) < remaining || low.some((x, r) => x > high[r])) return null;
      if (++nodes > 256) return null;
      const want = low.slice();
      for (let k = sum(low); k < remaining; k += 4) {
        let best = -1, cost = Infinity;
        for (let r = 0; r < rounds; r++) {
          if (want[r] >= high[r]) continue;
          const priority = locked[r] + want[r] / 4 - 0.1 * ideal[r];
          if (priority < cost) { best = r; cost = priority; }
        }
        want[best] += 4;
      }
      // Forbid a second women's doubles match by reserving at least one
      // male player per free court. Pinned courts are outside this flow.
      const gate = n + rounds, src = gate + (noExtraWomen ? rounds : 0), sink = src + 1;
      const net = network(sink + 1, src, sink), edges = list(rounds, () => []);
      const caps = list(rounds, r => net.edge(n + r, sink, low[r]));
      const women = noExtraWomen && list(rounds, r => net.edge(gate + r, n + r, 3 * want[r]/4));
      for (let j = 0; j < n; j++) {
        const i = order[j];
        if (!need[i]) continue;
        net.edge(src, i, need[i]);
        // Prefer appearances spaced across the session.
        const ranked = [];
        let offset = 0;
        for (let r = 0; r < rounds; r++) {
          const width = want[r] + 4 * locked[r];
          if (high[r] && !used[i * rounds + r]) {
            ranked.push({r, preference: (j + n - offset) % n < width ? 0 : 1});
          }
          offset = (offset + width) % n;
        }
        ranked.sort((a, b) => a.preference - b.preference);
        const dest = noExtraWomen && players[i].gender === 'F' ? gate : n;
        for (const {r} of ranked) edges[r].push({i, arc: net.edge(i, dest + r, 1)});
      }
      // Fill lower bounds first. Later augmenting paths can reassign players
      // while retaining the minimum number of seats in each round.
      let filled = net.fill();
      if (filled !== sum(low)) return null;
      for (let r = 0; r < rounds; r++) caps[r].cap += want[r] - low[r];
      filled += net.fill();
      if (filled < remaining) {
        for (let r = 0; r < rounds; r++) {
          caps[r].cap += high[r] - want[r];
          if (women) women[r].cap += 3 * (high[r] - want[r]) / 4;
        }
        filled += net.fill();
        if (filled !== remaining) return null;
      }
      // A relaxed flow may leave a partial game. Branch on whole courts only.
      for (let r = 0; r < rounds; r++) {
        const seats = caps[r].reverse.cap;
        // After expanding the gates, a round using fewer courts may need
        // a smaller quota. Branch on keeping this size versus adding a game.
        if (seats % 4 === 0 && (!women || women[r].reverse.cap <= 3 * seats/4)) continue;
        const down = high.slice(), up = low.slice();
        down[r] = seats - seats % 4;
        up[r] = down[r] + 4;
        return seats < want[r]
          ? assign(up, high) || assign(low, down)
          : assign(low, down) || assign(up, high);
      }
      return edges.map(row => row.filter(e => e.arc.cap === 0).map(e => e.i));
    }
    if (total >= rounds && capacities.some(c => c !== capacities[0])) {
      // Locks can force an empty round. Try a game in each round first.
      const active = assign(floor.map((x,r) => locked[r] ? x : Math.max(x,4)), ceiling);
      if (active) return active;
      nodes = 0;
    }
    return assign(floor, ceiling);
  }

  // A 20-point gap in team averages and a 50-point spread on one court
  // are different quantities. Keep both on comparable scales, in Elo points.
  // The local repair tool uses the very same objective.
  function quality(mode, a, b, c, d, u, v, w, y, mates, foes, repeats, sameType = false) {
    const gap = Math.abs(a+b-c-d) / 40;
    const span = (Math.max(a,b,c,d) - Math.min(a,b,c,d)) / 50;
    const close = mode === 'similar';
    let value = (2.5 * gap + 2.8) * gap + (close ? 3.4 : 0.09) * span * span;
    if (close) value += 7 * Math.max(0,span-2.6)**2 + 4 * Math.max(0,gap-1.2)**2;
    value += (close ? 20 : 21) * mates + (close ? 1.6 : 3.1) * foes + 15 * repeats;
    if (mode === 'mixed') {
      const left = u !== v, right = w !== y;
      if (left !== right) value += 165;
      else if (!left) value += u === w ? 135 : 238;
    } else if (close && u+v !== w+y) {
      value += 1.6*(u+v-w-y)**2;
    }
    // Larger than the Elo and repetition cost of any two courts, including
    // at the editor's extreme rating limits. Odd headcounts remain legal.
    if (sameType && u+v !== w+y) value += 1e9;
    return value;
  }
  function foe(played) {
    return played + 2.5 * Math.max(0,played-1)**2 + 4 * Math.max(0,played-2)**2;
  }

  // Four sorted six-bit player indices identify a quartet independently
  // of the team assignment. Avoid reshuffling the same four every round.
  function groupKey(a,b,c,d) {
    const x=Math.min(a,b), y=Math.max(a,b), z=Math.min(c,d), t=Math.max(c,d);
    const u=Math.max(x,z), v=Math.min(y,t);
    return Math.min(x,z)<<18 | Math.min(u,v)<<12 | Math.max(u,v)<<6 | Math.max(y,t);
  }

  function canMove(played, rounds, maxRun, breaks, i, from, to) {
    // Only the consecutive run through the new appearance can grow.
    if (!maxRun) return true;
    const off = i * rounds;
    let run = 1;
    for (let r = to-1; r >= 0 && r !== from && !breaks[r+1] && played[off+r]; r--) run++;
    for (let r = to+1; r < rounds && r !== from && !breaks[r] && played[off+r]; r++) run++;
    return run <= maxRun;
  }

  // A rest planner may have grouped too many women into one round.
  // Trade only unpinned appearances, preserving counts and streak limits.
  function spreadMen(rows, players, played, maxRun, breaks, rand) {
    const rounds = rows.length;
    const spare = rows.map(row => row.filter(i => players[i].gender !== 'F').length - row.length/4);
    if (spare.every(x => x >= 0)) return true;
    rows.forEach((row,r) => { for (const i of row) played[i*rounds+r] = 1; });
    const order = shuffle(list(rounds, i => i), rand);
    const eligible = (i,r,s) => !played[i*rounds+s] && canMove(played, rounds, maxRun, breaks, i, r, s);
    for (const r of order) {
      if (spare[r] >= 0) continue;
      for (const s of order) {
        while (spare[r] < 0 && spare[s] > 0) {
          const a = rows[r].findIndex(i => players[i].gender === 'F' && eligible(i,r,s));
          const b = rows[s].findIndex(i => players[i].gender !== 'F' && eligible(i,s,r));
          if (a < 0 || b < 0) break;
          const i = rows[r][a], j = rows[s][b];
          rows[r][a] = j; rows[s][b] = i;
          played[i*rounds+r] = played[j*rounds+s] = 0;
          played[i*rounds+s] = played[j*rounds+r] = 1;
          spare[r]++; spare[s]--;
        }
        if (spare[r] === 0) break;
      }
      if (spare[r] < 0) return false;
    }
    return true;
  }

  function improve(players, rounds, games, mode, positions, rows, free, open, played, rand, sameType, withinRound, maxRun, breaks, noExtraWomen) {
    if (!free.length) return 0;
    const n = players.length;
    const strength = Float64Array.from(players, p => Number(p.rating));
    const female = Uint8Array.from(players, p => p.gender === 'F' ? 1 : 0);
    const mates = new Int32Array(n * n), foes = new Int32Array(n * n);
    const quartets = new Map();
    const mixed = mode === 'mixed', similar = mode === 'similar';
    const x = positions;
    function change(at, d) {
      const i = x[at], j = x[at+1], k = x[at+2], l = x[at+3];
      const key = groupKey(i,j,k,l);
      const count = (quartets.get(key)||0) + d;
      if(count)quartets.set(key,count); else quartets.delete(key);
      mates[i*n+j] += d; mates[j*n+i] += d;
      mates[k*n+l] += d; mates[l*n+k] += d;
      foes[i*n+k] += d; foes[k*n+i] += d;
      foes[i*n+l] += d; foes[l*n+i] += d;
      foes[j*n+k] += d; foes[k*n+j] += d;
      foes[j*n+l] += d; foes[l*n+j] += d;
    }
    function cost(i, j, k, l, repeats = quartets.get(groupKey(i,j,k,l)) || 0) {
      return quality(mode,strength[i],strength[j],strength[k],strength[l],
        female[i],female[j],female[k],female[l],mates[i*n+j] + mates[k*n+l],
        foe(foes[i*n+k]) + foe(foes[i*n+l]) + foe(foes[j*n+k]) + foe(foes[j*n+l]), repeats, sameType);
    }
    function current(at) { return cost(x[at], x[at+1], x[at+2], x[at+3]); }
    function pair(at) {
      const i = x[at], j = x[at+1], k = x[at+2], l = x[at+3];
      const repeats = quartets.get(groupKey(i,j,k,l)) || 0;
      const a = cost(i,j,k,l,repeats), b = cost(i,k,j,l,repeats), c = cost(i,l,k,j,repeats);
      if (a <= b && a <= c) return a;
      if (b <= c) { x[at+1] = k; x[at+2] = j; return b; }
      x[at+1] = l; x[at+3] = j; return c;
    }
    // Penalize large gaps between consecutive games and consecutive byes.
    // Half intervals at either end account for late starts and early finishes.
    const gameLimit = Math.ceil(games / Math.max(1, rounds - games));
    const restLimit = Math.ceil((rounds - games) / games);
    function spacing(i) {
      let lastGame = -1, lastBye = -1, g = 0, b = 0, excess = 0;
      const off = i * rounds;
      for (let r = 0; r < rounds; r++) {
        if (played[off+r]) {
          g += lastGame < 0 ? 2 * (r+0.5)**2 : (r-lastGame)**2;
          const over = r - lastBye - gameLimit;
          if (over > 0) excess += (2 * over - 1) * (gameLimit === 1 ? 3 : 30);
          lastGame = r;
        } else {
          b += lastBye < 0 ? 2 * (r+0.5)**2 : (r-lastBye)**2;
          const over = r - lastGame - restLimit;
          if (over > 0) excess += (2 * over - 1) * (games * 2 === rounds ? 3 : 11);
          lastBye = r;
        }
      }
      g += 2 * (rounds - lastGame - 0.5)**2;
      b += 2 * (rounds - lastBye - 0.5)**2;
      return 1.55 * (g * games + b * (rounds - games)) / rounds + excess;
    }
    const unlocked = new Set(free);
    const gaps = list(n, spacing);
    let score = sum(gaps);
    for (let at = 0; at < x.length; at += 4) {
      score += unlocked.has(at) ? pair(at) : current(at);
      change(at, 1);
    }
    const best = x.slice(), saved = new Int32Array(8);
    const steps = Math.min(105000, 2000 + free.length * (mixed ? 2400 : 1600));
    const initial = mixed ? 24 : similar ? 17 : 13;
    const decay = Math.log(0.12 / initial) / steps;
    let bestScore = score;
    for (let step = 0; step < steps; step++) {
      const first = free[Math.floor(rand() * free.length)], r = rows[first/4];
      const pool = withinRound || games === rounds || (open[r].length > 1 && rand() < 0.48) ? open[r] : free;
      const second = pool[Math.floor(rand() * pool.length)], s = rows[second/4];
      const two = first !== second, cross = r !== s;
      let a = first + Math.floor(rand() * 4), b = second + Math.floor(rand() * 4);
      if (cross) {
        for (let t = 0; t < 3 && played[x[a]*rounds+s]; t++) a = first + (a+1) % 4;
        for (let t = 0; t < 3 && played[x[b]*rounds+r]; t++) b = second + (b+1) % 4;
        if (played[x[a]*rounds+s] || played[x[b]*rounds+r]) continue;
        if (maxRun && (!canMove(played, rounds, maxRun, breaks, x[a], r, s) ||
                       !canMove(played, rounds, maxRun, breaks, x[b], s, r))) continue;
      }
      if (a === b) continue;
      const i = x[a], j = x[b];
      if (noExtraWomen && two && female[i] !== female[j]) {
        // The court losing a man must still contain at least one other man.
        const at = female[i] ? second : first;
        if (female[x[at]] + female[x[at+1]] + female[x[at+2]] + female[x[at+3]] === 3) continue;
      }
      let delta = 0, gi = 0, gj = 0;
      if (cross) {
        played[i*rounds+r] = played[j*rounds+s] = 0;
        played[i*rounds+s] = played[j*rounds+r] = 1;
        gi = spacing(i); gj = spacing(j);
        delta = (gi - gaps[i]) + (gj - gaps[j]);
      }
      for (let t = 0; t < 4; t++) { saved[t] = x[first+t]; saved[t+4] = x[second+t]; }
      change(first, -1);
      delta -= current(first);
      if (two) { change(second, -1); delta -= current(second); }
      x[a] = j; x[b] = i;
      delta += two && rand() > 0.12 ? pair(first) : current(first);
      change(first, 1);
      if (two) {
        delta += rand() > 0.12 ? pair(second) : current(second);
        change(second, 1);
      }
      if (delta <= 0 || rand() < Math.exp(-delta / (initial * Math.exp(decay * step)))) {
        if (cross) { gaps[i] = gi; gaps[j] = gj; }
        score += delta;
        if (score < bestScore) { bestScore = score; best.set(x); }
      } else {
        if (cross) {
          played[i*rounds+r] = played[j*rounds+s] = 1;
          played[i*rounds+s] = played[j*rounds+r] = 0;
        }
        change(first, -1);
        if (two) change(second, -1);
        for (let t = 0; t < 4; t++) { x[first+t] = saved[t]; x[second+t] = saved[t+4]; }
        change(first, 1);
        if (two) change(second, 1);
      }
    }
    positions.set(best);
    return bestScore;
  }

  function solve({players, courts, rounds, games, mode = 'balanced', fixed = [], seed,
                  capacities, attendance, sameType = false, allowAttendanceSwaps = false,
                  maxRun = 0, breaks, noExtraWomen = false, perPlayerGames, preferredCounts} = {}) {
    if (!Array.isArray(players) || players.length < 4) return {error: '双打至少需要 4 人。'};
    const n = players.length;
    if (![courts, rounds, games].every(v => Number.isInteger(v) && v >= 1))
      return {error: '场地数、轮数和每人场数都应为正整数。'};
    if (n > 64 || rounds > 60 || courts > 12) return {error: '最多支持 64 人、12 片场地和 60 轮。'};
    const physical = capacities === undefined ? list(rounds, () => courts) : capacities;
    if (!Array.isArray(physical) || physical.length !== rounds ||
        !Array.from(physical).every(c => Number.isInteger(c) && c >= 1 && c <= courts))
      return {error: '请为每轮设置 1 至 ' + courts + ' 片可用场地。'};
    const limits = physical.map(c => Math.min(c, Math.floor(n / 4)));
    if (breaks === undefined) breaks = list(rounds, () => false);
    if (!Array.isArray(breaks) || breaks.length !== rounds || !Array.from(breaks).every(x => typeof x === 'boolean'))
      return {error: '请检查各轮之间的休息设置。'};
    if (maxRun !== 0 && (!Number.isInteger(maxRun) || maxRun < 1 || attendance === undefined))
      return {error: '限制连打时，请提供各轮上场名单和正整数的连打上限。'};
    // After 3v3 rounds are reserved, each player's remaining doubles quota
    // may differ. In this mode even legal swaps must stay in the same round.
    const individual = perPlayerGames !== undefined;
    if (individual && (!Array.isArray(perPlayerGames) || perPlayerGames.length !== n ||
        !Array.from(perPlayerGames).every(k => Number.isInteger(k) && k >= 0 && k <= rounds)))
      return {error: '请按球员顺序设置每人的双打场数，范围为 0 至 ' + rounds + ' 场。'};
    if (individual && attendance === undefined)
      return {error: '单独设置每人双打场数时，请提供各轮双打上场名单。'};
    const targets = individual ? perPlayerGames : list(n, () => games);
    const appearances = sum(targets);
    if (appearances % 4) return {error: '总出场人次必须是 4 的倍数，请调整每人场数。'};
    const total = appearances / 4;
    if (total > sum(limits)) return {error: capacities === undefined
      ? '场地或时间不足，至少需要 ' + Math.ceil(total / limits[0]) + ' 轮。'
      : '按各轮可用场地和人数最多能排 ' + sum(limits) + ' 场，当前需要 ' + total + ' 场。'};
    if (preferredCounts && (!Array.isArray(preferredCounts) || preferredCounts.length !== rounds ||
        preferredCounts.some((k,r) => !Number.isInteger(k) || k < 0 || k > limits[r]) || sum(preferredCounts) !== total))
      return {error:'每轮计划场数与可用场地不符。'};
    const index = new Map();
    for (let i = 0; i < n; i++) {
      const p = players[i];
      if (!p || p.id == null || index.has(p.id)) return {error: '球员编号缺失或重复，请检查名单。'};
      if (!Number.isFinite(p.rating)) return {error: '请填写每名球员的 Elo 实力分。'};
      index.set(p.id, i);
    }
    const rand = randomSource(seed), need = targets.slice();
    const reserved = list(rounds, () => new Map()), locked = list(rounds, () => 0);
    const played = new Uint8Array(n * rounds);
    if (!Array.isArray(fixed)) return {error: '请检查锁定场次。'};
    for (const m of fixed) {
      if (!m || !Number.isInteger(m.r) || m.r < 0 || m.r >= rounds ||
          !Number.isInteger(m.c) ||
          !Array.isArray(m.a) || !Array.isArray(m.b) || m.a.length !== 2 || m.b.length !== 2)
        return {error: '锁定场次的轮次、场地或阵容不完整。'};
      const {r, c} = m;
      if (c < 0 || c >= physical[r])
        return {error: '第 ' + (r+1) + ' 轮只有 ' + physical[r] + ' 片场地，请调整或解锁该轮的 ' + (c+1) + ' 号场。'};
      if (reserved[r].has(c)) return {error: '第 ' + (r+1) + ' 轮的同一片场地被重复锁定。'};
      const group = [...m.a, ...m.b].map(id => index.get(id));
      for (const i of group) {
        if (i === undefined) return {error: '锁定场次中有球员已不在名单内。'};
        const name = players[i].name || '同一球员';
        if (played[i*rounds+r]) return {error: name + ' 在第 ' + (r+1) + ' 轮重复上场，请调整该轮或解除其他锁定。'};
        if (--need[i] < 0) return {error: individual
          ? name + ' 的锁定双打场数超过了预留的 ' + targets[i] + ' 场。'
          : name + ' 的锁定场数已超过每人 ' + games + ' 场，请先解锁一场。'};
        played[i*rounds+r] = 1;
      }
      reserved[r].set(c, group);
      locked[r]++;
    }
    if (noExtraWomen && need.reduce((s,k,i) => s + (players[i].gender === 'F' ? 0 : k), 0) < total - fixed.length)
      return {error: '剩余男生出场人次不足，无法让其余每场都至少有一名男生。'};
    // An externally planned attendance matrix includes all pinned seats.
    // Validate these rows first, then pass only the free players to arrange().
    let planned = null;
    if (attendance !== undefined) {
      if (!Array.isArray(attendance) || attendance.length !== rounds)
        return {error: '上场名单的轮数与赛程不符。'};
      planned = list(rounds, () => []);
      const counts = new Int32Array(n), streaks = new Int32Array(n);
      for (let r = 0; r < rounds; r++) {
        const row = attendance[r], present = new Set();
        const label = '第 ' + (r+1) + ' 轮';
        if (!Array.isArray(row) || row.length % 4 || row.length > limits[r] * 4)
          return {error: label + '的上场人数应为 4 的倍数，且不能超过 ' + limits[r]*4 + ' 人。'};
        for (const id of row) {
          const i = index.get(id);
          if (i === undefined) return {error: label + '的上场名单含有未参赛球员。'};
          if (present.has(i)) return {error: label + '有球员重复上场。'};
          present.add(i);
          counts[i]++;
          if (!played[i*rounds+r]) planned[r].push(i);
        }
        for (let i = 0; i < n; i++) {
          if (played[i*rounds+r] && !present.has(i))
            return {error: label + '的上场名单缺少锁定场次中的球员。'};
          streaks[i] = present.has(i) ? (breaks[r] ? 1 : streaks[i] + 1) : 0;
          if (maxRun && streaks[i] > maxRun)
            return {error: label + '有球员超过连打 ' + maxRun + ' 场的上限。'};
        }
      }
      if (counts.some((c,i) => c !== targets[i]))
        return {error: individual ? '双打上场名单与各球员的预留场数不符。' : '上场名单与每人 ' + games + ' 场的要求不符。'};
    }
    const withinRound = !!planned && (individual || !allowAttendanceSwaps);
    // Multiple starts allow the optimizer to change who rests together.
    // Cap work for long schedules and skip retries on fully pinned draws.
    const attempts = mode !== 'similar' || fixed.length === total ? 1 : total <= 36 ? 3 : total <= 72 ? 2 : 1;
    let best = null;
    for (let trial = 0; trial < attempts; trial++) {
      const active = played.slice();
      const byRound = planned ? planned.map(row => row.slice()) :
        allocate(players, rounds, limits, games, locked, active, need, rand, mode, sameType, noExtraWomen, preferredCounts);
      if (!byRound) continue;
      if (planned && noExtraWomen && !withinRound &&
          !spreadMen(byRound, players, active, maxRun, breaks, rand)) continue;
      const draw = arrange(byRound, active);
      if (draw && (!best || draw.score < best.score)) best = draw;
    }
    if (!best && noExtraWomen) return {error: '保留锁定对阵并保证人人等场时，无法避免额外女双。请调整女双所在轮次或其他锁定场次。'};
    if (!best) return {error: '保留这些锁定场次后，无法排出人人等场的赛程。请换一名球员或解锁其他未赛场次。'};
    return {matches:best.matches};

    function arrange(byRound, played) {
      const slots = new Int32Array(total * 4), rows = [], cols = [], free = [];
      const open = list(rounds, () => []);
      for (let r = 0; r < rounds; r++) {
        const row = shuffle(byRound[r], rand);
        if (mode === 'similar') row.sort((i,j) => players[i].rating - players[j].rating);
        if (mode === 'mixed' || sameType || noExtraWomen) {
          const f = row.filter(i => players[i].gender === 'F');
          const m = row.filter(i => players[i].gender !== 'F');
          if (noExtraWomen && m.length < row.length / 4) return null;
          row.length = 0;
          // If women outnumber men, use only as many 3:1 courts as needed.
          while (noExtraWomen && f.length > m.length) row.push(f.pop(), f.pop(), f.pop(), m.pop());
          while (f.length >= 2 && m.length >= 2) row.push(m.pop(), f.pop(), m.pop(), f.pop());
          row.push(...f, ...m);
        }
        for (const i of row) played[i*rounds+r] = 1;
        for (let c = 0; c < physical[r]; c++) {
          let group = reserved[r].get(c);
          const at = 4 * rows.length;
          if (!group) {
            if (!row.length) continue;
            group = row.splice(-4);
            free.push(at);
            open[r].push(at);
          }
          slots.set(group, at);
          rows.push(r);
          cols.push(c);
        }
      }
      const score = improve(players, rounds, games, mode, slots, rows, free, open, played, rand,
                            sameType, withinRound, maxRun, breaks, noExtraWomen);
      if (noExtraWomen && free.some(at => slots.subarray(at,at+4).every(i => players[i].gender === 'F')))
        return null;
      const id = slot => players[slots[slot]].id;
      return {score, matches: rows.map((r, m) => ({
        r, c: cols[m], a: [id(4*m), id(4*m+1)], b: [id(4*m+2), id(4*m+3)]
      }))};
    }
  }
  globalThis.Rota = {solve,quality,foe};
})();
