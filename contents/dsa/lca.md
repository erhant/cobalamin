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

For edges, let each node stand for the edge to its parent, and cancel with just `diff[w] -= 2 * d`.

> [!TIP]
> [2846 Minimum Edge Weight Equilibrium Queries in a Tree](https://leetcode.com/problems/minimum-edge-weight-equilibrium-queries-in-a-tree/) · [2277 Closest Node to Path in Tree](https://leetcode.com/problems/closest-node-to-path-in-tree/) · [2646 Minimize the Total Price of the Trips](https://leetcode.com/problems/minimize-the-total-price-of-the-trips/) (path difference) · [2509 Cycle Length Queries in a Tree](https://leetcode.com/problems/cycle-length-queries-in-a-tree/)
