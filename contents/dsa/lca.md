# Lowest Common Ancestor (LCA)

The **lowest common ancestor** of $u$ and $v$ in a rooted tree is the deepest node that has both in its subtree. A node counts as its own ancestor, so if $u$ is above $v$, then $\operatorname{lca}(u, v) = u$. It is where the path $u \leadsto v$ stops going up and starts going down, so most path questions start by finding it.

| Situation                                    | Method                                                                  | Build         | Query       |
| -------------------------------------------- | ----------------------------------------------------------------------- | ------------- | ----------- |
| One query                                    | [Recursion](#single-query)                                              | none          | $O(n)$      |
| One query, BST or parent pointers            | [Walk](#single-query)                                                   | none          | $O(h)$      |
| Many, also k-th ancestor or path min/max     | [Binary Lifting](./binary-lifting.md#lowest-common-ancestor-lca)        | $O(n \log n)$ | $O(\log n)$ |
| Many, fastest queries                        | [DFS order + sparse table](#dfs-order--sparse-table)                    | $O(n \log n)$ | $O(1)$      |
| Many, all known upfront                      | [Tarjan's offline](#tarjans-offline-algorithm)                          | none          | near $O(1)$ amortized |
| Path updates too                             | [Heavy-Light Decomposition](./heavy-light-decomposition.md)             | $O(n)$        | $O(\log n)$ |

## Single Query

In a **binary tree**, ask each subtree which target it contains. If both sides answer, the paths meet here:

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

It stops at the first target it meets without looking below it. That is fine when both exist (the other target is then either below, or found elsewhere), but wrong if one may be missing.

In a **BST**, descend until the values no longer lie on the same side:

```typescript
function lcaBST(root: TreeNode, p: TreeNode, q: TreeNode): TreeNode {
  while (true) {
    if (p.val < root.val && q.val < root.val) root = root.left!;
    else if (p.val > root.val && q.val > root.val) root = root.right!;
    else return root;
  }
}
```

With **parent pointers** and no depths, this is the intersection of two [linked lists](./linked-lists.md). Walk both up, and restart each from the other's node on falling off the root. Both then cover the same total length, so they meet at the LCA:

```typescript
function lcaParent(p: Node, q: Node): Node {
  let a: Node | null = p;
  let b: Node | null = q;
  while (a !== b) {
    a = a ? a.parent : q;
    b = b ? b.parent : p;
  }
  return a!;
}
```

> [!TIP]
> [236 Lowest Common Ancestor of a Binary Tree](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/) · [235 LCA of a Binary Search Tree](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-search-tree/) · [1650 LCA of a Binary Tree III](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree-iii/) · [1123 LCA of Deepest Leaves](https://leetcode.com/problems/lowest-common-ancestor-of-deepest-leaves/)

## Binary Lifting

Lift the deeper node to the other's depth, then lift both together with the largest jumps that keep them apart. They end up as two children of the LCA. The code is in [Binary Lifting](./binary-lifting.md#lowest-common-ancestor-lca).

## DFS Order + Sparse Table

Number nodes by DFS entry time `tin` (see [Tree Flattening](./tree-flattening.md)). For $u \ne v$ with $\text{tin}[u] < \text{tin}[v]$, look at the nodes entered in $(\text{tin}[u], \text{tin}[v]]$:

- All of them are strictly inside the LCA's subtree, so none has a parent entered before the LCA.
- One of them is the LCA's child on the way to $v$, and its parent is the LCA itself.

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

The textbook version records every node again after each child, then takes the shallowest one between two first occurrences. It is the same idea with a table over $2n - 1$ entries instead of $n$.

## Tarjan's Offline Algorithm

With all queries known upfront, one DFS and a [Union-Find](./union-find.md) are enough. After finishing a child, merge its set into its parent. When the DFS is at $u$, a visited $v$ then has as its representative the deepest ancestor of $v$ that is still open, which is $\operatorname{lca}(u, v)$.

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

The direction of `union` matters. It needs the basic DSU, which hangs `x` under `y`. With union by rank or size, keep a separate `top[root]` holding the open ancestor. The DFS recurses to the tree's depth, so use an explicit stack for $n \gtrsim 10^4$.

## Uses

Write $w = \operatorname{lca}(u, v)$.

- **Distance**: $\text{depth}[u] + \text{depth}[v] - 2 \cdot \text{depth}[w]$. With weighted edges, use the distance from the root in place of depth.
- **Path sum over nodes**: with $S[x]$ the sum from the root to $x$ (inclusive), it is $S[u] + S[v] - 2 \cdot S[w] + \text{val}[w]$. This works for any invertible operation. For min and max, use [Binary Lifting](./binary-lifting.md#aggregates-along-jumps) aggregates.
- **Is $x$ on the path?** Iff $\text{dist}(u, x) + \text{dist}(x, v) = \text{dist}(u, v)$.
- **Closest node on the path to $x$**: among $\operatorname{lca}(u, v)$, $\operatorname{lca}(u, x)$ and $\operatorname{lca}(v, x)$, the deepest one. It is also where the three paths between $u$, $v$ and $x$ meet.
- **Different root $r$**: that same deepest one, with $x = r$, is the LCA when the tree is rooted at $r$. No rebuild needed.
- **Add along many paths, read once at the end**: a [difference array](./prefix-diff.md) on the tree. Mark the ends, cancel at the LCA, then sum subtrees bottom-up:

```typescript
// nodes: +d on every node of the path u ~> v
diff[u] += d;
diff[v] += d;
diff[w] -= d;
if (parent[w] !== -1) diff[parent[w]] -= d;

// after all paths: children before parents, using a BFS or DFS order
for (let i = n - 1; i > 0; i--) diff[parent[order[i]]] += diff[order[i]];
```

For edges, store each edge's value on its child node and replace the two cancelling lines with `diff[w] -= 2 * d`.

> [!TIP]
> [2846 Minimum Edge Weight Equilibrium Queries in a Tree](https://leetcode.com/problems/minimum-edge-weight-equilibrium-queries-in-a-tree/) · [2277 Closest Node to Path in Tree](https://leetcode.com/problems/closest-node-to-path-in-tree/) · [2646 Minimize the Total Price of the Trips](https://leetcode.com/problems/minimize-the-total-price-of-the-trips/) (path difference) · [2509 Cycle Length Queries in a Tree](https://leetcode.com/problems/cycle-length-queries-in-a-tree/)
