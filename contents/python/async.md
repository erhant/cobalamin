# Async & the GIL

Three ways to do several things at once, chosen by what the program is waiting for:

| | `asyncio` | Threads | Processes |
| --- | --- | --- | --- |
| Good for | thousands of network waits | blocking I/O, libraries without async | CPU-heavy Python code |
| Runs Python in parallel | no | no, because of the GIL | yes |
| Switches | only at `await` | anywhere | anywhere |
| Cost per unit | a few KB | a thread stack | a whole interpreter |
| Sharing data | direct | direct, with locks | pickled across |

## The GIL

The **Global Interpreter Lock** lets one thread run Python bytecode at a time. Threads still help in two cases, because the lock is released:

- while waiting for I/O (sockets, files, `time.sleep`)
- inside C code that lets go of it, such as large NumPy and PyTorch operations, hashing and compression

A pure Python loop gets no faster with threads. It needs processes.

The GIL does **not** make your code thread-safe. `n += 1` is a read, an add and a write, and another thread can run in between. Use a `threading.Lock`, or pass data through a `queue.Queue`.

Since 3.13 there is a separate **free-threaded** build (`python3.14t`) with no GIL, officially supported from 3.14. Single-threaded code is somewhat slower there, and C extensions have to opt in. The default build still has the GIL.

## Pools

For blocking work, `concurrent.futures` gives one interface to both:

```python
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

def fetch(i):
    time.sleep(0.05)
    return i * 10

with ThreadPoolExecutor(max_workers=8) as pool:
    # results in input order
    results = list(pool.map(fetch, range(8)))

    # results as they finish, with errors raised at .result()
    futures = {pool.submit(fetch, i): i for i in range(3)}
    done = {futures[f]: f.result() for f in as_completed(futures)}

# → [0, 10, 20, 30, 40, 50, 60, 70]
results
```

Swap in `ProcessPoolExecutor` for CPU work. Arguments and results are pickled, so lambdas and open connections can't be sent, and small tasks cost more to ship than to run. Send chunks: `pool.map(f, xs, chunksize=1000)`.

```python
from concurrent.futures import ProcessPoolExecutor

def is_prime(n):
    return n > 1 and all(n % d for d in range(2, int(n**0.5) + 1))

def count_primes(lo, hi):
    return sum(is_prime(n) for n in range(lo, hi))

# workers may import this file again, the guard stops them from starting pools too
if __name__ == "__main__":
    with ProcessPoolExecutor() as pool:
        print(sum(pool.map(count_primes, [0, 5000], [5000, 10000])))
```

## asyncio

One thread and one event loop, like [JavaScript](../typescript/async.md). There are three differences to remember:

1. **Calling an async function runs nothing.** It returns a coroutine, which starts when awaited or wrapped in a task. A JavaScript promise is already running.
2. **The loop isn't always there.** Start it with `asyncio.run(main())`.
3. **Cancellation is built in.** It arrives as an exception at the `await`.

```python
import asyncio

async def job(name, seconds):
    await asyncio.sleep(seconds)
    return name

async def sequential():
    # 0.1 s in total: the second coroutine starts after the first ends
    return [await job("a", 0.05), await job("b", 0.05)]

async def concurrent():
    # 0.05 s in total: both are started, then awaited
    return await asyncio.gather(job("a", 0.05), job("b", 0.05))

# → ['a', 'b']
asyncio.run(concurrent())
```

### TaskGroup

`gather` works like `Promise.all`: on the first error it raises, and **the others keep running**. A `TaskGroup` cancels the rest and waits for them to finish, so nothing leaks out of the block. Prefer it for new code.

```python
async def grouped():
    async with asyncio.TaskGroup() as tg:
        a = tg.create_task(job("a", 0.01))
        b = tg.create_task(job("b", 0.02))
    # both are finished here
    return a.result(), b.result()

# → ('a', 'b')
asyncio.run(grouped())
```

Errors come out together as an `ExceptionGroup`, caught with `except*`.

| JavaScript | asyncio |
| --- | --- |
| `Promise.all` | `gather(*cs)`, or a `TaskGroup` |
| `Promise.allSettled` | `gather(*cs, return_exceptions=True)` |
| `Promise.race` | `wait(tasks, return_when=FIRST_COMPLETED)` |
| `AbortSignal.timeout` | `async with asyncio.timeout(s):` |
| start without awaiting | `asyncio.create_task(c)` |

> [!CAUTION]
>
> The loop keeps only a weak reference to a task. With fire-and-forget `create_task`, store the task somewhere, or it can be garbage-collected halfway through.

### Limiting Concurrency

Most API clients need this: start everything, but let only `n` run at once.

```python
async def map_limited(f, items, n):
    sem = asyncio.Semaphore(n)

    async def run(x):
        async with sem:
            return await f(x)

    return await asyncio.gather(*(run(x) for x in items))

async def double(x):
    await asyncio.sleep(0.001)
    return 2 * x

# → [0, 2, 4, 6, 8]
asyncio.run(map_limited(double, range(5), n=2))
```

### Timeouts and Cancellation

```python
async def with_timeout():
    try:
        async with asyncio.timeout(0.01):
            await asyncio.sleep(10)
    except TimeoutError:
        return "too slow"

# → 'too slow'
asyncio.run(with_timeout())
```

A cancelled task gets `CancelledError` at its current `await`. Clean up in `finally`. If you do catch it, re-raise it, or the task refuses to stop. It is not a subclass of `Exception`, so `except Exception` leaves it alone.

### Never Block the Loop

`time.sleep`, `requests.get` or a long computation inside an `async def` freezes **every** task. Use an async library (`httpx`, `asyncpg`), or push the call to a thread:

```python
async def mixed():
    # a blocking function, run in a worker thread
    return await asyncio.to_thread(fetch, 7)

# → 70
asyncio.run(mixed())
```

`asyncio.run(main(), debug=True)` logs any step that blocks the loop for more than 100 ms.

Code between two `await`s can't be interrupted, so simple updates need no lock. A read, an `await`, then a write can still race, as in JavaScript.
