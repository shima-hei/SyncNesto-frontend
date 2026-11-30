export type Point = { x: number; y: number };
export type Rect = Point & { width: number; height: number };
export type Port = "top" | "right" | "bottom" | "left";
export type ManualRoute = {
  source_port: Port;
  target_port: Port;
  points: Point[];
};

const clearance = 12;
const directions: Record<Port, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
const ports = Object.keys(directions) as Port[];

function port(rect: Rect, side: Port, lane = 0) {
  const { x, y } = directions[side];
  return {
    x: rect.x + Math.round((rect.width * (x + 1)) / 2) + (x === 0 ? lane : 0),
    y: rect.y + Math.round((rect.height * (y + 1)) / 2) + (y === 0 ? lane : 0),
  };
}

function outside(point: Point, side: Port): Point {
  const delta = directions[side];
  return { x: point.x + clearance * delta.x, y: point.y + clearance * delta.y };
}

const distance = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function segmentIsClear(a: Point, b: Point, obstacles: Rect[]): boolean {
  if (a.x !== b.x && a.y !== b.y) return false;
  return obstacles.every(({ x, y, width, height }) => {
    if (a.x === b.x) {
      return (
        a.x <= x ||
        a.x >= x + width ||
        Math.max(a.y, b.y) <= y ||
        Math.min(a.y, b.y) >= y + height
      );
    }
    return (
      a.y <= y ||
      a.y >= y + height ||
      Math.max(a.x, b.x) <= x ||
      Math.min(a.x, b.x) >= x + width
    );
  });
}

function simplify(points: Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const last = result.at(-1);
    if (last && distance(last, point) === 0) continue;
    const before = result.at(-2);
    if (
      before &&
      last &&
      distance(before, last) + distance(last, point) ===
        distance(before, point) &&
      ((before.x === last.x && last.x === point.x) ||
        (before.y === last.y && last.y === point.y))
    )
      result.pop();
    result.push(point);
  }
  return result;
}

function clear(points: Point[], obstacles: Rect[]) {
  return points
    .slice(1)
    .every((point, index) => segmentIsClear(points[index], point, obstacles));
}

function inflate(rect: Rect): Rect {
  return {
    x: rect.x - clearance,
    y: rect.y - clearance,
    width: rect.width + 2 * clearance,
    height: rect.height + 2 * clearance,
  };
}

function shortRoutes(a: Point, b: Point): Point[][] {
  const midX = Math.round((a.x + b.x) / 2);
  const midY = Math.round((a.y + b.y) / 2);
  return [
    [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b],
    [a, { x: a.x, y: midY }, { x: b.x, y: midY }, b],
    [a, { x: a.x, y: b.y }, b],
    [a, { x: b.x, y: a.y }, b],
  ];
}

/** Search a grid formed by obstacle boundaries. States include the incoming axis for bend cost. */
function detour(
  a: Point,
  b: Point,
  obstacles: Rect[],
  initialAxis: number,
  penalty: (a: Point, b: Point) => number = () => 0,
): Point[] | undefined {
  const xs = [
    ...new Set([a.x, b.x, ...obstacles.flatMap((r) => [r.x, r.x + r.width])]),
  ]
    .filter((value) => value >= 0)
    .sort((l, r) => l - r);
  const ys = [
    ...new Set([a.y, b.y, ...obstacles.flatMap((r) => [r.y, r.y + r.height])]),
  ]
    .filter((value) => value >= 0)
    .sort((l, r) => l - r);
  type State = {
    x: number;
    y: number;
    axis: number;
    cost: number;
    estimate: number;
    previous?: State;
  };
  const queue: State[] = [];
  const best = new Map<number, number>();
  function push(state: State) {
    let index = queue.length;
    queue.push(state);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (queue[parent].estimate <= state.estimate) break;
      queue[index] = queue[parent];
      index = parent;
    }
    queue[index] = state;
  }
  function pop() {
    const first = queue[0];
    const tail = queue.pop()!;
    let index = 0;
    while (index * 2 + 1 < queue.length) {
      let child = index * 2 + 1;
      if (queue[child + 1]?.estimate < queue[child].estimate) child++;
      if (queue[child].estimate >= tail.estimate) break;
      queue[index] = queue[child];
      index = child;
    }
    if (queue.length) queue[index] = tail;
    return first;
  }
  const key = (x: number, y: number, axis: number) =>
    (y * xs.length + x) * 2 + axis;
  const start = {
    x: xs.indexOf(a.x),
    y: ys.indexOf(a.y),
    axis: initialAxis,
    cost: 0,
    estimate: distance(a, b),
  };
  push(start);
  best.set(key(start.x, start.y, start.axis), 0);
  for (let visited = 0; queue.length && visited < 5000; visited++) {
    const state = pop();
    if (state.cost !== best.get(key(state.x, state.y, state.axis))) continue;
    const point = { x: xs[state.x], y: ys[state.y] };
    if (distance(point, b) === 0) {
      const path: Point[] = [];
      for (
        let current: State | undefined = state;
        current;
        current = current.previous
      )
        path.push({ x: xs[current.x], y: ys[current.y] });
      return path.reverse();
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = state.x + dx;
      const y = state.y + dy;
      if (xs[x] === undefined || ys[y] === undefined) continue;
      const next = { x: xs[x], y: ys[y] };
      const axis = dx ? 0 : 1;
      const cost =
        state.cost +
        distance(point, next) +
        penalty(point, next) +
        (axis === state.axis ? 0 : 24);
      const nextKey = key(x, y, axis);
      if (
        cost >= (best.get(nextKey) ?? Infinity) ||
        !segmentIsClear(point, next, obstacles)
      )
        continue;
      best.set(nextKey, cost);
      push({
        x,
        y,
        axis,
        cost,
        estimate: cost + distance(next, b),
        previous: state,
      });
    }
  }
}

export type RouteSegment = {
  horizontal: boolean;
  axis: number;
  start: number;
  end: number;
};

function segment(a: Point, b: Point): RouteSegment {
  const horizontal = a.y === b.y;
  const start = horizontal ? a.x : a.y;
  const end = horizontal ? b.x : b.y;
  return {
    horizontal,
    axis: horizontal ? a.y : a.x,
    start: Math.min(start, end),
    end: Math.max(start, end),
  };
}

export function pathSegments(points: Point[]): RouteSegment[] {
  return points.slice(1).map((point, i) => segment(points[i], point));
}

function congestion(a: Point, b: Point, occupied: RouteSegment[]) {
  const next = segment(a, b);
  let cost = 0;
  for (const other of occupied) {
    if (next.horizontal === other.horizontal) {
      const gap = Math.abs(next.axis - other.axis);
      if (gap >= clearance) continue;
      const overlap =
        Math.min(next.end, other.end) - Math.max(next.start, other.start);
      if (overlap > 0) cost += overlap * (gap === 0 ? 6 : 1 - gap / clearance);
    } else if (
      next.start < other.axis &&
      other.axis < next.end &&
      other.start < next.axis &&
      next.axis < other.end
    )
      cost += 32;
  }
  return cost;
}

export function routeConnection(
  source: Rect,
  target: Rect,
  nodes: Rect[],
  options: {
    vertical?: boolean;
    lane?: number;
    manual?: ManualRoute;
    ports?: [Port, Port];
    occupied?: RouteSegment[];
  } = {},
): { points: Point[]; route: ManualRoute } | undefined {
  const { vertical, lane = 0, manual, occupied = [] } = options;
  const obstacles = nodes.map(inflate);
  const sourceOthers = nodes.filter((node) => node !== source);
  const targetOthers = nodes.filter((node) => node !== target);
  const self = source === target;
  const preferred: [Port, Port] = self
    ? ["right", "bottom"]
    : vertical
      ? target.y >= source.y
        ? ["bottom", "top"]
        : ["top", "bottom"]
      : target.x >= source.x
        ? ["right", "left"]
        : ["left", "right"];
  const alternatives: [Port, Port][] = [
    preferred,
    ...ports.flatMap((from) =>
      ports.flatMap((to): [Port, Port][] =>
        from === preferred[0] && to === preferred[1] ? [] : [[from, to]],
      ),
    ),
  ];
  const pairs = manual
    ? [[manual.source_port, manual.target_port] as [Port, Port]]
    : options.ports
      ? [options.ports]
      : alternatives;
  const candidates = pairs.flatMap(([source_port, target_port]) => {
    if (self && source_port === target_port) return [];
    const start = port(source, source_port, lane);
    const end = port(target, target_port, lane);
    const a = outside(start, source_port);
    const b = outside(end, target_port);
    if (
      !segmentIsClear(start, a, sourceOthers) ||
      !segmentIsClear(b, end, targetOthers)
    )
      return [];
    return [{ source_port, target_port, start, end, a, b }];
  });
  const finish = (candidate: (typeof candidates)[number], inner: Point[]) => ({
    points: simplify([candidate.start, ...inner, candidate.end]),
    route: {
      source_port: candidate.source_port,
      target_port: candidate.target_port,
      points: simplify(inner),
    },
  });
  const valid = (path: Point[]) =>
    path.every((p) => p.x >= 0 && p.y >= 0) && clear(path, obstacles);
  if (manual) {
    const [candidate] = candidates;
    if (!candidate) return;
    const { a, b } = candidate;
    const middle = manual.points.slice(1, -1);
    if (!middle.length)
      return valid([a, b]) ? finish(candidate, [a, b]) : undefined;
    const head = middle[0];
    const tail = middle.at(-1)!;
    const [oldA] = manual.points;
    const oldB = manual.points.at(-1)!;
    const path = [
      a,
      oldA.x === head.x ? { x: a.x, y: head.y } : { x: head.x, y: a.y },
      ...middle,
      oldB.x === tail.x ? { x: b.x, y: tail.y } : { x: tail.x, y: b.y },
      b,
    ];
    if (valid(path)) return finish(candidate, path);
    return;
  }
  const penalty = (a: Point, b: Point) => congestion(a, b, occupied);
  let best:
    | { result: ReturnType<typeof finish>; cost: number; congestion: number }
    | undefined;
  function consider(candidate: (typeof candidates)[number], path: Point[]) {
    if (!valid(path)) return;
    const result = finish(candidate, path);
    const crowded = result.points
      .slice(1)
      .reduce((sum, point, i) => sum + penalty(result.points[i], point), 0);
    const length = result.points
      .slice(1)
      .reduce((sum, point, i) => sum + distance(result.points[i], point), 0);
    const cost =
      length +
      crowded +
      (result.points.length - 2) * 24 +
      (candidate === candidates[0] ? 0 : 18);
    if (!best || cost < best.cost) best = { result, cost, congestion: crowded };
  }
  for (const candidate of candidates) {
    for (const path of shortRoutes(candidate.a, candidate.b))
      consider(candidate, path);
    if (best?.result.points.length === 2 && !best.congestion)
      return best.result;
  }
  if (best && best.congestion <= 36) return best.result;
  for (const candidate of candidates.slice(0, best ? 3 : candidates.length)) {
    const path = detour(
      candidate.a,
      candidate.b,
      obstacles,
      directions[candidate.source_port].x ? 0 : 1,
      penalty,
    );
    if (path) consider(candidate, path);
    if (best && best.congestion <= 36) break;
  }
  return best?.result;
}

export function moveSegment(
  points: Point[],
  index: number,
  coordinate: number,
): Point[] {
  const a = points[index];
  const b = points[index + 1];
  if (!a || !b) return points;
  const axis = a.x === b.x ? "x" : "y";
  const changed = [
    { ...a, [axis]: coordinate },
    { ...b, [axis]: coordinate },
  ];
  return simplify([
    ...points.slice(0, index),
    ...(index === 0 ? [a] : []),
    ...changed,
    ...(index + 2 === points.length ? [b] : []),
    ...points.slice(index + 2),
  ]);
}

export function addBends(
  points: Point[],
  index: number,
  distance = 24,
): Point[] {
  const a = points[index];
  const b = points[index + 1];
  if (!a || !b || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 48) return points;
  const first = {
    x: Math.round((2 * a.x + b.x) / 3),
    y: Math.round((2 * a.y + b.y) / 3),
  };
  const second = {
    x: Math.round((a.x + 2 * b.x) / 3),
    y: Math.round((a.y + 2 * b.y) / 3),
  };
  const axis = a.x === b.x ? "x" : "y";
  return [
    ...points.slice(0, index + 1),
    first,
    { ...first, [axis]: first[axis] + distance },
    { ...second, [axis]: second[axis] + distance },
    second,
    ...points.slice(index + 1),
  ];
}

export function removeBends(points: Point[], segment: number): Point[] {
  for (const index of [segment - 1, segment, segment - 2]) {
    const a = points[index];
    const b = points[index + 3];
    if (
      index < 0 ||
      !a ||
      !b ||
      (a.x !== b.x && a.y !== b.y) ||
      (a.x === b.x && a.y === b.y)
    )
      continue;
    return simplify([
      ...points.slice(0, index + 1),
      ...points.slice(index + 3),
    ]);
  }
  return points;
}

export function orthogonalPreview(
  source: Rect,
  end: Point,
  nodes: Rect[],
): Point[] | undefined {
  const start = port(source, "right");
  const a = outside(start, "right");
  if (
    !segmentIsClear(
      start,
      a,
      nodes.filter((node) => node !== source),
    )
  )
    return;
  const obstacles = nodes.map(inflate);
  const path =
    shortRoutes(a, end).find((points) => clear(points, obstacles)) ??
    detour(a, end, obstacles, 0);
  if (path) return simplify([start, ...path]);
}

export function polylinePath(points: Point[]): string {
  return points
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ");
}

export function layoutScreenDiagram(
  ids: number[],
  edges: { source_id: number; target_id: number }[],
  vertical: boolean,
  sizes?: Map<number, Pick<Rect, "width" | "height">>,
): Map<number, Point> {
  const ordered = new Set(ids);
  const outgoing = new Map<number, number[]>();
  const incoming = new Set<number>();
  for (const { source_id, target_id } of edges) {
    if (!ordered.has(source_id) || !ordered.has(target_id)) continue;
    outgoing.set(source_id, [...(outgoing.get(source_id) ?? []), target_id]);
    incoming.add(target_id);
  }
  const ranks = new Map<number, number>();
  const roots = ids.filter((id) => outgoing.has(id) && !incoming.has(id));
  for (const seed of [...roots, ...ids]) {
    if (ranks.has(seed) || !(outgoing.has(seed) || incoming.has(seed)))
      continue;
    const queue = [seed];
    ranks.set(seed, 0);
    for (let index = 0; index < queue.length; index++) {
      const source = queue[index];
      for (const target of outgoing.get(source) ?? []) {
        if (ranks.has(target)) continue;
        ranks.set(target, (ranks.get(source) ?? 0) + 1);
        queue.push(target);
      }
    }
  }
  const depth = Math.min(4, Math.max(1, ...ranks.values()));
  const buckets = Array.from({ length: depth + 1 }, () => [] as number[]);
  for (const [id, rank] of ranks) buckets[rank % buckets.length].push(id);
  const count = Math.max(0, ...buckets.map((bucket) => bucket.length));
  const positions = new Map<number, Point>();
  const maxWidth =
    sizes && Math.max(212, ...[...sizes.values()].map((size) => size.width));
  const maxHeight =
    sizes && Math.max(96, ...[...sizes.values()].map((size) => size.height));
  const coordinate = (column: number, row: number) => ({
    x:
      36 +
      (vertical ? row : column) *
        (maxWidth ? maxWidth + (vertical ? 40 : 100) : 306),
    y:
      42 +
      (vertical ? column : row) *
        (maxHeight ? maxHeight + (vertical ? 100 : 40) : 158),
  });
  for (const [column, bucket] of buckets.entries())
    bucket.forEach((id, row) => positions.set(id, coordinate(column, row)));
  ids
    .filter((id) => !ranks.has(id))
    .forEach((id, index) =>
      positions.set(
        id,
        coordinate(
          index % Math.max(3, buckets.length),
          count + Math.floor(index / Math.max(3, buckets.length)),
        ),
      ),
    );
  return positions;
}

/** Cut a short gap in the horizontal line at a crossing between unrelated segments. */
export function crossingPath(points: Point[], others: Point[][]): string {
  const segments = others.flatMap((route) =>
    route.slice(1).flatMap((end, index) => {
      const start = route[index];
      return start.x === end.x
        ? [
            {
              x: start.x,
              top: Math.min(start.y, end.y),
              bottom: Math.max(start.y, end.y),
            },
          ]
        : [];
    }),
  );
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];
    if (a.y === b.y) {
      const direction = Math.sign(b.x - a.x);
      const crossings = [
        ...new Set(
          segments
            .filter(
              (part) =>
                part.top + 5 < a.y &&
                a.y < part.bottom - 5 &&
                Math.min(a.x, b.x) + 7 < part.x &&
                part.x < Math.max(a.x, b.x) - 7,
            )
            .map((part) => part.x),
        ),
      ].sort((left, right) => direction * (left - right));
      let lastGap = a.x;
      for (const x of crossings) {
        if (Math.abs(x - lastGap) < 9) continue;
        path += ` L ${x - direction * 4} ${a.y} M ${x + direction * 4} ${a.y}`;
        lastGap = x;
      }
    }
    path += ` L ${b.x} ${b.y}`;
  }
  return path;
}
