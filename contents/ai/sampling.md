# Tokens & Sampling

A language model does one thing: given a list of **tokens**, it gives a probability for every possible next token. Text goes in through a tokenizer and comes out through a sampler, and many "model" oddities belong to one of those two.

## Tokens

Characters make sequences too long, and whole words make the vocabulary endless. **Subword** tokens sit in between: common words are one token, rare ones split into pieces.

**Byte-Pair Encoding (BPE)** builds them by repeatedly merging the most frequent adjacent pair:

```python
from collections import Counter
from itertools import pairwise

def merge(ids, pair, new):
    out, i = [], 0
    while i < len(ids):
        if tuple(ids[i : i + 2]) == pair:
            out.append(new)
            i += 2
        else:
            out.append(ids[i])
            i += 1
    return out

def train_bpe(text, n_merges):
    # start from raw bytes, so any text can be encoded
    ids = list(text.encode())
    merges = {}
    for new in range(256, 256 + n_merges):
        pairs = Counter(pairwise(ids))
        if not pairs:
            break
        pair = pairs.most_common(1)[0][0]
        merges[pair] = new
        ids = merge(ids, pair, new)
    return merges

def encode(text, merges):
    ids = list(text.encode())
    # replay the merges in the order they were learned
    for pair, new in merges.items():
        ids = merge(ids, pair, new)
    return ids

def decode(ids, merges):
    vocab = {i: bytes([i]) for i in range(256)}
    for (a, b), new in merges.items():
        vocab[new] = vocab[a] + vocab[b]
    return b"".join(vocab[i] for i in ids).decode(errors="replace")

merges = train_bpe("low lower lowest slow slower", 4)
# 28 bytes became 13 tokens
# → 13
len(encode("low lower lowest slow slower", merges))
# → 'slowest'
decode(encode("slowest", merges), merges)
```

What follows from it:

- **A token is about 4 characters of English**, or ¾ of a word. Other languages, code and numbers often take more, so the same text costs more. Count with the model's own tokenizer.
- **The model can't see letters.** "How many r's in strawberry?" is hard because the word arrives as a few opaque ids. Long arithmetic suffers for the same reason.
- **Spaces belong to tokens.** `" the"` and `"the"` are different ids, so a prompt ending in a space can hurt completion models.
- **Special tokens** mark the start, the end and chat turns. They must come from the model's chat template. Never let user text turn into one.

## Sampling

The model returns one raw score per vocabulary entry, the **logits** $z$. Softmax turns them into probabilities, and **temperature** $\tau$ rescales them first:

$$
p_i = \frac{e^{z_i / \tau}}{\sum_j e^{z_j / \tau}}
$$

- $\tau < 1$ sharpens: the favourite gets even more. $\tau \to 0$ is **greedy**, always the top token.
- $\tau = 1$ is what the model learned.
- $\tau > 1$ flattens: more variety, more nonsense.

There are thousands of unlikely tokens, and together they add up to a real chance of picking a bad one. So cut the tail before drawing:

- **Top-k**: keep the $k$ most likely.
- **Top-p** (nucleus): keep the smallest set whose probabilities add up to at least $p$. It adapts: few options when the model is sure, many when it isn't.
- **Min-p**: keep tokens with at least a fraction of the top token's probability.

```python
import torch

def filter_probs(logits, temperature=1.0, top_k=None, top_p=1.0):
    # logits: (V,)
    if temperature == 0:
        return torch.nn.functional.one_hot(logits.argmax(), len(logits)).float()
    probs = (logits / temperature).softmax(-1)
    p, idx = probs.sort(descending=True)
    # drop a token if the ones before it already reach top_p, so the first always stays
    drop = p.cumsum(-1) - p >= top_p
    if top_k is not None:
        drop[top_k:] = True
    p[drop] = 0
    out = torch.zeros_like(probs).scatter(0, idx, p)
    return out / out.sum()

def sample(logits, **kw):
    return torch.multinomial(filter_probs(logits, **kw), 1).item()

logits = torch.tensor([0.5, 0.3, 0.15, 0.05]).log()
fmt = lambda p: [round(v, 2) for v in p.tolist()]
# → [0.68, 0.25, 0.06, 0.01]
fmt(filter_probs(logits, temperature=0.5))
# → [0.62, 0.38, 0.0, 0.0]
fmt(filter_probs(logits, top_k=2))
# 0.5 + 0.3 is not yet 0.9, so the third stays as well
# → [0.53, 0.32, 0.16, 0.0]
fmt(filter_probs(logits, top_p=0.9))
```

| Task | Setting |
| --- | --- |
| Extraction, classification, code | temperature 0 to 0.3 |
| Chat | the provider's default |
| Brainstorming, several different drafts | 0.8 to 1.0 |

Change temperature **or** top-p, not both. Some newer models, reasoning ones above all, fix these settings and reject changes.

> [!CAUTION]
>
> Temperature 0 is **not** a guarantee of identical output. Floating-point sums on a GPU depend on the order and on what else is in the batch, and one flipped tie changes everything after it. It also doesn't make answers *correct*, just less varied.

## Constrained Output

To force valid JSON, set the logits of every token the grammar forbids to $-\infty$ before sampling. That is what "structured output" or "JSON schema" modes do, on the server.

```python
def constrain(logits, allowed):
    mask = torch.full_like(logits, float("-inf"))
    mask[allowed] = 0
    return logits + mask

# only tokens 2 and 3 are legal here
# → [0.0, 0.0, 0.75, 0.25]
fmt(filter_probs(constrain(logits, [2, 3])))
```

This guarantees the *shape* and not the content. If the reasoning has to come first, put a field for it before the answer: tokens are written left to right, and the answer can only use what precedes it.

## Log-Probabilities

Multiplying many probabilities underflows, so sum logs instead. **Perplexity** is the exponential of the average loss per token: "as unsure as if choosing between this many tokens". Lower is better, and it compares only models with the same tokenizer.

```python
token_probs = torch.tensor([0.5, 0.25, 0.125])
# → 4.0
round(torch.exp(-token_probs.log().mean()).item(), 3)
```

## Context Window

The most tokens a model can handle at once, prompt and output together. The model has **no memory between calls**: a chat resends the whole history each time, so the total tokens processed over a conversation grow quadratically with its length.

A long window isn't used evenly. Facts in the middle of a very long prompt are recalled less reliably than those at the start or the end. Send what is relevant, not everything that fits.
