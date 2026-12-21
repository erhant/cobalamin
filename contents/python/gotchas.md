# Gotchas

Nearly all of these come from one fact: **a variable is a name for an object, and assignment never copies**. The rest are differences from TypeScript.

## Shared Objects

```python
a = [1, 2]
b = a
b.append(3)
# same list, two names
# → [1, 2, 3]
a

# `*` repeats the reference, so all rows are the same row
bad = [[0] * 2] * 3
bad[0][0] = 1
# → [[1, 0], [1, 0], [1, 0]]
bad

good = [[0] * 2 for _ in range(3)]
good[0][0] = 1
# → [[1, 0], [0, 0], [0, 0]]
good
```

`[0] * n` is fine, since numbers can't be changed in place.

`xs[:]`, `list(xs)` and `xs.copy()` are **shallow**: the outer list is new, the items are shared. For nested data, use `copy.deepcopy(xs)`, or `[row[:] for row in grid]` for a grid.

In [backtracking](../dsa/backtracking.md) it shows up as a result list full of the same empty path: append `path[:]`, not `path`.

### Mutable Default Arguments

Defaults are evaluated **once, when `def` runs**. In TypeScript they are evaluated on every call.

```python
def add(x, acc=[]):
    acc.append(x)
    return acc

add(1)
# → [1, 2]
add(2)

def add_fixed(x, acc=None):
    if acc is None:
        acc = []
    acc.append(x)
    return acc

add_fixed(1)
# → [2]
add_fixed(2)
```

### `+=` on Lists

`xs += ys` extends the list in place. `xs = xs + ys` makes a new one. The difference matters when someone else holds the same list, such as the caller of your function.

## Scopes

A function can *read* outer variables freely. **Assigning** to a name anywhere in a function makes it local everywhere in that function:

```python
def counter():
    n = 0

    def broken():
        # assigned here, so `n` is local and has no value yet
        n += 1

    def works():
        nonlocal n
        n += 1
        return n

    return broken, works

broken, works = counter()
# raises UnboundLocalError
broken()
# → 1
works()
```

`nonlocal` is for an enclosing function, `global` for the module. Changing an object (`xs.append(1)`, `d[k] = 1`) is not an assignment to the name and needs neither.

Only functions, classes, modules and comprehensions make scopes. `if`, `for` and `with` don't, so a loop variable is still there after the loop.

### Closures Capture the Variable

```python
fs = [lambda: i for i in range(3)]
# all three look up the same `i` when called, after the loop
# → [2, 2, 2]
[f() for f in fs]

# a default argument is evaluated now, so it freezes the value
fs = [lambda i=i: i for i in range(3)]
# → [0, 1, 2]
[f() for f in fs]
```

JavaScript's `let` makes a new variable per iteration, which avoids this. Python behaves like `var`.

## Equality and Truth

`==` compares values, `is` compares identity. It's the reverse of JavaScript for containers: `[1] == [1]` is `True`.

```python
# → True
[1, [2]] == [1, [2]]

# small ints and some strings are cached, so `is` can seem to work: keep it for None
x = None
# → True
x is None

# falsy: None, False, 0, 0.0, "", [], {}, set(). Empty containers are truthy in JS.
# → False
bool([])

# so `if x:` skips a legitimate 0 or "", ask for None explicitly
def width(w=None):
    return 80 if w is None else w

# → 0
width(0)

# a bool is an int, and equal keys collide in a dict
# → {1: 'c'}
{1: "a", True: "b", 1.0: "c"}
```

## Numbers

```python
# floors toward minus infinity, JS's Math.trunc and Rust's `/` go toward zero
# → -4
-7 // 2
# so the remainder takes the sign of the divisor: x % n is always a valid index
# → 1
-7 % 2
# truncating division
# → -3
int(-7 / 2)

# round goes to the nearest even number on ties
# → (0, 2, 2)
(round(0.5), round(1.5), round(2.5))

# → False
0.1 + 0.2 == 0.3
```

`int(a / b)` goes through a float, so it is wrong for large integers. Use `-(-a // b)` for the ceiling and `abs(a) // abs(b)` plus the sign for truncation. Compare floats with `math.isclose`.

`-2 ** 2` is `-4`, since `**` binds tighter than the minus.

## Changing While Iterating

```python
xs = [1, 2, 2, 3]
for x in xs:
    if x == 2:
        # shifts everything left, so the next item is skipped
        xs.remove(x)
# → [1, 2, 3]
xs

# build a new list instead
# → [1, 3]
[x for x in xs if x != 2]

d = {"a": 1, "b": 2}
# raises RuntimeError
for k in d:
    del d[k]

# iterate over a snapshot
for k in list(d):
    del d[k]
```

The list version fails silently, the dict version raises. (`"a"` is already gone when it does.)

## Recursion Limit

CPython stops at about **1000 nested calls** with `RecursionError`. JavaScript allows around 10,000, so a recursive DFS that passes there can fail here.

```python
import sys

def depth(n):
    return 0 if n == 0 else 1 + depth(n - 1)

# raises RecursionError
depth(5000)

sys.setrecursionlimit(10_000)
# → 5000
depth(5000)
```

There is no tail-call optimization. For depths near $10^5$, use an explicit stack, as in [Trees](../dsa/trees.md).

## Smaller Ones

- **One-item tuple**: `(1)` is just `1`. It needs the comma: `(1,)`.
- **Empty set**: `{}` is a dict. Use `set()`.
- **In-place methods return `None`**: `xs = xs.sort()` loses your list. So do `append`, `reverse` and `extend`.
- **Missing keys raise**: `d["k"]` is a `KeyError`, not `undefined`. Use `d.get("k")`.
- **Negative indices wrap**: `xs[i - 1]` at `i = 0` is the *last* item, with no error. Check bounds on grids yourself.
- **Implicit concatenation**: `["a" "b", "c"]` has two items. A forgotten comma is not an error.
- **Bare `except:`** also catches `KeyboardInterrupt` and `SystemExit`. Write `except Exception:` at the broadest.
- **Name shadowing**: a variable called `list`, `sum` or `id` hides the built-in, and a file called `random.py` hides the module.
- **`assert` disappears** under `python -O`. Don't validate input with it.
