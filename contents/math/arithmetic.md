# Modular Arithmetic

Fast algorithms for the basic arithmetic operations that show up everywhere — exponentiation, GCD, and modular inverse.

## Binary Exponentiation (Pow)

Compute $x^a$ in $O(\log a)$ multiplications by decomposing the exponent into its binary representation. If $a = \sum_i a_i\, 2^i$ with $a_i \in \{0, 1\}$, then

$$
x^a \;=\; \prod_{i \,:\, a_i = 1} x^{2^i}
$$

At each step, square the base and conditionally multiply into the result when the current bit is set.

```typescript
function pow(x: number, a: number): number {
  // invariant: ans * x^a equals the original x^a
  let ans = 1;
  while (a > 0) {
    if (a & 1) {
      ans *= x;
    }
    x *= x;
    a >>= 1;
  }
  return ans;
}
```

```python
# the built-in `**` and `pow` do the same
def power(x, a):
    # invariant: ans * x^a equals the original x^a
    ans = 1
    while a > 0:
        if a & 1:
            ans *= x
        x *= x
        a >>= 1
    return ans
```

For modular exponentiation (common in problems that ask for "answer mod $10^9 + 7$"), replace the multiplications with modular ones:

```typescript
function powmod(x: number, a: number, mod: number): number {
  let ans = 1;
  x %= mod;
  while (a > 0) {
    if (a & 1) {
      ans = (ans * x) % mod;
    }
    x = (x * x) % mod;
    a >>= 1;
  }
  return ans;
}
```

```python
# the built-in pow(x, a, mod) does the same, and any mod is exact
def powmod(x, a, mod):
    ans = 1
    x %= mod
    while a > 0:
        if a & 1:
            ans = ans * x % mod
        x = x * x % mod
        a >>= 1
    return ans
```

> `x * x` must stay below `Number.MAX_SAFE_INTEGER` ($2^{53}$), so a `number` version is only exact for `mod` $< 2^{26.5} \approx 9.4 \cdot 10^7$. That already excludes $10^9 + 7$, whose products reach $10^{18}$: use `BigInt` there.

### Shamir-Strauss Trick (Multi-Exponentiation)

Efficiently computes $x^a \cdot y^b$ in a **single pass** over the bits of both exponents (MSB to LSB). Instead of two separate exponentiations ($\sim 2 \log \max(a, b)$ squarings), this uses $\sim \log \max(a, b)$ squarings by precomputing $xy$ and handling all four bit-pair combinations per step:

| bit of $a$ | bit of $b$ | multiply by |
| ---------- | ---------- | ----------- |
| 1          | 1          | $xy$        |
| 1          | 0          | $x$         |
| 0          | 1          | $y$         |
| 0          | 0          | (nothing)   |

```typescript
// Computes (x^a * y^b) % mod
function shamirStraus(
  x: number,
  a: number,
  y: number,
  b: number,
  mod: number,
): number {
  x %= mod;
  y %= mod;
  const xy = (x * y) % mod;
  let result = 1;

  // Scan from highest bit to lowest
  const bits = Math.max(a, b).toString(2).length;
  for (let i = bits - 1; i >= 0; i--) {
    // squaring shifts both accumulated exponents left by one bit
    result = (result * result) % mod;
    const bitA = (a >> i) & 1;
    const bitB = (b >> i) & 1;
    if (bitA && bitB) {
      result = (result * xy) % mod;
    } else if (bitA) {
      result = (result * x) % mod;
    } else if (bitB) {
      result = (result * y) % mod;
    }
  }

  return result;
}
```

```python
# computes x^a * y^b % mod
def shamir_straus(x, a, y, b, mod):
    # indexed by the bit pair: 2 * (bit of a) + (bit of b)
    table = (1, y, x, x * y % mod)
    result = 1
    # scan from highest bit to lowest
    for i in reversed(range(max(a, b).bit_length())):
        # squaring shifts both accumulated exponents left by one bit
        result = result * result % mod
        result = result * table[2 * (a >> i & 1) + (b >> i & 1)] % mod
    return result
```

> In additive group notation (e.g. elliptic curves), this computes $[a]P + [b]Q$ — the same idea powers fast ECDSA signature verification.

> [!TIP]
> [50 Pow(x, n)](https://leetcode.com/problems/powx-n/) · [372 Super Pow](https://leetcode.com/problems/super-pow/) · [1922 Count Good Numbers](https://leetcode.com/problems/count-good-numbers/)

## GCD (Greatest Common Divisor)

Euclidean algorithm — repeatedly replace the larger number with the remainder until one reaches zero. It works because $\gcd(a, b) = \gcd(b, a \bmod b)$: with $a = qb + r$, anything dividing $a$ and $b$ divides $r$, and anything dividing $b$ and $r$ divides $a$. Runs in $O(\log \min(a, b))$.

```typescript
function gcd(a: number, b: number): number {
  while (b !== 0) {
    [a, b] = [b, a % b];
  }
  return Math.abs(a);
}
```

```python
# the built-in math.gcd does the same
def gcd(a, b):
    while b:
        a, b = b, a % b
    return abs(a)
```

LCM follows directly: $\operatorname{lcm}(a, b) = \frac{a}{\gcd(a, b)} \cdot b$ (divide first to avoid overflow), with $\operatorname{lcm}(0, b) = 0$ as a special case.

> [!TIP]
> [1979 Find Greatest Common Divisor of Array](https://leetcode.com/problems/find-greatest-common-divisor-of-array/) · [914 X of a Kind in a Deck of Cards](https://leetcode.com/problems/x-of-a-kind-in-a-deck-of-cards/) · [365 Water and Jug Problem](https://leetcode.com/problems/water-and-jug-problem/) (Bézout's identity)

## Extended GCD (XGCD)

Finds integers $x, y$ such that $a x + b y = \gcd(a, b)$. Essential for computing modular inverses: if $\gcd(a, m) = 1$, then $x$ from $\operatorname{xgcd}(a, m)$ is the modular inverse of $a$ mod $m$.

```typescript
// Returns [g, x, y] where a*x + b*y = g = gcd(a, b)
function xgcd(a: number, b: number): [number, number, number] {
  if (b === 0) {
    // keep g non-negative, like gcd
    return a < 0 ? [-a, -1, 0] : [a, 1, 0];
  }
  const [g, x1, y1] = xgcd(b, a % b);
  // b*x1 + (a % b)*y1 = g
  // b*x1 + (a - trunc(a/b)*b)*y1 = g, since JS % rounds toward zero
  // a*y1 + b*(x1 - trunc(a/b)*y1) = g
  return [g, y1, x1 - Math.trunc(a / b) * y1];
}
```

```python
# returns (g, x, y) where a*x + b*y = g = gcd(a, b)
def xgcd(a, b):
    if b == 0:
        # keep g non-negative, like gcd
        return (-a, -1, 0) if a < 0 else (a, 1, 0)
    # // and % both round toward negative infinity, so a = (a // b) * b + a % b holds for any sign
    q, r = divmod(a, b)
    g, x1, y1 = xgcd(b, r)
    # b*x1 + (a - q*b)*y1 = g, so a*y1 + b*(x1 - q*y1) = g
    return g, y1, x1 - q * y1
```

## Modular Inverse

The **inverse** of $a$ modulo $m$ is the integer $a^{-1}$ with

$$
a \cdot a^{-1} \equiv 1 \pmod{m}
$$

It exists iff $\gcd(a, m) = 1$: $a x \equiv 1$ means $a x - m y = 1$ for some $y$, and the left side is always a multiple of $\gcd(a, m)$. Two standard ways to compute it.

### Via XGCD (any modulus)

If $\gcd(a, m) = 1$ then XGCD gives $x, y$ with $a x + m y = 1$. Reducing mod $m$ kills the $m y$ term, so $a x \equiv 1 \pmod{m}$ and $x$ is the inverse. Normalize the sign at the end since XGCD can return negative coefficients:

```typescript
// Returns x such that (a * x) % m === 1, assumes gcd(a, m) === 1
function modinv(a: number, m: number): number {
  const [, x] = xgcd(a, m);
  // normalize to [0, m)
  return ((x % m) + m) % m;
}
```

```python
# returns x such that a * x % m == 1, assumes gcd(a, m) == 1
def modinv(a, m):
    _, x, _ = xgcd(a, m)
    # % already lands in [0, m); the built-in pow(a, -1, m) does the same
    return x % m
```

$O(\log m)$ steps. **The general-case workhorse** — the only requirement is coprimality, with no assumption on the structure of $m$.

### Via Fermat's Little Theorem (prime modulus)

If $p$ is prime and $\gcd(a, p) = 1$, Fermat gives

$$
a^{p-1} \equiv 1 \pmod{p} \;\implies\; a^{p-2} \equiv a^{-1} \pmod{p}
$$

So the inverse is a single modular exponentiation:

```typescript
// Returns x such that (a * x) % p === 1, assumes p prime and a % p !== 0
function modinvPrime(a: number, p: number): number {
  return powmod(a, p - 2, p);
}
```

```python
# returns x such that a * x % p == 1, assumes p prime and a % p != 0
def modinv_prime(a, p):
    return pow(a, p - 2, p)
```

$O(\log p)$ multiplications. Slower than XGCD by a small constant (fast-exp does ~$1.5 \log p$ multiplies vs XGCD's ~$\log m$ divisions), but one line — convenient when `powmod` is already in your toolbox.

**Generalization — Euler.** For any coprime pair, Euler's theorem gives $a^{\varphi(m) - 1} \equiv a^{-1} \pmod{m}$. Only practical when $\varphi(m)$ is easy (prime, prime power, or $m$ with known factorization); for general $m$, fall back to XGCD.

### When to use which

In **Python**, all of this is built in: `pow(x, a, m)` for modular powers, `pow(a, -1, m)` for the inverse (3.8+, any coprime modulus), and `math.gcd` / `math.lcm`. Otherwise:

- **Arbitrary modulus** — XGCD. Always works.
- **Prime modulus, already using `powmod`** — Fermat. One line, no new machinery.
- **Many inverses modulo the same prime $p$** — precompute $\operatorname{inv}[1 .. n]$ for $n < p$ via the $O(n)$ recurrence $\operatorname{inv}[i] = -\lfloor p/i \rfloor \cdot \operatorname{inv}[p \bmod i] \bmod p$, with $\operatorname{inv}[1] = 1$. Cheaper than $n$ separate `powmod` calls, and amortizes even better if many queries.

> See [Primes](./primes.md) for primality testing, sieves, and Euler's totient $\varphi$.
