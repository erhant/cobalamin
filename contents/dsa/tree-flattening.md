# Euler Tour of a Tree (Flattening)

A tree's **Euler tour** is the order in which DFS enters and leaves its vertices. The name is apt: walking down and back up every edge is an [Eulerian circuit](./graphs.md#eulerian-path--circuit) of the tree with each edge doubled. Record the DFS **entry time** `tin[u]` and the last entry time inside `u`'s subtree, `tout[u]`. Every subtree then becomes the **contiguous range** $[\text{tin}[u], \text{tout}[u]]$ in entry order, which turns tree problems into array problems.

```typescript
const tin = new Array(n);
const tout = new Array(n);
let timer = 0;

function dfs(u: number, p: number): void {
  tin[u] = timer++;
  for (const v of adj[u]) if (v !== p) dfs(v, u);
  // the largest tin inside u's subtree
  tout[u] = timer - 1;
}
dfs(0, -1);
```

```python
tin = [0] * n
tout = [0] * n
# nodes in entry order; its length is the timer
order = []

def dfs(u, p):
    tin[u] = len(order)
    order.append(u)
    for v in adj[u]:
        if v != p:
            dfs(v, u)
    # the largest tin inside u's subtree
    tout[u] = len(order) - 1

dfs(0, -1)
```

On a general graph the same entry/exit times still work, but they flatten the **DFS spanning tree**, not the graph. They answer "is $u$ an ancestor of $v$ in the DFS tree" and drive the low-link algorithms for bridges and articulation points. The subtree-as-range trick only describes that spanning tree.

## What It Enables

- **Ancestor test in $O(1)$**: $u$ is an ancestor of $v$ iff $\text{tin}[u] \le \text{tin}[v]$ and $\text{tout}[v] \le \text{tout}[u]$.
- **Subtree queries with point updates**: store node $u$'s value at index `tin[u]` in a [Fenwick Tree](./fenwick-tree.md) or [Segment Tree](./segment-tree.md). The subtree sum is then `query(tin[u] + 1, tout[u] + 1)`, using 1-indexed Fenwick positions.
- **Root-to-node path sums with point updates**: reverse the roles with a difference trick. Adding $d$ to node $u$ changes the root-to-$v$ sum for exactly the $v$ in $u$'s subtree, so add $d$ over that range: `update(tin[u] + 1, d)` and `update(tout[u] + 2, -d)`. The path sum from the root to $v$ is then `prefix(tin[v] + 1)`, which collects the $d$ of every ancestor of $v$ (including $v$).
- **LCA in $O(1)$**: a range-min over entry order, see [Lowest Common Ancestor](./lca.md#dfs-order--sparse-table).

The DFS recurses to the tree's depth, which can be $n$ on a path-shaped tree. For $n \gtrsim 10^4$, switch to an explicit stack.

> [!TIP]
> [2322 Minimum Score After Removals on a Tree](https://leetcode.com/problems/minimum-score-after-removals-on-a-tree/) (ancestor test)
