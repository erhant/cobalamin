# Comprehensions & Iteration

Most Python loops are one of three things: build a collection, walk over a few sequences together, or reduce to one value. Each has a one-line form.

Coming from TypeScript:

| TypeScript | Python |
| --- | --- |
| `xs.map(f)` | `[f(x) for x in xs]` |
| `xs.filter(p)` | `[x for x in xs if p(x)]` |
| `xs.flatMap(f)` | `[y for x in xs for y in f(x)]` |
| `xs.reduce((a, x) => a + x, 0)` | `sum(xs)`, or `functools.reduce` |
| `xs.some(p)`, `xs.every(p)` | `any(p(x) for x in xs)`, `all(...)` |
| `xs.find(p)` | `next((x for x in xs if p(x)), None)` |
| `xs.entries()` | `enumerate(xs)` |
| `Object.entries(o)` | `d.items()` |
| `[...a, ...b]`, `{ ...a, ...b }` | `[*a, *b]`, `{**a, **b}` or `a \| b` |
| `a ?? b` | `a if a is not None else b` |
| `cond ? a : b` | `a if cond else b` |

`a or b` is JavaScript's `||`, not `??`: it also replaces `0`, `""` and `[]`.

## Comprehensions

Read it as a loop with the body moved to the front:

```python
nums = [3, 1, 4, 1, 5]

# → [9, 1, 16, 1, 25]
[x * x for x in nums]

# a trailing `if` filters
# → [4]
[x for x in nums if x % 2 == 0]

# `if / else` in front picks a value and keeps every item
# → ['odd', 'odd', 'even', 'odd', 'odd']
["even" if x % 2 == 0 else "odd" for x in nums]

# dict: last write wins, so this is the last index of each value
# → {3: 0, 1: 3, 4: 2, 5: 4}
{x: i for i, x in enumerate(nums)}

# set
# → {0, 1}
{x % 2 for x in nums}
```

Several `for`s nest **left to right, outermost first**, the same order you would write the loops in:

```python
grid = [[1, 2, 3], [4, 5, 6]]

# for row in grid: for x in row: ...
# → [1, 2, 3, 4, 5, 6]
[x for row in grid for x in row]

# a comprehension inside another builds rows, so here the outer loop is on the right
# → [[1, 4], [2, 5], [3, 6]]
[[row[c] for row in grid] for c in range(3)]

# a fresh 2D array
dp = [[0] * 3 for _ in range(2)]
```

More than two `for`s, or side effects inside: write a normal loop.

## Generators

Round brackets instead of square ones give a **generator**: it computes one item at a time, when asked. Nothing is stored, and it can stop early.

```python
# no list of a million squares is ever built
# → 333332833333500000
sum(x * x for x in range(1_000_000))

# stops at the first hit
# → 1024
next(x for x in (2**i for i in range(100)) if x > 1000)
```

A function with `yield` is a generator too. It pauses at each `yield` and resumes from there on the next request. `yield from` hands over to another iterable, which suits recursion:

```python
def inorder(node):
    if node:
        left, val, right = node
        yield from inorder(left)
        yield val
        yield from inorder(right)

tree = ((None, 1, None), 2, (None, 3, None))
# → [1, 2, 3]
list(inorder(tree))
```

> [!CAUTION]
>
> A generator can be walked **once**. After that it is silently empty, and `zip`, `map`, `filter`, `enumerate` and `reversed` return one-shot iterators as well.

```python
squares = (x * x for x in range(3))
# → 5
sum(squares)
# → 0
sum(squares)
```

## Walking Several Things

```python
names = ["ada", "bob", "cem"]
ages = [36, 25, 41]

# → [(1, 'ada'), (2, 'bob'), (3, 'cem')]
list(enumerate(names, start=1))

# → {'ada': 36, 'bob': 25, 'cem': 41}
dict(zip(names, ages))

# zip stops at the shortest input without a word, strict=True makes that an error
# raises ValueError
list(zip(names, [1, 2], strict=True))

# zip(*rows) transposes
# → [(1, 4), (2, 5), (3, 6)]
list(zip(*[[1, 2, 3], [4, 5, 6]]))
```

Adjacent pairs, groups and products are in `itertools`, see [Built-ins](./builtins.md#itertools).

## Unpacking

```python
a, b = 1, 2
# swap: the right side is evaluated fully first
a, b = b, a

first, *middle, last = [1, 2, 3, 4]
# → [2, 3]
middle

# nested, as in `for i, (name, age) in enumerate(...)`
# → ['0:ada', '1:bob', '2:cem']
[f"{i}:{name}" for i, (name, age) in enumerate(zip(names, ages))]
```

The swap evaluates the right side first but **assigns left to right**. In `nums[i], nums[nums[i]] = ...` the second target sees the new `nums[i]`, which bites in [cyclic sort](../dsa/in-place-arrays.md).

## Slicing

`xs[start:stop:step]`, with `stop` excluded. Slices copy ($O(k)$ for $k$ items) and never go out of range.

```python
xs = [0, 1, 2, 3, 4, 5]

# the last two
# → [4, 5]
xs[-2:]
# all but the last
# → [0, 1, 2, 3, 4]
xs[:-1]
# reversed
# → [5, 4, 3, 2, 1, 0]
xs[::-1]
# out of range is fine for a slice, but not for xs[100]
# → []
xs[100:]

# assigning to a slice replaces it in place, sizes may differ
xs[1:4] = [9]
# → [0, 9, 4, 5]
xs
```

`xs[-k:]` with `k = 0` is the whole list, not an empty one. Use `xs[len(xs) - k:]` when `k` may be 0.

## Reducing

```python
words = ["kiwi", "fig", "banana"]

# → 'banana'
max(words, key=len)

# `default` covers the empty case, which raises otherwise
# → 0
max([], default=0)

# the index of the maximum
# → 2
max(range(len(words)), key=lambda i: len(words[i]))

# True counts as 1
# → 2
sum(len(w) > 3 for w in words)

# → 'kiwi, fig, banana'
", ".join(words)
```

`all([])` is `True` and `any([])` is `False`, the same as `every` and `some`.
