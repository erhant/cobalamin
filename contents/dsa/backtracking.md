# Backtracking

A systematic way to enumerate candidate solutions by building them one step at a time and **abandoning a partial candidate as soon as it can't lead to a valid solution**. That "abandon early" is the whole point — strip it out and you're just doing brute force.

Picture a **search tree**: the root is the empty state, each node is a partial candidate, and each edge is one choice extending it. Complete solutions live at specific nodes (often leaves). Backtracking is DFS over this tree with aggressive pruning — every subtree rejected at its root kills every candidate below it.

It's the right tool when:

- You need to **enumerate** all solutions (permutations, subsets, combinations, partitions, all paths, ...).
- You need **one** solution, but the space is too large for brute force and has easily-checkable local constraints (N-queens, Sudoku, word search on a grid).
- The search space is combinatorial and has structure that lets you rule out whole subtrees cheaply (a partial sum already exceeds the target, a letter already placed conflicts, a queen threatens the current column, ...).

Three things determine efficiency, in order of importance:

1. **Pruning** — reject candidates that can't extend to a solution, as early as possible. A single good cut can eliminate an enormous subtree. This is the lever to optimize.
2. **Choice ordering** — try promising candidates first to hit a solution (or a prune) sooner. Sorting candidates or using heuristics like "most constrained variable" helps.
3. **In-place state** — mutate the partial candidate, recurse, then undo. Snapshotting at each level is usually too slow.

## General Outline

```typescript
function backtrack(state: State): void {
    // full solution
    if (IS_COMPLETE(state)) {
      // record a copy of `state`, not the live one!
      record(snapshot of state);
      return;
    }


    for (const candidate of CANDIDATES(state)) {
        // prune: don't even recurse
        if (!IS_VALID(candidate, state)) {
            continue;
        }

        // choose: extend the state
        APPLY(candidate, state);
        // explore: recurse
        backtrack(state);
        // un-choose: restore for the next sibling
        UNDO(candidate, state);
    }
}
```

```python
def backtrack(state):
    # full solution
    if is_complete(state):
        # record a copy of `state`, not the live one!
        record(state.copy())
        return

    for candidate in candidates(state):
        # prune: don't even recurse
        if not is_valid(candidate, state):
            continue

        # choose: extend the state
        apply(candidate, state)
        # explore: recurse
        backtrack(state)
        # un-choose: restore for the next sibling
        undo(candidate, state)
```

Five slots to fill for any problem:

- **`state`** — the partial candidate (e.g. the current prefix array) plus any auxiliary structures needed for fast validity checks (`used[]`, column/diagonal sets for N-queens, remaining sum, ...).
- **`IS_COMPLETE`** — when does `state` represent a finished solution? Often `cur.length === n` or `sum === target`. Sometimes you record at every node (e.g. subsets), in which case there's no separate completion test.
- **`CANDIDATES`** — the next choices to try. The shape of this set is what distinguishes permutations (all unused) from subsets/combinations (everything past index `start`) — see the next section.
- **`IS_VALID`** — the **pruning** predicate. The sooner this rejects a candidate, the more of the search tree you skip. Anything you can check before applying belongs here.
- **`APPLY` / `UNDO`** — symmetric mutations. Whatever `APPLY` changes (push to list, mark used, add to sum, flip a board cell), `UNDO` must exactly reverse **after** the recursive call returns. Miss one and later calls see corrupted state — these bugs are brutal to track down.

**Record = snapshot.** Always copy the state when recording it (`[...current]`, `cur.join("")`). The live one keeps mutating — alias it and every recorded solution ends up pointing at the same final, usually empty, state.

**Why undo rather than pass copies down?** A fresh copy per call turns $O(\text{nodes})$ into $O(\text{nodes} \cdot \text{depth})$ in time _and_ space.

## Permutation vs Subset vs Combination

These three are the core backtracking patterns. They differ in **what order matters** and **how candidates are restricted**:

|                    | Permutation              | Subset              | Combination         |
| ------------------ | ------------------------ | ------------------- | ------------------- |
| **Order matters?** | Yes — `[1,2]` ≠ `[2,1]`  | No                  | No                  |
| **Size**           | Always `n`               | Any (0 to n)        | Fixed `k`           |
| **Candidates**     | All unused               | After `start` index | After `start` index |
| **Recurse with**   | `backtrack()` (no index) | `backtrack(i + 1)`  | `backtrack(i + 1)`  |
| **Tracking**       | `used[]` array           | `start` index       | `start` index       |
| **Record when**    | `cur.length === n`       | Every level         | `cur.length === k`  |

The key distinction is **order sensitivity**:

- **Permutations** care about order, so every element is a candidate at every level → needs `used[]` to avoid reuse
- **Subsets / Combinations** don't care about order, so we only look forward with `start` → order-based duplicates are impossible

Combinations are essentially subsets filtered by a fixed size `k`. The backtracking code is identical to subsets, just with a different base case (`cur.length === k` instead of recording at every level).

```
nums = [1, 2, 3]

Permutations:  [1,2,3] [1,3,2] [2,1,3] [2,3,1] [3,1,2] [3,2,1]
Subsets:       [] [1] [1,2] [1,2,3] [1,3] [2] [2,3] [3]
Combinations (k=2): [1,2] [1,3] [2,3]
```

## Example: Permutations

```typescript
function permute(nums: number[]): number[][] {
  const result: number[][] = [];
  const current: number[] = [];
  const used = new Array(nums.length).fill(false);

  function backtrack() {
    if (current.length === nums.length) {
      // snapshot!
      result.push([...current]);
      return;
    }

    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;

      // choose
      current.push(nums[i]);
      used[i] = true;

      // explore
      backtrack();

      // un-choose
      current.pop();
      used[i] = false;
    }
  }

  backtrack();
  return result;
}
```

```python
def permute(nums):
    result, current = [], []
    used = [False] * len(nums)

    def backtrack():
        if len(current) == len(nums):
            # snapshot!
            result.append(current[:])
            return

        for i, x in enumerate(nums):
            if used[i]:
                continue

            # choose
            current.append(x)
            used[i] = True

            # explore
            backtrack()

            # un-choose
            current.pop()
            used[i] = False

    backtrack()
    return result
```

> [!TIP]
> [46 Permutations](https://leetcode.com/problems/permutations/) · [47 Permutations II](https://leetcode.com/problems/permutations-ii/) · [17 Letter Combinations of a Phone Number](https://leetcode.com/problems/letter-combinations-of-a-phone-number/) · [78 Subsets](https://leetcode.com/problems/subsets/) · [90 Subsets II](https://leetcode.com/problems/subsets-ii/)

## Combination Sum Variants

### Distinct candidates, reuse allowed (Combination Sum I)

Pass a `start` index and recurse with `backtrack(i)` (same index, allowing reuse):

```typescript
function backtrack(start: number) {
  if (sum === target) {
    ans.push([...comb]);
    return;
  }

  for (let i = start; i < candidates.length; i++) {
    if (sum + candidates[i] > target) continue;

    comb.push(candidates[i]);
    sum += candidates[i];
    // reuse allowed
    backtrack(i);
    comb.pop();
    sum -= candidates[i];
  }
}
```

```python
# start with backtrack(0, target); passing the remainder down needs no undo
def backtrack(start, remaining):
    if remaining == 0:
        ans.append(comb[:])
        return

    for i in range(start, len(candidates)):
        x = candidates[i]
        if x > remaining:
            continue

        comb.append(x)
        # reuse allowed
        backtrack(i, remaining - x)
        comb.pop()
```

The `start` index prevents order-based duplicates (e.g. `[2,3]` vs `[3,2]`).

### Duplicate candidates, no reuse (Combination Sum II)

Sort first, recurse with `backtrack(i + 1)`, and **skip duplicates at the same recursion level**:

```typescript
candidates.sort((a, b) => a - b);

function backtrack(start: number) {
  if (sum === target) {
    ans.push([...comb]);
    return;
  }

  for (let i = start; i < candidates.length; i++) {
    // skip dup
    if (i > start && candidates[i] === candidates[i - 1]) continue;
    if (sum + candidates[i] > target) continue;

    comb.push(candidates[i]);
    sum += candidates[i];
    // no reuse
    backtrack(i + 1);
    comb.pop();
    sum -= candidates[i];
  }
}
```

```python
candidates.sort()

def backtrack(start, remaining):
    if remaining == 0:
        ans.append(comb[:])
        return

    for i in range(start, len(candidates)):
        x = candidates[i]
        # sorted, so everything after x is too large as well
        if x > remaining:
            break
        # skip dup
        if i > start and x == candidates[i - 1]:
            continue

        comb.append(x)
        # no reuse
        backtrack(i + 1, remaining - x)
        comb.pop()
```

The `i > start` check is key: it allows picking a duplicate value deeper in the recursion (e.g. `[1, 1, 6]`) but prevents trying the same value twice at the same level.

## Subsets

Record at every recursion level (not just at a base case). The `start` index ensures each subset is generated once in sorted order:

```typescript
function backtrack(start: number) {
  // record at EVERY level, not just a base case
  ans.push([...cur]);
  for (let i = start; i < nums.length; i++) {
    cur.push(nums[i]);
    // move past i, not past start
    backtrack(i + 1);
    cur.pop();
  }
}
```

```python
def backtrack(start):
    # record at EVERY level, not just a base case
    ans.append(cur[:])
    for i in range(start, len(nums)):
        cur.append(nums[i])
        # move past i, not past start
        backtrack(i + 1)
        cur.pop()
```

**Common mistake:** using `backtrack(start + 1)` instead of `backtrack(i + 1)`. This must advance from the **picked index**, not the level's start. Otherwise earlier indices get reconsidered.

**How non-consecutive subsets like `[1, 3]` are generated:** after picking `1` at `i=0` and recursing, the inner call picks `2` at `i=1`, backtracks (pops `2`), then the `for` loop **continues** to `i=2` and picks `3`. The loop naturally skips elements — no explicit "skip" logic needed.

With `start` index, the `used` array is unnecessary — the index range already prevents revisiting.

**Built-ins**: Python's `itertools` has `permutations(a)`, `combinations(a, k)`, `combinations_with_replacement(a, k)` and `product(a, b)`. They are lazy, but they can't prune, so write the recursion when most branches die early. They also go by position: duplicate values give duplicate results.

## Generate Parentheses

Build all well-formed strings of `n` pairs of parens. Different shape from the patterns above: instead of picking from a fixed collection, the candidate alphabet is just `(` and `)`, and **structural constraints** drive the pruning:

- Add `(` only if some opener is still available (`open < n`).
- Add `)` only if there's an unmatched `(` (`close < open`).

Without those guards you'd enumerate $2^{2n}$ binary strings and filter; with them, the recursion visits only valid prefixes — exactly $C_n = \binom{2n}{n} / (n + 1)$ many strings (Catalan).

```typescript
function generateParenthesis(n: number): string[] {
  const ans: string[] = [];
  const cur: string[] = [];

  function backtrack(open: number, close: number) {
    if (cur.length === 2 * n) {
      ans.push(cur.join(""));
      return;
    }
    if (open < n) {
      cur.push("(");
      backtrack(open + 1, close);
      cur.pop();
    }
    if (close < open) {
      cur.push(")");
      backtrack(open, close + 1);
      cur.pop();
    }
  }

  backtrack(0, 0);
  return ans;
}
```

```python
def generate_parenthesis(n):
    ans, cur = [], []

    def backtrack(opened, closed):
        if len(cur) == 2 * n:
            ans.append("".join(cur))
            return
        if opened < n:
            cur.append("(")
            backtrack(opened + 1, closed)
            cur.pop()
        if closed < opened:
            cur.append(")")
            backtrack(opened, closed + 1)
            cur.pop()

    backtrack(0, 0)
    return ans
```

Counters travel as parameters (cheap, immutable copies); the prefix stays a mutable list. Note that there's no `IS_VALID` check here at all — validity is baked into the two `if` guards, which is the cleanest form of pruning: invalid extensions are never generated in the first place, rather than generated and rejected.

> [!TIP]
> [22 Generate Parentheses](https://leetcode.com/problems/generate-parentheses/) · [51 N-Queens](https://leetcode.com/problems/n-queens/) · [79 Word Search](https://leetcode.com/problems/word-search/) · [37 Sudoku Solver](https://leetcode.com/problems/sudoku-solver/)

## Cheat Sheet

| The problem asks for…                       | Pattern            | The detail that matters                                    |
| ------------------------------------------- | ------------------ | ---------------------------------------------------------- |
| every ordering                              | permutation        | `used[]`; record at `cur.length === n`                     |
| every subset                                | subset             | `start` index; record at **every** level                   |
| every size-$k$ choice                       | combination        | `start` index; record at `cur.length === k`                |
| subsets hitting a target, elements reusable | combination sum I  | recurse `backtrack(i)` — same index                        |
| ... with duplicate inputs, no reuse         | combination sum II | sort, skip `i > start && a[i] === a[i-1]`, recurse `i + 1` |
| well-formed strings / board placements      | constraint-driven  | guard the recursive call; never generate-then-filter       |
| one solution in a huge space                | DFS + hard pruning | order choices most-constrained first                       |

If the recursion is correct but slow, the fix is almost always a better prune — not a faster loop body.
