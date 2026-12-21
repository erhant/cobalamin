# pandas

A `DataFrame` is a table: named columns, each with one type, plus an **index** labelling the rows. If you know [SQL](../sql/basics.md), you know most of it already.

```python
import pandas as pd

df = pd.DataFrame({
    "user": ["ada", "bob", "ada", "cem"],
    "model": ["small", "large", "large", "small"],
    "tokens": [100, 900, 700, 50],
})
```

| SQL | pandas |
| --- | --- |
| `SELECT user, tokens` | `df[["user", "tokens"]]` |
| `WHERE tokens > 80` | `df[df["tokens"] > 80]` |
| `WHERE a AND b` | `df[(cond_a) & (cond_b)]` |
| `WHERE user IN (...)` | `df[df["user"].isin([...])]` |
| `tokens * 2 AS doubled` | `df.assign(doubled=df["tokens"] * 2)` |
| `ORDER BY tokens DESC LIMIT 3` | `df.nlargest(3, "tokens")` |
| `COUNT(*) ... GROUP BY user` | `df["user"].value_counts()` |
| `SUM(tokens) ... GROUP BY user` | `df.groupby("user")["tokens"].sum()` |
| `SUM(tokens) OVER (PARTITION BY user)` | `df.groupby("user")["tokens"].transform("sum")` |
| `LEFT JOIN o ON ...` | `df.merge(o, on="user", how="left")` |
| `UNION ALL` | `pd.concat([a, b], ignore_index=True)` |
| `SELECT DISTINCT` | `df.drop_duplicates()` |

Start with `df.info()`, `df.describe()` and `df.head()`.

## Selecting

`loc` goes by **label**, `iloc` by **position**. Both take rows, then columns.

```python
# → [100, 700]
df.loc[df["user"] == "ada", "tokens"]

# → 'bob'
df.iloc[1, 0]

# label slices include the end, position slices don't
# → (3, 2)
(len(df.loc[0:2]), len(df.iloc[0:2]))
```

After filtering or sorting, rows keep their old labels, so `loc[0]` may not be the first row, or may not exist. `reset_index(drop=True)` renumbers them.

To change values, do it in **one** `loc` call:

```python
d = df.copy()
d.loc[d["user"] == "bob", "tokens"] = 0
# → [100, 0, 700, 50]
d["tokens"]
```

`d[d["user"] == "bob"]["tokens"] = 0` changes a temporary copy and leaves `d` as it was. Since pandas 3 this is always so, and every selection behaves like a copy.

## Grouping

Split into groups, compute something per group, combine. How the result is shaped depends on the method:

```python
# agg: one row per group
s = df.groupby("user", as_index=False).agg(
    total=("tokens", "sum"),
    calls=("tokens", "count"),
)
# → [['ada', 800, 2], ['bob', 900, 1], ['cem', 50, 1]]
s.values

# transform: one row per *original* row, like a window function
# → [0.125, 1.0, 0.875, 1.0]
df["tokens"] / df.groupby("user")["tokens"].transform("sum")
```

The top row per group: sort, then take the first of each.

```python
top = df.sort_values("tokens", ascending=False).groupby("user").head(1)
# → ['bob', 'ada', 'cem']
top["user"]
```

`pivot_table` groups by two things and puts one of them in the columns:

```python
p = df.pivot_table(
    index="user", columns="model", values="tokens", aggfunc="sum", fill_value=0
)
# → [[700, 100], [900, 0], [0, 50]]
p.values
```

`melt` is the reverse: columns back to rows.

## Merging

```python
plans = pd.DataFrame({"user": ["ada", "bob"], "plan": ["pro", "free"]})
m = df.merge(plans, on="user", how="left", validate="many_to_one")
# cem has no plan
# → [False, False, False, True]
m["plan"].isna()
```

`validate` raises when a key you thought was unique isn't. Without it, duplicate keys multiply rows, and later sums are too large. `indicator=True` adds a column saying which side each row came from.

## Gotchas

**Operations align on the index, not the position.** This is the most surprising part of pandas:

```python
a = pd.Series([1, 2, 3])
b = pd.Series([10, 20, 30], index=[2, 1, 0])
# → [31, 22, 13]
a + b
# labels that don't match give NaN
# → [nan, 12.0, nan]
pd.Series([1, 2], index=[0, 1]) + pd.Series([10, 20], index=[1, 2])
```

Assigning a column from another DataFrame aligns the same way. If you mean "by position", use `.to_numpy()`.

**Missing values**:

```python
s = pd.Series([1, None, 3])
# a missing value turns integers into floats
# → float64
s.dtype
# → Int64
s.astype("Int64").dtype
# reductions skip them
# → 4.0
s.sum()

g = pd.DataFrame({"k": ["a", None], "v": [1, 2]})
# groupby drops missing keys, unlike SQL
# → 1
g.groupby("k")["v"].sum().sum()
# → 3
g.groupby("k", dropna=False)["v"].sum().sum()
# and merge matches missing keys with each other, also unlike SQL
# → 2
len(g.merge(g, on="k"))
```

**CSV files lose types**: `"007"` becomes `7`, and dates stay strings. Pass `dtype={"id": "str"}` and `parse_dates=["day"]`, or store Parquet, which keeps types and is smaller and faster.

## Speed

From fastest to slowest:

1. Column arithmetic and built-in methods: `df["a"] * df["b"]`, `.str.lower()`, `.dt.year`
2. `groupby` with a named function: `.agg("sum")`
3. `.map(f)` on one column, a Python call per value
4. `df.apply(f, axis=1)`, which builds a Series for each row
5. `for _, row in df.iterrows()`

The last two can be 100 times slower than the first. For a condition, use `np.where(cond, a, b)`. If you do need to loop, `itertuples()` is much faster than `iterrows()`.

pandas wants the data to fit in memory a few times over. Past that, or just for speed, **Polars** (its own API, multi-threaded, lazy queries) and **DuckDB** (SQL directly over DataFrames and Parquet files) are the usual next steps.
