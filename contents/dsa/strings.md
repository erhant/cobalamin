# Strings

Nearly every algorithm here is one of two ideas. **Double the string** so that rotations become plain substrings (`s + s`), or **reuse comparisons you already made** so the scan never backtracks — KMP, the Z-function and Manacher's are the same window-reuse skeleton wearing different hats. Multi-pattern and prefix work belongs to the [Trie](./trie.md).

Shapes worth recognizing on sight:

- **Rotation / periodicity** — doubling tricks on `s + s`.
- **Find a pattern in a text** — KMP or Z-function; rolling hash when you need many patterns or $O(1)$ substring equality.
- **Palindromes** — expand-around-center by default, Manacher's when $O(n)$ actually matters.
- **Prefix queries / many patterns at once** — [trie](./trie.md), then Aho-Corasick.

> [!CAUTION]
> JS strings are immutable and every `slice` / `+` allocates. A `s.slice(...)` inside a loop quietly turns a linear algorithm quadratic — index into the original string, or work over `charCodeAt` values, in hot loops.

## Is `a` a Rotation of `b`?

Every rotation of `a` is a length-`n` window of `a + a`. So:

```typescript
function isRotation(a: string, b: string): boolean {
  return a.length === b.length && (a + a).includes(b);
}
```

```python
def is_rotation(a, b):
    return len(a) == len(b) and b in a + a
```

$O(n)$ with a linear substring search (KMP, Z-function, etc.), $O(n^2)$ worst case with naive `.includes`.

## Repeated Substring Pattern

"Is `s` of the form $t^k$ with $k \ge 2$?"

```typescript
function repeatedSubstringPattern(s: string): boolean {
  return (s + s).slice(1, -1).includes(s);
}
```

```python
def repeated_substring_pattern(s):
    return s in (s + s)[1:-1]
```

**Why it works.** `s` always occurs in `s + s` at offsets `0` and `n`. Slicing off the first and last character destroys exactly those two occurrences and no others, so the test is really "does `s` occur at some **interior** offset $p \in [1, n)$?"

An interior occurrence means $s[i] = s[(p + i) \bmod n]$ for all $i$ — rotating `s` by `p` leaves it unchanged. Rotation invariance is closed under gcd, so `s` is also fixed by a rotation of $g = \gcd(p, n) < n$, which makes it $n/g \ge 2$ copies of its first $g$ characters. Conversely, $t^k$ reappears in $t^{2k}$ at offset $|t| \in [1, n)$. Picture `s` written on a circular tape: being periodic is exactly "some non-trivial rotation maps the tape to itself."

**Divisor-iteration alternative.** Try every proper divisor `d` of `n` as a candidate substring length:

```typescript
for (let d = 1; 2 * d <= n; d++) {
  if (n % d === 0 && s.slice(0, d).repeat(n / d) === s) return true;
}
return false;
```

```python
return any(n % d == 0 and s[:d] * (n // d) == s for d in range(1, n // 2 + 1))
```

$O(n \cdot \tau(n))$ where $\tau(n)$ is the number of divisors.

**Pitfall.** A common bug is iterating `k` (the repetition count) only up to $\sqrt{n}$. That misses periods smaller than $\sqrt{n}$. E.g. `s = "abc".repeat(5)` ($n = 15$, period $3$) needs $k = 5$, but $5 \cdot 5 > 15$. Either iterate all $k \in [2, n]$, or iterate substring lengths $d \in [1, n/2]$ — don't skip half the divisor pair.

> [!TIP]
> [459 Repeated Substring Pattern](https://leetcode.com/problems/repeated-substring-pattern/) · [796 Rotate String](https://leetcode.com/problems/rotate-string/)

## Palindromes

### Expand-Around-Center

Every palindrome has a center (one character for odd length, between two for even). Expand outward while characters match:

```typescript
function longestPalindrome(s: string): string {
  let start = 0,
    end = 0;
  const expand = (l: number, r: number) => {
    while (l >= 0 && r < s.length && s[l] === s[r]) {
      l--;
      r++;
    }
    // the loop overshot by one on each side: the palindrome is s[l+1..r)
    if (r - l - 1 > end - start) {
      start = l + 1;
      end = r;
    }
  };
  for (let i = 0; i < s.length; i++) {
    // odd
    expand(i, i);
    // even
    expand(i, i + 1);
  }
  return s.slice(start, end);
}
```

```python
def longest_palindrome(s):
    def expand(l, r):
        # the lower bound matters: s[-1] is the last character, not an error
        while l >= 0 and r < len(s) and s[l] == s[r]:
            l -= 1
            r += 1
        # the loop overshot by one on each side
        return s[l + 1:r]

    best = ""
    for i in range(len(s)):
        # odd, then even
        best = max(best, expand(i, i), expand(i, i + 1), key=len)
    return best
```

$O(n^2)$ time, $O(1)$ space. Simple, fast in practice.

### Manacher's Algorithm

$O(n)$ for longest palindromic substring, by reusing work. Transform `s` into `^#a#b#a#$` so odd/even cases merge, then maintain the rightmost-reaching palindrome `(center, right)` seen so far:

```typescript
function manacher(s: string): number[] {
  // ^ and $ are distinct sentinels, so the expansion loop stops without bounds checks
  const t = "^#" + s.split("").join("#") + "#$";
  const p = new Array(t.length).fill(0);
  let center = 0,
    right = 0;

  for (let i = 1; i < t.length - 1; i++) {
    const mirror = 2 * center - i;
    // inside the window, i's palindrome reflects mirror's, capped at the window edge
    if (i < right) p[i] = Math.min(right - i, p[mirror]);

    while (t[i + p[i] + 1] === t[i - p[i] - 1]) p[i]++;

    if (i + p[i] > right) {
      center = i;
      right = i + p[i];
    }
  }
  // p[i] = length of the longest palindrome in s centered at t[i]
  return p;
}
```

```python
def manacher(s):
    # ^ and $ are distinct sentinels, so the expansion loop stops without bounds checks
    t = "^#" + "#".join(s) + "#$"
    p = [0] * len(t)
    center = right = 0

    for i in range(1, len(t) - 1):
        # inside the window, i's palindrome reflects its mirror's, capped at the window edge
        if i < right:
            p[i] = min(right - i, p[2 * center - i])

        while t[i + p[i] + 1] == t[i - p[i] - 1]:
            p[i] += 1

        if i + p[i] > right:
            center, right = i, i + p[i]
    # p[i] = length of the longest palindrome in s centered at t[i]
    return p
```

The trick: inside the current `(center, right)` window, the mirror position $2 \cdot \text{center} - i$ already has its answer, and reflection gives a free lower bound for `p[i]`. Then we only extend past what we know. The `right` pointer only moves forward — that's what makes it linear.

> [!TIP]
> [5 Longest Palindromic Substring](https://leetcode.com/problems/longest-palindromic-substring/) · [647 Palindromic Substrings](https://leetcode.com/problems/palindromic-substrings/) · [516 Longest Palindromic Subsequence](https://leetcode.com/problems/longest-palindromic-subsequence/) (DP, see [2D DP](./dp-2d.md)) · [1763 Longest Nice Substring](https://leetcode.com/problems/longest-nice-substring/) (divide-and-conquer)

## Pattern Matching

Given pattern `p` (length `m`) and text `t` (length `n`), find occurrences of `p` in `t`.

**Built-ins**: for a single search, `t.indexOf(p)` (JS) or `t.find(p)` (Python) is what you want in practice. The algorithms below matter when you need a guaranteed $O(n + m)$, or the failure and Z arrays themselves.

### KMP (Failure Function)

Precompute, for each prefix of `p`, the length of the longest proper prefix that is also a suffix (the "LPS" / "failure" array). On mismatch, shift by falling back through the failure links instead of re-scanning.

```typescript
function buildLPS(p: string): number[] {
  const lps = new Array(p.length).fill(0);
  // len: length of the longest proper prefix of p[0..i) that is also its suffix
  let len = 0;
  for (let i = 1; i < p.length; ) {
    if (p[i] === p[len]) lps[i++] = ++len;
    // mismatch: fall back to the next shorter prefix-suffix and retry
    else if (len > 0) len = lps[len - 1];
    else lps[i++] = 0;
  }
  return lps;
}

function kmp(t: string, p: string): number[] {
  const lps = buildLPS(p);
  const out: number[] = [];
  // j: how many characters of p currently match the text ending at i
  for (let i = 0, j = 0; i < t.length; ) {
    if (t[i] === p[j]) {
      i++;
      j++;
      if (j === p.length) {
        out.push(i - j);
        // keep the matched suffix, so overlapping occurrences are found
        j = lps[j - 1];
      }
    } else if (j > 0) j = lps[j - 1];
    else i++;
  }
  return out;
}
```

```python
def build_lps(p):
    lps = [0] * len(p)
    # k: length of the longest proper prefix of p[:i] that is also its suffix
    k = 0
    for i in range(1, len(p)):
        # mismatch: fall back to the next shorter prefix-suffix and retry
        while k > 0 and p[i] != p[k]:
            k = lps[k - 1]
        if p[i] == p[k]:
            k += 1
        lps[i] = k
    return lps

def kmp(t, p):
    lps = build_lps(p)
    out = []
    # j: how many characters of p currently match the text ending at i
    j = 0
    for i, c in enumerate(t):
        while j > 0 and c != p[j]:
            j = lps[j - 1]
        if c == p[j]:
            j += 1
        if j == len(p):
            out.append(i - j + 1)
            # keep the matched suffix, so overlapping occurrences are found
            j = lps[j - 1]
    return out
```

$O(n + m)$. The `i` pointer in the text never goes backward — that's the core efficiency.

**Bonus**: for a string of length $n$, $n - \text{lps}[n-1]$ is its shortest period. If that period divides $n$, the string is its prefix of that length repeated; otherwise it has no full periodic structure. This gives another route to "repeated substring pattern": `s` is $t^k$ iff `n % (n - lps[n-1]) === 0` and `lps[n-1] > 0`.

### Z-Function

`z[i]` = length of the longest substring starting at `i` that is also a prefix of `s`. Same $O(n)$ window-reuse trick as Manacher's.

```typescript
function zFunction(s: string): number[] {
  const n = s.length;
  const z = new Array(n).fill(0);
  // [l, r): the rightmost window seen so far that matches a prefix of s
  let l = 0,
    r = 0;
  for (let i = 1; i < n; i++) {
    // s[i..r) equals s[i-l..r-l), so z[i - l] is a free lower bound
    if (i < r) z[i] = Math.min(r - i, z[i - l]);
    while (i + z[i] < n && s[z[i]] === s[i + z[i]]) z[i]++;
    if (i + z[i] > r) {
      l = i;
      r = i + z[i];
    }
  }
  return z;
}
```

```python
def z_function(s):
    n = len(s)
    z = [0] * n
    # [l, r): the rightmost window seen so far that matches a prefix of s
    l = r = 0
    for i in range(1, n):
        # s[i:r] equals s[i-l:r-l], so z[i - l] is a free lower bound
        if i < r:
            z[i] = min(r - i, z[i - l])
        while i + z[i] < n and s[z[i]] == s[i + z[i]]:
            z[i] += 1
        if i + z[i] > r:
            l, r = i, i + z[i]
    return z
```

To find `p` in `t`: compute `z` of `p + "#" + t` and look for positions where `z[i] === p.length`. The separator `#` (any character in neither string) caps every `z[i]` at `p.length`.

Often easier to reason about than KMP, with the same $O(n + m)$ cost.

### Rabin-Karp (Rolling Hash)

Hash every length-$m$ window of `t` in $O(1)$ per step, and compare each against the hash of `p`. Average $O(n + m)$. For a single pattern KMP or the Z-function are exact and just as fast; hashing earns its keep with many patterns, 2D matching, or $O(1)$ equality of arbitrary substrings. See [Rolling Hash](./rolling-hash.md) for the template and the collision math.

> [!TIP]
> [28 Find the Index of the First Occurrence](https://leetcode.com/problems/find-the-index-of-the-first-occurrence-in-a-string/) · [438 Find All Anagrams in a String](https://leetcode.com/problems/find-all-anagrams-in-a-string/) · [187 Repeated DNA Sequences](https://leetcode.com/problems/repeated-dna-sequences/) · [49 Group Anagrams](https://leetcode.com/problems/group-anagrams/) · [387 First Unique Character in a String](https://leetcode.com/problems/first-unique-character-in-a-string/)

## Cheat Sheet

| Problem                       | Tool                            | Time                |
| ----------------------------- | ------------------------------- | ------------------- |
| `a` is a rotation of `b`      | `(a+a).includes(b)`             | $O(n)$              |
| $s = t^k$, $k \ge 2$          | `(s+s).slice(1,-1).includes(s)` | $O(n)$              |
| Longest palindromic substring | Expand-around-center            | $O(n^2)$            |
| Longest palindromic substring | Manacher's                      | $O(n)$              |
| Single pattern in text        | KMP / Z-function                | $O(n + m)$          |
| Multiple patterns in text     | Aho-Corasick                    | $O(n + m + z)$      |
| Arbitrary substring equality  | [Rolling hash](./rolling-hash.md) | $O(1)$ after $O(n)$ |
| Prefix queries                | [Trie](./trie.md)               | $O(L)$              |
