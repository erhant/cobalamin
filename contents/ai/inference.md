# Inference

Running a model has two phases with opposite bottlenecks:

| | Prefill | Decode |
| --- | --- | --- |
| Does | reads the whole prompt | writes one token at a time |
| Limited by | compute | **memory bandwidth** |
| Felt as | time to first token (TTFT) | time per output token (TPOT) |
| Helped by | prompt caching, shorter prompts | quantization, batching, speculative decoding |

$$
\text{latency} \approx \text{TTFT} + \text{output tokens} \times \text{TPOT}
$$

Hence the most useful rule of thumb: **output length dominates latency**. Asking for a shorter answer usually helps more than shortening the prompt.

## KV Cache

To write token 101, the model attends to the 100 before it. Their keys and values haven't changed since the last step, because the [mask](./transformers.md#attention) keeps earlier tokens from seeing later ones. So keep them, and compute only the new token's.

```python
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)

class CachedAttention(nn.Module):
    def __init__(self, C, H):
        super().__init__()
        self.H = H
        self.qkv = nn.Linear(C, 3 * C, bias=False)

    def forward(self, x, cache=None):
        # x: (B, T, C), where T is 1 while decoding
        B, T, C = x.shape
        q, k, v = (
            t.view(B, T, self.H, C // self.H).transpose(1, 2)
            for t in self.qkv(x).split(C, dim=-1)
        )
        if cache is not None:
            # append along the token axis: (B, H, T_past + T, C/H)
            k = torch.cat([cache[0], k], dim=2)
            v = torch.cat([cache[1], v], dim=2)
        # a single new token may see everything, so it needs no mask
        y = F.scaled_dot_product_attention(q, k, v, is_causal=cache is None)
        return y.transpose(1, 2).reshape(B, T, C), (k, v)

attn = CachedAttention(32, 4)
x = torch.randn(1, 10, 32)
full, _ = attn(x)

# prefill 6 tokens, then decode 4, one at a time
out, cache = attn(x[:, :6])
steps = [out]
for t in range(6, 10):
    out, cache = attn(x[:, t : t + 1], cache)
    steps.append(out)
# → True
torch.allclose(full, torch.cat(steps, dim=1), atol=1e-5)
```

Each step now handles 1 token instead of all $T$. The price is memory that grows with every token of every user:

$$
\text{bytes per token} = 2 \cdot \text{layers} \cdot \text{KV heads} \cdot \text{head size} \cdot \text{bytes per number}
$$

```python
def kv_bytes(layers, kv_heads, head_dim, tokens, bytes_per=2):
    return 2 * layers * kv_heads * head_dim * tokens * bytes_per

# Llama 3 8B: 32 layers, 8 KV heads of size 128, 16-bit
# → 1.0
kv_bytes(32, 8, 128, tokens=8192) / 2**30
```

1 GiB per 8K-token conversation. Beside 16 GB of weights, a 24 GB card has room for only a handful at a time. This is why shared KV heads (GQA) and paged allocation (vLLM's PagedAttention) matter.

**Prompt caching** applies the same idea across requests: when two prompts start with exactly the same tokens, the server reuses the cache. It matches **prefixes** only, so put stable content (instructions, tools, documents) first and changing content (the question, today's date) last.

## Will It Fit?

$$
\text{weights} = \text{parameters} \times \text{bytes per parameter}
$$

| Format | Bytes | 8B model | 70B model |
| --- | --- | --- | --- |
| `float32` | 4 | 32 GB | 280 GB |
| `float16`, `bfloat16` | 2 | 16 GB | 140 GB |
| `int8` | 1 | 8 GB | 70 GB |
| 4-bit | 0.5 | 4 GB | 35 GB |

Add the KV cache and roughly 10 to 20% overhead.

**Speed**: every generated token reads all the weights once, so for a single user

$$
\text{tokens per second} \lesssim \frac{\text{memory bandwidth}}{\text{model size}}
$$

An 8B model in 16-bit on a card with 1 TB/s tops out near 60 tokens per second, and in 4-bit near 250. A Mixture of Experts model reads only the experts it uses, so count the *active* weights here, but *all* of them for memory.

## Quantization

Store weights with fewer bits: divide by a scale, round, and multiply back when used.

```python
def quantize(w, bits=8):
    # one scale per row, so one large weight only hurts its own row
    q_max = 2 ** (bits - 1) - 1
    scale = w.abs().amax(dim=1, keepdim=True) / q_max
    q = (w / scale).round().clamp(-q_max, q_max).to(torch.int8)
    return q, scale

w = torch.randn(256, 256)
def rel_error(bits):
    q, scale = quantize(w, bits)
    return ((q * scale - w).norm() / w.norm()).item()

# → True
rel_error(8) < 0.01
# → True
0.05 < rel_error(4) < 0.2
```

- **8-bit** is close to free in quality.
- **4-bit** usually costs a little, more on small models and on math or code. Good methods (GPTQ, AWQ, GGUF's `Q4_K_M`) use small groups and protect the weights that matter most.
- **Below 4 bits**, quality drops fast.

A larger model in 4-bit usually beats a smaller one in 16-bit at the same memory. Test on your own task.

## Batching

While decoding, the GPU spends its time waiting for weights to arrive from memory. Once they are there, using them for 32 users costs barely more than for one.

- **Static batching** waits for a full batch and then for its longest answer.
- **Continuous batching** adds and removes requests after *every token*. All serious servers do it (vLLM, SGLang, TensorRT-LLM).

Larger batches raise total throughput and slow each user down a little. That trade is the main knob of a serving system, and the reason providers can sell non-urgent batch jobs cheaper.

## Speculative Decoding

A small draft model guesses a few tokens ahead. The large one checks them all **in a single pass**, since reading several tokens costs about the same as writing one. Keep the guesses up to the first rejection.

With the right acceptance rule the output distribution is exactly the large model's, so it is a pure speedup, typically 2 to 3 times. It works best on predictable text such as code, and helps least when the server is already busy with large batches.

## Making It Cheaper

In the order I would try:

1. Ask for less output.
2. Stable prefix first, so prompt caching works.
3. Send easy requests to a smaller model.
4. Batch whatever isn't urgent.
5. Stream the answer. Nothing gets faster, but it feels faster.
6. Fine-tune a small model for one narrow, high-volume task.

Self-hosting pays off when the GPUs stay busy. At low traffic, an API is nearly always cheaper.
