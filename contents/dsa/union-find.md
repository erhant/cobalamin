# Union-Find (DSU)

Also known as **Disjoint Set Union (DSU)**. Maintains a partition of $\{0, 1, ..., n−1\}$ into disjoint sets, supporting two operations:

- $\operatorname{find}(x)$ — return a canonical representative of the set containing $x$.
- $\operatorname{union}(x, y)$ — merge the sets containing $x$ and $y$.

Two elements are in the same set iff $\operatorname{find}(x) = \operatorname{find}(y)$. That's the whole API.

It's the right tool whenever you're building up an **equivalence relation incrementally** and want to keep asking "are these two in the same group?". Typical problems:

- Dynamic connectivity in an undirected graph (edges stream in, queries ask if `u` and `v` are connected).
- Kruskal's MST — add the next cheapest edge iff it joins two different components.
- Cycle detection while adding edges — a new edge creates a cycle iff its endpoints are already unioned.
- Counting connected components, or the size of each.
- Any "these items are interchangeable under a set of pairwise rules" constraint (see the example below).

## Implementation

Start with the smallest thing that works: parent pointers plus **path compression**. Each node stores a pointer to its parent; roots point at themselves. During `find`, rewire every node on the path to point directly at the root, so the next `find` on any of them is $O(1)$.

```typescript
class UnionFind {
  // representative (parent) pointers
  // roots satisfy `repr[i] === i`
  repr: number[];

  constructor(n: number) {
    this.repr = new Array(n);
    for (let i = 0; i < n; i++) this.repr[i] = i;
  }

  find(x: number): number {
    if (this.repr[x] !== x) {
      // path compression: point x straight at the root, and every node
      // above it too, as the recursion unwinds
      this.repr[x] = this.find(this.repr[x]);
    }
    return this.repr[x];
  }

  union(x: number, y: number): void {
    x = this.find(x);
    y = this.find(y);
    // hang one root under the other — arbitrary, no balancing yet
    if (x !== y) this.repr[x] = y;
  }
}
```

```python
class UnionFind:
    def __init__(self, n):
        # representative (parent) pointers
        # roots satisfy repr[i] == i
        self.repr = list(range(n))

    def find(self, x):
        if self.repr[x] != x:
            # path compression: point x straight at the root, and every node
            # above it too, as the recursion unwinds
            self.repr[x] = self.find(self.repr[x])
        return self.repr[x]

    def union(self, x, y):
        # hang one root under the other: arbitrary, no balancing yet
        self.repr[self.find(x)] = self.find(y)
```

This is already enough for most problems: with path compression, each operation is $O(\log n)$ amortized — flat enough that you won't notice it for contest-sized `n`. The one weak spot is `union` hanging roots arbitrarily: an adversarial union order can grow a long chain before a `find` compresses it.

**Union by rank** closes that gap. `rank[x]` is an upper bound on the height of the tree rooted at `x`; always hang the shorter tree under the taller one so the combined tree stays shallow. Nothing else changes — one new field, one new line in the constructor, and a different `union`:

```typescript
// in the constructor, alongside repr
this.rank = new Array(n).fill(0);

union(x: number, y: number): void {
  x = this.find(x);
  y = this.find(y);
  if (x === y) return;
  // attach the shorter tree under the taller root
  if (this.rank[x] < this.rank[y]) [x, y] = [y, x];
  this.repr[y] = x;
  // the height only grows when both trees were equally tall
  if (this.rank[x] === this.rank[y]) this.rank[x]++;
}
```

```python
# in __init__, alongside repr
self.rank = [0] * n

def union(self, x, y):
    x, y = self.find(x), self.find(y)
    if x == y:
        return
    # attach the shorter tree under the taller root
    if self.rank[x] < self.rank[y]:
        x, y = y, x
    self.repr[y] = x
    # the height only grows when both trees were equally tall
    if self.rank[x] == self.rank[y]:
        self.rank[x] += 1
```

With both optimizations, each operation is $O(\alpha(n))$ amortized — inverse Ackermann, effectively constant for any `n` that fits in memory ($\alpha(n) \le 4$ for $n < 2^{65536}$).

**Recursion caveat.** The recursive `find` can blow the JS stack on adversarial inputs (a long chain before the first compression), and Python's default limit is only 1000 frames. For large `n`, use a two-pass iterative version: walk up to the root, then walk again to point everything at it.

## Common Variants

The two-op skeleton above covers most problems unchanged. A handful of small variants show up often enough to recognize on sight — the problem hints which to reach for.

- **Component size / count.** Replace `rank[]` with `size[]`: attach smaller under larger, sum sizes on merge. Same $\alpha(n)$ bound, and `size[find(x)]` answers component-size queries for free. Track a separate `components` counter (start at $n$, decrement on each successful union) for instant "how many groups?".
- **Non-integer keys.** If nodes aren't $0 \ldots n - 1$ (strings, coordinates, pairs), either pre-map each distinct key to an index, or replace `repr: number[]` with `repr: Map<K, K>` and initialize entries lazily on first touch. The algorithm is unchanged; only the storage changes.
- **Weighted (potential) DSU.** Alongside the parent pointer, store an offset `w[x]` meaning "distance from `x` to its parent" under some group operation (addition, XOR, ratio). Answers the _relation_ between `x` and `y`, not just whether they're related. Used for "given constraints $a_i - a_j = v_{ij}$, are they consistent?" or currency-conversion graphs. `find` must accumulate the offset along the path to the root as it compresses.
- **Bipartite / 2-coloring DSU.** Potential DSU where the offset is a single parity bit. A new edge $(u, v)$ that would close an odd-length cycle means the graph isn't bipartite. Cleaner than online BFS 2-coloring when edges arrive one at a time.
- **Rollback / offline DSU.** Drop path compression (you can't cheaply undo a flattened path) and keep union-by-rank. Push enough state (the two roots touched, their previous `rank` values) onto an undo stack to revert the last union. Operations become $O(\log n)$ instead of $O(\alpha(n))$. Needed when queries are processed offline in a sweep order that requires unwinding — small-to-large / DSU-on-tree, divide-and-conquer over edges, persistent connectivity queries.

**Rule of thumb.** If the problem asks only about _membership_ (connected? same group? cycle formed?), the base class is enough. If it asks for _more than membership_ (size, relation, parity, rollback), reach for the matching variant.

## Example: Minimum Hamming Distance with Allowed Swaps

> Given `source` and `target` of length `n`, and pairs `allowedSwaps[i] = [a, b]` meaning you can swap `source[a]` and `source[b]` any number of times, minimize the Hamming distance between `source` and `target`.

**Key insight.** Swaps are transitive on positions: if you can swap `(a, b)` and `(b, c)`, then `source[a]`, `source[b]`, `source[c]` can be placed in **any** order across those three indices (any transposition-generated permutation). So `allowedSwaps` defines an equivalence relation on indices, and within each connected component of positions, the multiset of `source` values can be permuted freely.

That turns the problem into a **multiset-matching** question per component:

- Let $S_c$ = multiset of `source[i]` for indices `i` in component `c`.
- Let $T_c$ = multiset of `target[i]` for indices `i` in component `c`.
- Minimum mismatches in component `c` is $|c| - |S_c \cap T_c|$.
- Answer is the sum over all components.

```typescript
function minimumHammingDistance(
  source: number[],
  target: number[],
  allowedSwaps: number[][],
): number {
  const n = source.length;

  // indices landing in the same component can be permuted freely
  const uf = new UnionFind(n);
  for (const [a, b] of allowedSwaps) uf.union(a, b);

  // root -> (value -> count): the multiset of source values each component holds
  const sets = new Map<number, Map<number, number>>();
  for (let i = 0; i < n; i++) {
    const root = uf.find(i);
    if (!sets.has(root)) sets.set(root, new Map());
    const cnt = sets.get(root)!;
    cnt.set(source[i], (cnt.get(source[i]) ?? 0) + 1);
  }

  // spend one copy of target[i] out of its component, or eat the mismatch
  let ans = 0;
  for (let i = 0; i < n; i++) {
    const cnt = sets.get(uf.find(i))!;
    const have = cnt.get(target[i]) ?? 0;
    if (have > 0) cnt.set(target[i], have - 1);
    else ans++;
  }
  return ans;
}
```

```python
from collections import Counter, defaultdict

def minimum_hamming_distance(source, target, allowed_swaps):
    # indices landing in the same component can be permuted freely
    uf = UnionFind(len(source))
    for a, b in allowed_swaps:
        uf.union(a, b)

    # root -> the multiset of source values its component holds
    sets = defaultdict(Counter)
    for i, x in enumerate(source):
        sets[uf.find(i)][x] += 1

    # spend one copy of the target value out of its component, or eat the mismatch
    ans = 0
    for i, x in enumerate(target):
        cnt = sets[uf.find(i)]
        if cnt[x] > 0:
            cnt[x] -= 1
        else:
            ans += 1
    return ans
```

$O(n \cdot \alpha(n) + m \cdot \alpha(n))$ time where `m = allowedSwaps.length`, $O(n)$ space.

**What to take away.** The DSU part is mechanical — the insight is recognizing that a relation generated by pairs closes under transitivity, and that's exactly what Union-Find computes for you. Whenever the problem says "you can do X between these pairs, any number of times, in any order", reach for DSU.

> [!TIP]
> [1722 Minimize Hamming Distance After Swap Operations](https://leetcode.com/problems/minimize-hamming-distance-after-swap-operations/) · [547 Number of Provinces](https://leetcode.com/problems/number-of-provinces/) · [684 Redundant Connection](https://leetcode.com/problems/redundant-connection/) · [952 Largest Component Size by Common Factor](https://leetcode.com/problems/largest-component-size-by-common-factor/) · [1631 Path With Minimum Effort](https://leetcode.com/problems/path-with-minimum-effort/) (Kruskal-style)
