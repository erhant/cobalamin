# Built-ins & Standard Library

Python ships most of the structures that [the DSA pages](../dsa/complexities.md) build by hand. Knowing which one to reach for is half of writing idiomatic Python.

| Need | Reach for | Used in |
| --- | --- | --- |
| Count things | `collections.Counter` | [Counting](../math/counting.md) |
| Group things | `collections.defaultdict(list)` | [Graph Representations](../dsa/graph-representations.md) |
| Queue, or both ends | `collections.deque` | [Graphs](../dsa/graphs.md), [Monotonic Queue](../dsa/monotonic-stack-queue.md) |
| Smallest / largest so far | `heapq` | [Heap](../dsa/heap.md) |
| Search in a sorted list | `bisect` | [Binary Search](../dsa/binary-search.md) |
| Prefix sums, pairs, combinations | `itertools` | [Prefix Sums](../dsa/prefix-diff.md), [Backtracking](../dsa/backtracking.md) |
| Memoize a recursion | `functools.cache` | [Dynamic Programming](../dsa/dp.md) |
| gcd, lcm, binomials | `math.gcd`, `math.lcm`, `math.comb` | [Divisors](../math/divisors.md) |
| Modular power and inverse | `pow(a, e, m)`, `pow(a, -1, m)` | [Modular Arithmetic](../math/arithmetic.md) |

There is no built-in sorted map or set. LeetCode-style judges often have the third-party `sortedcontainers` (`SortedList`, `SortedDict`).

## Costs to Know

| Operation | Cost | Instead |
| --- | --- | --- |
| `xs.append(x)`, `xs.pop()` | $O(1)$ amortized | |
| `xs.pop(0)`, `xs.insert(0, x)` | $O(n)$ | `deque.popleft()`, `deque.appendleft()` |
| `x in xs` on a list | $O(n)$ | a `set` or `dict`: $O(1)$ on average |
| `xs[a:b]` | $O(b - a)$ | pass indices |
| `xs + ys` in a loop | $O(n)$ each time | `xs.extend(ys)` |
| `s += piece` in a loop | up to $O(n)$ each time | collect, then `"".join(parts)` |
| `min(xs)`, `sum(xs)` | $O(n)$ | keep a running value |
| `d[k]`, `k in d` | $O(1)$ on average | |
| `dq[i]` in the middle of a deque | $O(n)$ | a list |

## collections

```python
from collections import Counter, defaultdict, deque

c = Counter("banana")
# → [('a', 3), ('n', 2)]
c.most_common(2)
# a missing key counts as 0, and reading it doesn't add it
# → 0
c["z"]
# & is the multiset intersection: can "nab" be built from "banana"?
# → True
Counter("nab") <= c

# the argument is a function that makes the default value
groups = defaultdict(list)
for w in ["ant", "bee", "ape"]:
    groups[w[0]].append(w)
# → {'a': ['ant', 'ape'], 'b': ['bee']}
dict(groups)

# maxlen drops from the other end: a "last 3 items" window for free
last = deque(maxlen=3)
last.extend([1, 2, 3, 4])
# → [2, 3, 4]
list(last)
```

> [!CAUTION]
>
> *Reading* `groups[k]` on a `defaultdict` inserts `k`. Use `k in groups` or `groups.get(k)` to look without touching, above all while iterating.

Plain dicts keep insertion order. `d.get(k, 0)` and `d.setdefault(k, [])` cover small cases without an import.

## Sorting

`sorted(xs)` returns a new list and `xs.sort()` sorts in place and returns `None`. Both are stable and take a `key`:

```python
people = [("bob", 25), ("ada", 36), ("cem", 25)]

# a tuple key sorts by each field in turn, negate a number for descending
# → [('ada', 36), ('bob', 25), ('cem', 25)]
sorted(people, key=lambda p: (-p[1], p[0]))

# strings can't be negated: sort twice, least important key first
by_name = sorted(people, key=lambda p: p[0], reverse=True)
# → [('cem', 25), ('bob', 25), ('ada', 36)]
sorted(by_name, key=lambda p: p[1])
```

For a comparator like TypeScript's `(a, b) => ...`, wrap it: `key=functools.cmp_to_key(cmp)`.

## heapq

Functions over a plain list, smallest first.

```python
import heapq

h = [5, 1, 4]
heapq.heapify(h)
heapq.heappush(h, 2)
# → 1
heapq.heappop(h)

# → [5, 4]
heapq.nlargest(2, h)

# tuples compare field by field, so add a counter when the payload can't be compared
tasks = []
for i, (cost, task) in enumerate([(2, {"id": "a"}), (2, {"id": "b"})]):
    heapq.heappush(tasks, (cost, i, task))
# → (2, 0, {'id': 'a'})
heapq.heappop(tasks)
```

For a max-heap, push negated values. Python 3.14 added `heappush_max`, `heappop_max` and friends.

## bisect

```python
from bisect import bisect_left, bisect_right, insort

xs = [1, 3, 3, 3, 7]
# first index with xs[i] >= 3, and first with xs[i] > 3
# → (1, 4)
(bisect_left(xs, 3), bisect_right(xs, 3))
# so the number of 3s is the difference
# → 3
bisect_right(xs, 3) - bisect_left(xs, 3)

# finds the spot in O(log n), but shifting the rest is still O(n)
insort(xs, 5)
# → [1, 3, 3, 3, 5, 7]
xs
```

## itertools

```python
from itertools import accumulate, batched, chain, groupby, pairwise
from itertools import combinations, permutations, product

# prefix sums with the leading 0
# → [0, 3, 4, 8]
list(accumulate([3, 1, 4], initial=0))
# any binary function: running maximum
# → [3, 3, 4]
list(accumulate([3, 1, 4], max))

# → [(1, 2), (2, 3)]
list(pairwise([1, 2, 3]))
# → [(1, 2), (3, 4), (5,)]
list(batched([1, 2, 3, 4, 5], 2))
# → [1, 2, 3]
list(chain.from_iterable([[1, 2], [3]]))

# → [(1, 2), (1, 3), (2, 3)]
list(combinations([1, 2, 3], 2))
# → 6
len(list(permutations([1, 2, 3])))
# nested loops, flattened: also the four grid directions, bit strings, ...
# → [(0, 0), (0, 1), (1, 0), (1, 1)]
list(product([0, 1], repeat=2))

# groups *adjacent* equal items: run-length encoding
# → [('a', 2), ('b', 1), ('a', 1)]
[(k, len(list(g))) for k, g in groupby("aaba")]
```

`groupby` is not SQL's `GROUP BY`: sort first, or use a `defaultdict`.

## functools

```python
from functools import cache, partial, reduce
from operator import xor

@cache
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

# → 12586269025
fib(50)

# → 6
reduce(xor, [5, 3])

# fixes some arguments
parse_bin = partial(int, base=2)
# → 10
parse_bin("1010")
```

`cache` is unbounded and needs hashable arguments, so pass tuples instead of lists. `lru_cache(maxsize=...)` evicts. On a method, either one keeps every `self` alive.

## Strings and Numbers

```python
name, x = "ada", 3.14159
# → 'ada       |  3.14|1,234,567|0b1010'
f"{name:<10}|{x:6.2f}|{1234567:,}|{10:#b}"
# `=` prints the expression too, handy for debugging
# → "name='ada'"
f"{name=}"

# split() with no argument splits on any run of whitespace
# → ['a', 'b']
"  a   b ".split()

# floor division and remainder together
# → (3, 2)
divmod(17, 5)
# integers never overflow
# → 31
(2**100).bit_count() + (2**30 - 1).bit_count()
```

`float("inf")` or `math.inf` is the usual starting minimum. `math.isqrt(n)` is the exact integer square root, unlike `int(n ** 0.5)`.
