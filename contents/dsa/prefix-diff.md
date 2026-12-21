# Prefix Sums & Difference Arrays

Two complementary preprocessing tricks, often the cheapest way to flip the cost between queries and updates:

- **Prefix sums** turn $O(n)$ _range queries_ into $O(1)$ after $O(n)$ precomputation.
- **Difference arrays** turn $O(n)$ _range updates_ into $O(1)$, reconstructed later in $O(n)$.

They're **inverses** of each other. Let $a$ be the original array:

$$
\text{pfx}[i] = \sum_{k \le i} a[k] \quad\iff\quad a[i] = \text{pfx}[i] - \text{pfx}[i - 1]
$$

$$
d[i] = a[i] - a[i - 1] \quad\iff\quad a[i] = \sum_{k \le i} d[k]
$$

Differencing and prefix-summing undo each other — that duality is why the same mental model powers both the "fast query" and "fast update" regimes.

When to reach for them:

- **$O(1)$ range-sum queries** on a static array (the textbook case).
- **$O(1)$ range updates + $O(n)$ finalize**, when all updates arrive before any query.
- **Counting subarrays with an additive property** (sums to $k$, divisible by $k$, ...) by pairing prefix sums against a hash map — the running sum lets any subarray sum be read as a difference of two values you've already seen.
- **2D versions** via inclusion-exclusion, with a specialized row-sweep form when every query shares a fixed corner.
- **Dynamic case** — if the array itself keeps changing between queries, plain prefix sums are wrong on the very next update; switch to a [Fenwick Tree](./fenwick-tree.md) or [Segment Tree](./segment-tree.md).

## Basics

### Prefix Sum

```typescript
const pfx = new Array(nums.length + 1).fill(0);
for (let i = 0; i < nums.length; i++) {
  pfx[i + 1] = pfx[i] + nums[i];
}
```

```python
from itertools import accumulate

pfx = list(accumulate(nums, initial=0))
```

Sum of $\text{nums}[l..r]$ (inclusive) is $\text{pfx}[r + 1] - \text{pfx}[l]$. The leading `0` lets `l = 0` work without a special case — the "empty prefix" is a real, addressable state.

**Built-ins**: in Python, `list(accumulate(nums, initial=0))` from `itertools` gives this exact array. Pass `max` or `min` as the second argument for running extrema.

### Difference Array

For range updates. Given many "add $v$ to every element in $[l, r]$" updates, applying each directly is $O(n)$ per update. Instead, apply each in $O(1)$ and reconstruct once at the end:

```typescript
// one extra slot so d[r + 1] stays in bounds when r = n - 1
const d = new Array(n + 1).fill(0);

function rangeAdd(l: number, r: number, v: number) {
  d[l] += v;
  // cancellation one past the end
  d[r + 1] -= v;
}

// after all updates, reconstruct the final array:
for (let i = 1; i < n; i++) d[i] += d[i - 1];
```

```python
from itertools import accumulate

# one extra slot so d[r + 1] stays in bounds when r = n - 1
d = [0] * (n + 1)

def range_add(l, r, v):
    d[l] += v
    # cancellation one past the end
    d[r + 1] -= v

# after all updates, reconstruct the final array:
a = list(accumulate(d))[:n]
```

The `+v` at `l` "turns on" the increment; the `-v` at `r + 1` "turns it off"; the prefix-sum sweep applies each increment to exactly the positions it should cover. This same cancellation idea — place an effect and place its inverse one step past the range — generalizes to the multiplicative and strided variants later in this chapter.

> [!TIP]
> [1674 Minimum Moves to Make Array Complementary](https://leetcode.com/problems/minimum-moves-to-make-array-complementary/) · [2615 Sum of Distances](https://leetcode.com/problems/sum-of-distances/) · [3356 Zero Array Transformation II](https://leetcode.com/problems/zero-array-transformation-ii/) · [1109 Corporate Flight Bookings](https://leetcode.com/problems/corporate-flight-bookings/)

## Prefix Sum + Hash Map for Subarray Queries

Any subarray sum is the difference of two prefix sums:

$$
\operatorname{sum}(l+1, \dots, r) = \operatorname{prefix}[r] - \operatorname{prefix}[l]
$$

This turns subarray sum problems into "find two prefix sums with some relationship."

### Count subarrays that sum to $k$

Track prefix sum frequencies. At each position, ask "how many previous prefix sums equal $\text{sum} - k$?":

```typescript
let sum = 0;
// empty prefix, so subarrays starting at index 0 can match
const seen = new Map<number, number>([[0, 1]]);

for (const n of nums) {
  sum += n;
  // look up sum - k
  ans += seen.get(sum - k) ?? 0;
  seen.set(sum, (seen.get(sum) ?? 0) + 1);
}
```

```python
from collections import defaultdict

total = 0
# empty prefix, so subarrays starting at index 0 can match
seen = defaultdict(int, {0: 1})

for x in nums:
    total += x
    ans += seen[total - k]
    seen[total] += 1
```

Each match is a left endpoint forming a valid subarray ending here. $O(n)$ time.

### Count subarrays divisible by $k$

If two prefix sums share the **same remainder** mod $k$, their difference is divisible by $k$. Look up the same remainder, not $k - \text{rem}$:

```typescript
let sum = 0;
const seen = new Map<number, number>([[0, 1]]);

for (const n of nums) {
  sum += n;
  // handle negative numbers
  const rem = ((sum % k) + k) % k;
  // same remainder = divisible
  ans += seen.get(rem) ?? 0;
  seen.set(rem, (seen.get(rem) ?? 0) + 1);
}
```

```python
from collections import defaultdict

total = 0
seen = defaultdict(int, {0: 1})

for x in nums:
    total += x
    # Python's % is already in [0, k) for negative numbers
    rem = total % k
    # same remainder = divisible
    ans += seen[rem]
    seen[rem] += 1
```

**Why not $k - \text{rem}$?** That would find pairs where remainders _add_ to $k$, which is a different condition. Divisibility requires $\text{sum}_r \bmod k = \text{sum}_l \bmod k$, not $\text{sum}_r \bmod k + \text{sum}_l \bmod k = k$.

**Why `((sum % k) + k) % k`?** JS gives negative remainders for negative numbers (`-3 % 5 === -3`). The `+ k) % k` normalizes to $[0, k)$.

> [!TIP]
> [560 Subarray Sum Equals K](https://leetcode.com/problems/subarray-sum-equals-k/) · [974 Subarray Sums Divisible by K](https://leetcode.com/problems/subarray-sums-divisible-by-k/) · [525 Contiguous Array](https://leetcode.com/problems/contiguous-array/)

## Counting Triplets with Prefix Factoring

To count triples of elements with pairwise distinct values, bucket the elements by value into `counts` (one entry per distinct value, $d$ of them) and compute:

$$
\sum_{i < j < k} \text{counts}[i] \cdot \text{counts}[j] \cdot \text{counts}[k]
$$

This nested sum can be **factored** into running accumulators:

```typescript
// sum of counts[k] over k > i
let sumCounts = 0;
// sum of counts[j] * counts[k] over i < j < k
let sumPairs = 0;
let ans = 0;

for (let i = counts.length - 1; i >= 0; i--) {
  // pairs (i, k > i), computed before i joins sumCounts
  const pairCount = counts[i] * sumCounts;
  ans += counts[i] * sumPairs;
  sumCounts += counts[i];
  sumPairs += pairCount;
}
```

```python
# sum of counts[k] over k > i
sum_counts = 0
# sum of counts[j] * counts[k] over i < j < k
sum_pairs = 0
ans = 0

for c in reversed(counts):
    ans += c * sum_pairs
    # pairs (i, k > i), added before c joins sum_counts
    sum_pairs += c * sum_counts
    sum_counts += c
```

Each nesting level becomes one accumulator, turning $O(d^3)$ into $O(d)$.

This works because $i < j < k$ gives a **triangular** summation region that can be peeled one variable at a time.

## Multiplicative and Strided Variants

Two independent generalizations of the same "place an effect, place its inverse past the range" move:

- **Multiplicative** — place $v$ and $v^{-1}$ instead of $+v$ and $-v$, and propagate with `*=`. Needs an invertible operation: mod a prime $p$, Fermat gives $v^{p-1} \equiv 1$, hence $v^{-1} = v^{p-2}$, computed by square-and-multiply in $O(\log p)$.
- **Strided** — when an update touches only every $k$-th index, the cancellation goes one **stride** past the last affected index, not $r + 1$, and propagation steps by $k$: $\text{dif}[i] \mathrel{*}= \text{dif}[i - k]$.

```
k=3, l=1, r=7

Affected:     1    4    7
Cancel at:                  10  (= 7 + k)
```

Queries sharing a stride but starting at different $l$ form independent lanes, and one sequential `i++` pass resolves all of them at once — each lane only ever reads its own predecessor. Batching many such queries by their stride is [Sqrt Decomposition § Heavy / Light](./sqrt-decomposition.md#heavy--light-threshold).

## Space Optimization: 2D → 1D by Row Sweep

For problems where every query is a **top-left-anchored submatrix** $(0, 0) \to (r, c)$, the full 2D prefix-sum grid is wasteful. You only ever need the row directly above.

**Standard 2D recurrence** (with inclusion-exclusion):

$$
\text{pfx}[r][c] = \text{pfx}[r-1][c] + \text{pfx}[r][c-1] - \text{pfx}[r-1][c-1] + \text{val}(r, c)
$$

**Row-sweep form.** Let $\text{rowSum}(r, c) = \sum_{k=0}^{c} \text{val}(r, k)$. Then:

$$
\text{pfx}[r][c] = \text{pfx}[r-1][c] + \text{rowSum}(r, c)
$$

No subtraction — we're stacking a row strip onto the previous row's value, so the overlap rectangle never appears. Keep a 1D `pfx[c]` that after row $r$ holds $\text{pfx}[r][c]$; within each row, accumulate `rowSum` left-to-right and add it in:

```typescript
const pfx = new Array(cols).fill(0);
let ans = 0;

for (let r = 0; r < rows; r++) {
  let rowSum = 0;
  for (let c = 0; c < cols; c++) {
    rowSum += grid[r][c];
    // pfx[r-1][c] + rowSum(r, c) = pfx[r][c]
    pfx[c] += rowSum;
    // or whatever the per-rectangle predicate is
    if (pfx[c] <= k) ans++;
  }
}
```

```python
pfx = [0] * cols
ans = 0

for row in grid:
    row_sum = 0
    for c, x in enumerate(row):
        row_sum += x
        # pfx[r-1][c] + row_sum(r, c) = pfx[r][c]
        pfx[c] += row_sum
        # or whatever the per-rectangle predicate is
        if pfx[c] <= k:
            ans += 1
```

**$O(C)$ space, $O(R \cdot C)$ time** — time is optimal (every cell must be read). The row-sweep form also collapses the usual three special cases (first row, first column, interior) into a single uniform update: `pfx.fill(0)` correctly represents the empty "row −1" strip.

### Parallel Monotone State

Any **monotone** per-rectangle property can ride along in a parallel 1D array, updated the same way. Example: "has at least one X in $(0,0) \to (r,c)$":

```typescript
const hasX = new Array(cols).fill(false);
// inside the inner loop (rowHasX resets to false at the start of each row):
rowHasX ||= grid[r][c] === "X";
hasX[c] ||= rowHasX;
```

```python
has_x = [False] * cols
# inside the inner loop (row_has_x resets to False at the start of each row):
row_has_x = row_has_x or grid[r][c] == "X"
has_x[c] = has_x[c] or row_has_x
```

OR is idempotent, so double-counting the overlap doesn't hurt — no subtract term needed. Same pattern works for any associative-idempotent monoid (min, max, bitwise OR/AND, set union).

### When This Works

The pattern applies when **every query rectangle shares a fixed corner** (here, $(0, 0)$). If you need arbitrary sub-rectangles $(r_1, c_1) \to (r_2, c_2)$, you need the full 2D prefix grid — the row-sweep version can't answer those in $O(1)$.

## Mutable Variant

Once updates and queries interleave, prefix sums are stale the moment you write. The drop-in replacement is a [Fenwick Tree](./fenwick-tree.md) — $O(\log n)$ point update and prefix query, ~10 lines of code. Reach for a [Segment Tree](./segment-tree.md) instead when the aggregate isn't invertible (min, max, gcd) or when you also need range updates.
