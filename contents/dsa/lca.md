# Lowest Common Ancestor (LCA)

The **lowest common ancestor** of $u$ and $v$ in a rooted tree is the deepest node that has both in its subtree. A node counts as its own ancestor.

```mermaid
graph TD
  4 --> 2
  4 --> 6
  2 --> 1
  2 --> 3
```

Walk up to the root from `1` and from `3`: `1 → 2 → 4` and `3 → 2 → 4`. **The LCA is where the two walks first meet**, here `2`. Every method below is a different way to find that meeting point, and all examples use this tree.

| Situation                         | Method                                                           | Build         | Query                 |
| --------------------------------- | ---------------------------------------------------------------- | ------------- | --------------------- |
| One query                         | [Recursion](#binary-tree)                                        | none          | $O(n)$                |
| One query, BST or parent pointers | [BST](#bst), [Parent Pointers](#parent-pointers)                 | none          | $O(h)$                |
| Many, or path min / max           | [Binary Lifting](./binary-lifting.md#lowest-common-ancestor-lca) | $O(n \log n)$ | $O(\log n)$           |
| Many, fastest queries             | [DFS order + sparse table](#dfs-order--sparse-table)             | $O(n \log n)$ | $O(1)$                |
| Many, all known upfront           | [Tarjan's offline](#tarjans-offline-algorithm)                   | none          | near $O(1)$ amortized |
| Path updates too                  | [Heavy-Light Decomposition](./heavy-light-decomposition.md)      | $O(n)$        | $O(\log n)$           |

## Single Query

### Binary Tree

Each node asks its left and right subtrees: **did you find a target?**

- Both say yes: they meet here.
- One says yes: pass its answer up.
- Neither: pass up `null`.

For `(1, 3)`, node `2` hears yes from both sides. Node `4` hears yes only from the left, so it passes `2` up.

```typescript
// assumes p and q are both in the tree
function lca(root: TreeNode | null, p: TreeNode, q: TreeNode): TreeNode | null {
  if (root === null || root === p || root === q) return root;
  const l = lca(root.left, p, q);
  const r = lca(root.right, p, q);
  // one target on each side: root is where they split
  if (l && r) return root;
  return l ?? r;
}
```

```python
# assumes p and q are both in the tree
def lca(root, p, q):
    if root is None or root is p or root is q:
        return root
    l = lca(root.left, p, q)
    r = lca(root.right, p, q)
    # one target on each side: root is where they split
    if l and r:
        return root
    return l or r
```

A target answers for itself without looking below. For `(2, 1)`, nobody ever visits `1`, but `2` is still right: `1` exists and wasn't found elsewhere, so it must be below `2`.

### If a Node May Be Missing

That argument breaks if `1` might not exist. `(2, 1)` and `(2, 99)` both return `2`, because the answer says *where* a target was found, not *how many* were. So **count** the targets, and **search below** a target too, or a hidden one is never counted.

```typescript
// null unless both p and q are in the tree
function lcaMaybe(root: TreeNode | null, p: TreeNode, q: TreeNode): TreeNode | null {
  let found = 0;
  function go(x: TreeNode | null): TreeNode | null {
    if (x === null) return null;
    // children first, so a target under another target is still counted
    const l = go(x.left);
    const r = go(x.right);
    if (x === p) found++;
    if (x === q) found++;
    if (x === p || x === q) return x;
    return l && r ? x : (l ?? r);
  }
  const ans = go(root);
  return found === 2 ? ans : null;
}
```

```python
# None unless both p and q are in the tree
def lca_maybe(root, p, q):
    found = 0

    def go(x):
        nonlocal found
        if x is None:
            return None
        # children first, so a target under another target is still counted
        l, r = go(x.left), go(x.right)
        found += (x is p) + (x is q)
        if x is p or x is q or (l and r):
            return x
        return l or r

    ans = go(root)
    return ans if found == 2 else None
```

### BST

The values say which way each target lies, so just walk down: **do both go the same way?** The first node where they don't is the LCA.

```typescript
function lcaBST(root: TreeNode, p: TreeNode, q: TreeNode): TreeNode {
  while (true) {
    if (p.val < root.val && q.val < root.val) root = root.left!;
    else if (p.val > root.val && q.val > root.val) root = root.right!;
    else return root;
  }
}
```

```python
def lca_bst(root, p, q):
    lo, hi = sorted((p.val, q.val))
    # both on the same side until lo <= root.val <= hi
    while not lo <= root.val <= hi:
        root = root.left if hi < root.val else root.right
    return root
```

The walk never checks that the targets are there: `(1, 2.5)` returns `2`, where they *would* split. If one may be missing, look both up first.

### Parent Pointers

One node may be deeper, so walking up in step could miss the meeting point. **Make both walks equally long**: on falling off the root, restart from the *other* node. Both then cover "my path + your path" and reach the LCA together, as in the intersection of two [linked lists](./linked-lists.md).

```typescript
function lcaParent(p: Node, q: Node): Node | null {
  let a: Node | null = p;
  let b: Node | null = q;
  while (a !== b) {
    a = a ? a.parent : q;
    b = b ? b.parent : p;
  }
  // null if they are in different trees: both fall off the end together
  return a;
}
```

```python
def lca_parent(p, q):
    a, b = p, q
    while a is not b:
        a = a.parent if a else q
        b = b.parent if b else p
    # None if they are in different trees: both fall off the end together
    return a
```

> [!TIP]
> [236 Lowest Common Ancestor of a Binary Tree](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/) · [1644 LCA of a Binary Tree II](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree-ii/) (may be missing) · [235 LCA of a Binary Search Tree](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-search-tree/) · [1650 LCA of a Binary Tree III](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree-iii/) · [1123 LCA of Deepest Leaves](https://leetcode.com/problems/lowest-common-ancestor-of-deepest-leaves/)

## Binary Lifting

The same walk up, **in big jumps**. Lift the deeper node to the other's depth, then try jumps of ..., 4, 2, 1 on both, taking one only if it keeps them apart. They stop just below the LCA. The code is in [Binary Lifting](./binary-lifting.md#lowest-common-ancestor-lca).

## DFS Order + Sparse Table

**Turn the tree into a list.** Write the nodes in the order DFS enters them (see [Tree Flattening](./tree-flattening.md)), with each one's parent:

| `tin`  | 0 | 1 | 2 | 3 | 4 |
| ------ | - | - | - | - | - |
| node   | 4 | 2 | 1 | 3 | 6 |
| parent | - | 4 | 2 | 2 | 4 |

To get from `1` to `6`, DFS must back up to their LCA and enter a new child of it. So with $u$ entered before $v$, look at the nodes entered **after $u$, up to and including $v$**: here `3` and `6`, with parents `2` and `4`. That new child is among them, and its parent is the LCA. The rest are also strictly below the LCA, so none of their parents was entered earlier.

So the LCA is the **earliest-entered parent** in that range, a range-min that a [sparse table](./sparse-table.md) answers in $O(1)$.

```typescript
// order[t] = node entered at time t, sp[0][t] = tin of its parent
const tin = new Array<number>(n);
const order: number[] = [];
const sp: number[][] = [[]];

// explicit stack of [node, parent], so deep trees don't overflow
const stack: [number, number][] = [[0, -1]];
while (stack.length > 0) {
  const [u, p] = stack.pop()!;
  tin[u] = order.length;
  order.push(u);
  sp[0].push(p === -1 ? 0 : tin[p]);
  for (const v of adj[u]) if (v !== p) stack.push([v, u]);
}

for (let k = 1; 1 << k <= n; k++) {
  const prev = sp[k - 1];
  const half = 1 << (k - 1);
  const row: number[] = [];
  for (let i = 0; i + (1 << k) <= n; i++) row.push(Math.min(prev[i], prev[i + half]));
  sp.push(row);
}

function lca(u: number, v: number): number {
  if (u === v) return u;
  let l = tin[u];
  let r = tin[v];
  if (l > r) [l, r] = [r, l];
  // the range is (l, r], covered by two overlapping windows of length 2^k
  const k = 31 - Math.clz32(r - l);
  return order[Math.min(sp[k][l + 1], sp[k][r - (1 << k) + 1])];
}
```

```python
# order[t] = node entered at time t, sp[0][t] = tin of its parent
tin = [0] * n
order = []
sp = [[]]

# explicit stack of (node, parent), so deep trees don't overflow
stack = [(0, -1)]
while stack:
    u, p = stack.pop()
    tin[u] = len(order)
    order.append(u)
    sp[0].append(0 if p == -1 else tin[p])
    stack.extend((v, u) for v in adj[u] if v != p)

half = 1
while 2 * half <= n:
    # zip stops at the last full window
    sp.append([min(x, y) for x, y in zip(sp[-1], sp[-1][half:])])
    half *= 2

def lca(u, v):
    if u == v:
        return u
    l, r = sorted((tin[u], tin[v]))
    # the range is (l, r], covered by two overlapping windows of length 2^k
    k = (r - l).bit_length() - 1
    return order[min(sp[k][l + 1], sp[k][r - (1 << k) + 1])]
```

The textbook version tours $2n - 1$ entries, repeating a node after each child, and takes the shallowest one in the range. Same idea, bigger table.

## Tarjan's Offline Algorithm

**Let one DFS do the climbing for all queries.** When it finishes a subtree, glue it to its parent with a [Union-Find](./union-find.md). Finishing `1` glues it to `2`, so when DFS reaches `3`, the answer to `(1, 3)` is whatever `1` is glued to: `2`.

In general, a visited $v$ is glued to its deepest ancestor that is still unfinished. That is exactly where the path to the current node $u$ branches off, so it is their LCA.

```typescript
function offlineLca(adj: number[][], queries: [number, number][]): number[] {
  const n = adj.length;
  // the queries touching each node, as [other end, query index]
  const at: [number, number][][] = Array.from({ length: n }, () => []);
  queries.forEach(([u, v], i) => {
    at[u].push([v, i]);
    at[v].push([u, i]);
  });

  const ans = new Array<number>(queries.length);
  const seen = new Array<boolean>(n).fill(false);
  const uf = new UnionFind(n);
  function dfs(u: number, p: number): void {
    seen[u] = true;
    for (const v of adj[u]) {
      if (v === p) continue;
      dfs(v, u);
      // v's set hangs under u, so u becomes the representative
      uf.union(v, u);
    }
    // answered once, by whichever endpoint is finished second
    for (const [v, i] of at[u]) if (seen[v]) ans[i] = uf.find(v);
  }
  dfs(0, -1);
  return ans;
}
```

```python
def offline_lca(adj, queries):
    n = len(adj)
    # the queries touching each node, as (other end, query index)
    at = [[] for _ in range(n)]
    for i, (u, v) in enumerate(queries):
        at[u].append((v, i))
        at[v].append((u, i))

    ans = [None] * len(queries)
    seen = [False] * n
    uf = UnionFind(n)

    def dfs(u, p):
        seen[u] = True
        for v in adj[u]:
            if v == p:
                continue
            dfs(v, u)
            # v's set hangs under u, so u becomes the representative
            uf.union(v, u)
        # answered once, by whichever endpoint is finished second
        for v, i in at[u]:
            if seen[v]:
                ans[i] = uf.find(v)

    dfs(0, -1)
    return ans
```

This needs the basic DSU, where `union(x, y)` hangs `x` under `y`. With union by rank or size, store the open ancestor separately per root. The DFS is recursive, so use an explicit stack for deep trees.

## Edge Cases

- **One node above the other, or the same node twice**: nothing special. A walk includes its start, so `2 → 4` and `1 → 2 → 4` meet at `2`.
- **A missing node**: only `lcaMaybe` checks. The plain recursion and the BST walk can return a wrong node silently.
- **Different trees of a forest**: the walks never meet. Compare component ids first, or add a fake root above every tree. If that comes out as the LCA, the trees were different.

## Uses

Write $w = \operatorname{lca}(u, v)$.

- **Distance**: $\text{depth}[u] + \text{depth}[v] - 2 \cdot \text{depth}[w]$. With weighted edges, use the distance from the root in place of depth.
- **Path sum over nodes**: $S[u] + S[v] - 2 \cdot S[w] + \text{val}[w]$, with $S[x]$ the sum from the root to $x$. Min and max can't be subtracted, so use [Binary Lifting](./binary-lifting.md#aggregates-along-jumps).
- **Is $x$ on the path?** Iff $\text{dist}(u, x) + \text{dist}(x, v) = \text{dist}(u, v)$.
- **Closest node to $x$ on the path**: the deepest of $\operatorname{lca}(u, v)$, $\operatorname{lca}(u, x)$ and $\operatorname{lca}(v, x)$.
- **LCA under a different root $r$**: the same formula with $x = r$. No rebuild needed.
- **Add along many paths, read once at the end**: a [difference array](./prefix-diff.md) on the tree. Mark the ends, cancel at the LCA, then sum bottom-up:

```typescript
// nodes: +d on every node of the path u ~> v
diff[u] += d;
diff[v] += d;
diff[w] -= d;
if (parent[w] !== -1) diff[parent[w]] -= d;

// after all paths: children before parents, using a BFS or DFS order
for (let i = n - 1; i > 0; i--) diff[parent[order[i]]] += diff[order[i]];
```

```python
# nodes: +d on every node of the path u ~> v
diff[u] += d
diff[v] += d
diff[w] -= d
# the check matters: diff[-1] is the last node, not an error
if parent[w] != -1:
    diff[parent[w]] -= d

# after all paths: children before parents, using a BFS or DFS order
for x in order[:0:-1]:
    diff[parent[x]] += diff[x]
```

For edges, let each node stand for the edge to its parent, and cancel with just `diff[w] -= 2 * d`.

> [!TIP]
> [2846 Minimum Edge Weight Equilibrium Queries in a Tree](https://leetcode.com/problems/minimum-edge-weight-equilibrium-queries-in-a-tree/) · [2277 Closest Node to Path in Tree](https://leetcode.com/problems/closest-node-to-path-in-tree/) · [2646 Minimize the Total Price of the Trips](https://leetcode.com/problems/minimize-the-total-price-of-the-trips/) (path difference) · [2509 Cycle Length Queries in a Tree](https://leetcode.com/problems/cycle-length-queries-in-a-tree/)
