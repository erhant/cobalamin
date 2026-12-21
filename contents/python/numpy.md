# NumPy

An array is a flat block of numbers plus a **shape** that says how to read it. Nearly all NumPy confusion is shape confusion, so write the shape next to every line until it's automatic.

```python
import numpy as np

# 2 rows, 3 columns
A = np.array([[1, 2, 3], [4, 5, 6]])
# → (2, 3)
A.shape
# → 2
A.ndim
```

The rule for reading a shape: **the last axis is the one whose numbers sit next to each other**. `(2, 3)` is 2 groups of 3. `(8, 128, 768)` is 8 groups of 128 groups of 768, or in a language model: 8 sentences, 128 tokens each, 768 numbers per token.

The point of all this is speed. `A * 2` is one C loop, often 10 to 100 times faster than a Python one.

## Axes

**The axis you name is the axis that disappears.**

```python
# axis 0 (the 2 rows) goes away: one result per column
# → [5, 7, 9]
A.sum(axis=0)

# axis 1 (the 3 columns) goes away: one result per row
# → [6, 15]
A.sum(axis=1)

# axis=-1 is the last one, whatever the number of axes
# → [3, 6]
A.max(axis=-1)

# keepdims leaves a 1 in its place, which the next section needs
# → (2, 1)
A.sum(axis=1, keepdims=True).shape
```

So `x.mean(axis=1)` on `(8, 128, 768)` gives `(8, 768)`: one average vector per sentence.

Joining works on axes too: `concatenate` makes an existing axis longer, `stack` adds a new one.

```python
# → (4, 3)
np.concatenate([A, A], axis=0).shape
# → (2, 2, 3)
np.stack([A, A], axis=0).shape
```

## Broadcasting

Arrays of different shapes can still be combined. **Line the shapes up from the right.** Each pair of sizes must be equal, or one of them must be 1. Missing sizes on the left count as 1. A 1 is stretched to match.

```text
(2, 3)       (2, 3)       (2, 1)       (8, 1, 5)
   (3)       (2, 1)       (1, 3)          (4, 5)
------       ------       ------       ---------
(2, 3)       (2, 3)       (2, 3)       (8, 4, 5)

(2, 3)
   (2)       error: 3 against 2
```

```python
# add a different number to each column: (2, 3) + (3,)
# → [[11, 22, 33], [14, 25, 36]]
A + np.array([10, 20, 30])

# a different number to each row needs (2, 1)
# → [[11, 12, 13], [24, 25, 26]]
A + np.array([[10], [20]])

# raises ValueError
A + np.array([10, 20])

# make each row sum to 1: (2, 3) / (2, 1)
P = A / A.sum(axis=1, keepdims=True)
# → [1.0, 1.0]
P.sum(axis=1)
```

> [!CAUTION]
>
> On a **square** matrix a missing `keepdims` raises nothing. `(3, 3) / (3,)` divides the columns instead of the rows, and the numbers are quietly wrong.

The other classic: `(n,)` against `(n, 1)` gives `(n, n)`.

```python
pred = np.zeros((4, 1))
target = np.zeros(4)
# a loss over this averages 16 differences instead of 4
# → (4, 4)
(pred - target).shape
```

### Adding an Axis

`None` in an index inserts a 1, which lets you choose what lines up. "Every pair" always looks like this: put the two lists on different axes and let them stretch.

```python
x = np.array([1, 2, 3])
# → (1, 3)
x[None, :].shape
# → (3, 1)
x[:, None].shape

# every difference x[i] - x[j]
# → [[0, -1, -2], [1, 0, -1], [2, 1, 0]]
x[:, None] - x[None, :]

# all pairwise distances between 5 points and 4 points in 2D
p = np.random.rand(5, 2)
q = np.random.rand(4, 2)
# (5, 1, 2) - (1, 4, 2) = (5, 4, 2), then the last axis is summed away
dist = np.sqrt(((p[:, None] - q[None]) ** 2).sum(axis=-1))
# → (5, 4)
dist.shape
```

The stretched copies cost nothing, but the *result* is real: 10,000 × 10,000 differences of 768 floats is 600 GB as float64.

## Reshape vs Transpose

Both change the shape. Only one of them changes the order.

- **`reshape`** keeps the numbers in reading order and cuts them into new groups.
- **`transpose`** swaps axes, so what was a column becomes a row.

```python
# → [[1, 2], [3, 4], [5, 6]]
A.reshape(3, 2)
# → [[1, 4], [2, 5], [3, 6]]
A.T

# -1 means "work this one out"
# → (6,)
A.reshape(-1).shape
```

Both results are `(3, 2)`, and swapping one for the other runs without an error. If you want to **swap** two axes, never use `reshape`.

With more axes, list the new order. This splits each 768-vector into 12 heads of 64, then moves the heads in front of the tokens, as in [attention](../ai/transformers.md#multiple-heads):

```python
h = np.zeros((8, 128, 768))
# split the last axis: always safe
h = h.reshape(8, 128, 12, 64)
# axis 2 moves in front of axis 1
h = h.transpose(0, 2, 1, 3)
# → (8, 12, 128, 64)
h.shape
```

## Indexing

| Index | Effect on the axis | Copies? |
| --- | --- | --- |
| integer, `A[0]` | removed | view |
| slice, `A[0:1]` | kept | view |
| list or int array, `A[[0, 0, 1]]` | replaced by the index's shape | copy |
| boolean mask, `A[A > 2]` | flattened to the matches | copy |

```python
# → (3,)
A[0].shape
# → (1, 3)
A[0:1].shape
# a column
# → [2, 5]
A[:, 1]
# → [3, 4, 5, 6]
A[A > 2]

# two index arrays are paired up: A[0, 2] and A[1, 0]
# → [3, 4]
A[[0, 1], [2, 0]]

# pick by condition, element by element
# → [[0, 0, 3], [4, 5, 6]]
np.where(A > 2, A, 0)
```

That pairing is how you pick each row's correct class: `probs[np.arange(n), labels]`.

Combine masks with `&`, `|`, `~` and brackets: `(A > 1) & (A < 5)`. The words `and` and `or` raise.

### Views

A slice is a **view**: a new shape over the same numbers. Writing to it changes the original.

```python
B = np.arange(5)
v = B[1:4]
v[:] = 0
# → [0, 0, 0, 0, 4]
B
```

This is the opposite of a Python list, where slicing copies. Call `.copy()` before modifying a slice you want to keep separate.

## Products

| | Meaning | Shapes |
| --- | --- | --- |
| `a * b` | element by element | broadcast |
| `A @ B` | matrix product | `(n, k) @ (k, m)` → `(n, m)` |
| `X @ Y` with more axes | one product per batch entry | `(b, n, k) @ (b, k, m)` → `(b, n, m)` |
| `a @ b` in 1D | dot product | a number |

The inner sizes must match and vanish. Each output entry is a row of the left dotted with a column of the right.

**`einsum`** names the axes instead: a letter missing after the arrow is summed over.

```python
M = np.arange(6).reshape(2, 3)
N = np.arange(12).reshape(3, 4)
# → True
np.allclose(np.einsum("ik,kj->ij", M, N), M @ N)

# batched "every query with every key", no transposes to get wrong
Q = np.random.rand(8, 10, 64)
K = np.random.rand(8, 20, 64)
# → (8, 10, 20)
np.einsum("bqd,bkd->bqk", Q, K).shape
```

## Data Types

One array has one type. The defaults are `int64` and `float64`.

```python
# fixed-size integers wrap around, unlike Python's
# → [44]
np.array([200], dtype=np.uint8) + np.array([100], dtype=np.uint8)

# writing a float into an int array cuts it off
C = np.array([1, 2, 3])
C[0] = 9.9
# → [9, 2, 3]
C

# nan is not equal to itself, and it spreads
# → nan
np.array([1.0, np.nan]).mean()
# → 1.0
np.nanmean(np.array([1.0, np.nan]))
```

Models use `float32` or smaller, so convert with `.astype(np.float32)` before handing data over.

## Handy

- **Random**: `rng = np.random.default_rng(0)`, then `rng.normal(size=(2, 3))`, `rng.permutation(n)`. Seeded and local, unlike the global `np.random.seed`.
- **Ranges**: `np.arange(0, 10, 2)` by step, `np.linspace(0, 1, 11)` by count, end included.
- **Order**: `argsort` gives the order and `argmax` the position. `argpartition(x, -k)[-k:]` finds the top $k$ in $O(n)$, unsorted.
- **Loops**: `np.vectorize` is a Python loop in disguise and is no faster.
