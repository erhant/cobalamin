# Attention & Transformers

A transformer turns a list of tokens into a list of vectors, then repeatedly lets the vectors **look at each other** (attention) and **think on their own** (MLP). At the end, each vector predicts the next token.

Letters used in the shapes: `B` batch, `T` tokens, `C` channels (vector size), `H` heads, `V` vocabulary size.

## Attention

In "the cat sat because **it** was tired", the vector for *it* needs information from *cat*. Each token makes three vectors:

- **Query**: what am I looking for?
- **Key**: what do I have to offer?
- **Value**: what do I hand over if picked?

Compare my query with every key, turn the scores into weights that sum to 1, and take the weighted average of the values:

$$
\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{QK^\top}{\sqrt{d_k}}\right) V
$$

It works like a dictionary lookup that returns a blend of all entries, weighted by how well each key matches.

```python
import math

import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)

def attention(q, k, v, causal=True):
    # q, k, v: (..., T, d)
    T, d = q.shape[-2:]
    # (..., T, d) @ (..., d, T) = (..., T, T): row i scores token i against every token
    scores = q @ k.transpose(-2, -1) / math.sqrt(d)
    if causal:
        # True above the diagonal
        future = torch.ones(T, T, dtype=torch.bool, device=q.device).triu(1)
        scores = scores.masked_fill(future, float("-inf"))
    # each row sums to 1
    weights = scores.softmax(dim=-1)
    # (..., T, T) @ (..., T, d) = (..., T, d)
    return weights @ v

q, k, v = torch.randn(3, 2, 5, 16).unbind(0)
# the built-in gives the same, with faster kernels
builtin = F.scaled_dot_product_attention(q, k, v, is_causal=True)
# → True
torch.allclose(attention(q, k, v), builtin, atol=1e-6)
```

- **Why $\sqrt{d_k}$?** A dot product of $d_k$ random terms has a spread of about $\sqrt{d_k}$. Undivided, one score would dominate, the softmax would put everything on one token, and its gradient would vanish.
- **Why the mask?** The model is trained to predict the next token at every position at once, so position $i$ must not see $i + 1$. Models like BERT that only *read* text skip the mask.
- **Cost**: the $T \times T$ scores make it $O(T^2 C)$ in time. This is why long contexts are expensive.

## Multiple Heads

One head produces one average. Several smaller heads can look for different things at once, such as the previous word, the subject or a matching bracket. Split `C` into `H` pieces, attend in each, glue them back.

It is all [reshape and transpose](../python/numpy.md#reshape-vs-transpose):

```python
class SelfAttention(nn.Module):
    def __init__(self, C, H):
        super().__init__()
        assert C % H == 0
        self.H = H
        # one layer makes q, k and v together
        self.qkv = nn.Linear(C, 3 * C, bias=False)
        self.out = nn.Linear(C, C, bias=False)

    def forward(self, x):
        B, T, C = x.shape
        # (B, T, 3C) → three of (B, T, C)
        q, k, v = self.qkv(x).split(C, dim=-1)
        # (B, T, C) → (B, T, H, C/H) → (B, H, T, C/H), so heads act like a batch axis
        q, k, v = (t.view(B, T, self.H, C // self.H).transpose(1, 2) for t in (q, k, v))
        y = attention(q, k, v)
        # (B, H, T, C/H) → (B, T, H, C/H) → (B, T, C)
        y = y.transpose(1, 2).reshape(B, T, C)
        return self.out(y)

# → torch.Size([2, 7, 64])
SelfAttention(64, 4)(torch.randn(2, 7, 64)).shape
```

## The Block

```python
class Block(nn.Module):
    def __init__(self, C, H):
        super().__init__()
        self.ln1, self.ln2 = nn.LayerNorm(C), nn.LayerNorm(C)
        self.attn = SelfAttention(C, H)
        self.mlp = nn.Sequential(nn.Linear(C, 4 * C), nn.GELU(), nn.Linear(4 * C, C))

    def forward(self, x):
        # tokens talk to each other
        x = x + self.attn(self.ln1(x))
        # each token on its own
        return x + self.mlp(self.ln2(x))
```

- **Residual** (`x + ...`): each layer adds a correction instead of replacing the vector, so gradients have a direct path back through dozens of layers.
- **LayerNorm** keeps the numbers at a steady scale. Putting it *before* each part trains more stably than after.
- **MLP**: widen, bend, narrow. It holds about two thirds of a block's weights here, and much of what the model knows seems to be stored there.

## The Whole Model

Attention is an average, so on its own it can't tell "dog bites man" from "man bites dog" (without a mask, shuffled input gives shuffled output). **Position** has to be added. Here it is a learned vector per position.

```python
class GPT(nn.Module):
    def __init__(self, V, C=64, H=4, layers=2, max_T=64):
        super().__init__()
        self.tok = nn.Embedding(V, C)
        self.pos = nn.Embedding(max_T, C)
        self.blocks = nn.Sequential(*[Block(C, H) for _ in range(layers)])
        self.ln = nn.LayerNorm(C)
        self.head = nn.Linear(C, V, bias=False)

    def forward(self, ids):
        # ids: (B, T) → x: (B, T, C)
        x = self.tok(ids) + self.pos(torch.arange(ids.shape[1], device=ids.device))
        # → (B, T, V): a score for every possible next token, at every position
        return self.head(self.ln(self.blocks(x)))
```

Training text is its own label: the target is the input shifted by one.

```python
text = "to be or not to be, that is the question. " * 20
chars = sorted(set(text))
data = torch.tensor([chars.index(c) for c in text])

model = GPT(len(chars))
opt = torch.optim.AdamW(model.parameters(), lr=3e-3)
for _ in range(150):
    i = torch.randint(len(data) - 33, (16,))
    batch = torch.stack([data[j : j + 33] for j in i])
    # predict tokens 1..32 from tokens 0..31
    logits = model(batch[:, :-1])
    loss = F.cross_entropy(logits.flatten(0, 1), batch[:, 1:].flatten())
    opt.zero_grad()
    loss.backward()
    opt.step()

ids = data[:6][None]
for _ in range(12):
    with torch.no_grad():
        # only the last position predicts something new
        nxt = model(ids[:, -64:])[:, -1].argmax(-1, keepdim=True)
    ids = torch.cat([ids, nxt], dim=1)
# → 'to be or not to be'
"".join(chars[t] for t in ids[0])
```

Always taking the most likely token is one option of several, see [Tokens & Sampling](./sampling.md).

## What Modern Models Change

The skeleton is still this one. The usual replacements:

| Part | Above | Common now | Why |
| --- | --- | --- | --- |
| Position | learned vectors | **RoPE**: rotate queries and keys by an angle that depends on position | scores depend on the *distance* between tokens, and it extends to longer contexts |
| Attention | every head has its own keys and values | **GQA**: groups of heads share them | smaller [KV cache](./inference.md#kv-cache) |
| Norm | LayerNorm | **RMSNorm** | cheaper, works as well |
| MLP | GELU | **SwiGLU**: one half gates the other | better at the same size |
| MLP | one | **Mixture of Experts**: many, each token uses a few | more knowledge for the same compute per token |

Three families, by who may look at whom:

- **Decoder-only** (GPT, Llama): masked, generates text.
- **Encoder-only** (BERT): unmasked, for classification and embeddings (one vector per text, for search).
- **Encoder-decoder** (T5, the original transformer): the decoder also attends to the encoded input. Translation, speech.
