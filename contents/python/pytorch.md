# PyTorch

NumPy with two additions: tensors can live on a **GPU**, and they remember how they were computed, so PyTorch can work out **gradients**. Shapes, axes, broadcasting and indexing work as in [NumPy](./numpy.md).

```python
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)
x = torch.tensor([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]])
# `dim` is NumPy's `axis`, `keepdim` is `keepdims`
# → [5.0, 7.0, 9.0]
x.sum(dim=0)
```

## Three Things to Check

Most errors are a mismatch in one of these: `x.shape`, `x.dtype`, `x.device`.

```python
# "mps" is the GPU of a Mac
device = "cpu"
if torch.cuda.is_available():
    device = "cuda"
elif torch.backends.mps.is_available():
    device = "mps"

# floats default to float32, unlike NumPy's float64
# → torch.float32
torch.zeros(2).dtype
# → torch.float64
torch.from_numpy(np.zeros(2)).dtype
# class labels and indices must be int64 ("long")
# → torch.int64
torch.tensor([0, 2]).dtype
```

- **Device**: both operands must be on the same one. For a tensor `x = x.to(device)` returns a copy, so assign it. For a module, `model.to(device)` moves it in place.
- **Back to Python**: `.item()` for a single number, `.detach().cpu().numpy()` for an array. Both make the CPU wait for the GPU, so don't log `.item()` on every step of a hot loop.

## Changing Shapes

| Call | Does | Example, from `(2, 3, 4)` |
| --- | --- | --- |
| `x.view(a, b)` | regroup, never copies, fails if it would have to | `view(6, 4)` → `(6, 4)` |
| `x.reshape(a, b)` | same, copies when needed | `reshape(2, -1)` → `(2, 12)` |
| `x.transpose(1, 2)` | swap two axes | `(2, 4, 3)` |
| `x.permute(2, 0, 1)` | any order of axes | `(4, 2, 3)` |
| `x.unsqueeze(1)` | insert a 1, like `x[:, None]` | `(2, 1, 3, 4)` |
| `x.squeeze(1)` | remove a 1 | only if that size is 1 |
| `x.flatten(1)` | merge all axes from 1 on | `(2, 12)` |
| `x.expand(...)` | stretch a 1 without copying | |

```python
t = torch.arange(6).view(2, 3)
# a transpose only relabels the axes, so the numbers are out of reading order for view
# raises RuntimeError
t.T.view(-1)
# → [0, 3, 1, 4, 2, 5]
t.T.reshape(-1)
```

Always give `squeeze` its axis. A bare `squeeze()` also removes the batch axis when the batch happens to have one item.

### Gather

"For each row, take the column this index says." Use it to pick the probability of each correct class or token.

```python
probs = torch.tensor([[0.1, 0.9], [0.8, 0.2]])
label = torch.tensor([1, 0])
# the index needs the same number of axes: (2,) → (2, 1)
picked = probs.gather(1, label[:, None]).squeeze(1)
# → tensor([0.9000, 0.8000])
picked
```

### Masks

```python
scores = torch.zeros(3, 3)
# True above the diagonal: "the future"
mask = torch.triu(torch.ones(3, 3, dtype=torch.bool), diagonal=1)
# -inf becomes exactly 0 after a softmax
w = scores.masked_fill(mask, float("-inf")).softmax(dim=-1)
# → [[1.0, 0.0, 0.0], [0.5, 0.5, 0.0]]
w[:2]
```

## Autograd

A gradient answers: **if I nudge this number up a little, how much does the result change?** PyTorch records each operation as it runs, then walks the record backwards applying the chain rule.

```python
w = torch.tensor(3.0, requires_grad=True)
loss = (w * 2 - 10) ** 2
loss.backward()
# d/dw (2w - 10)^2 = 2 (2w - 10) * 2 = -16: raising w lowers the loss
# → tensor(-16.)
w.grad
```

Four rules follow:

- **`backward()` starts from a single number.** Take a `mean()` or `sum()` first.
- **Gradients add up** in `.grad` until you clear them. Hence `optimizer.zero_grad()` on every step.
- **Recording costs memory**: every intermediate value is kept for the backward pass. Turn it off for evaluation with `torch.no_grad()` or `torch.inference_mode()`.
- **`x.detach()`** cuts the history. Storing `loss` itself in a list keeps every step's record alive, so store `loss.item()`.

```python
w.grad = None
for _ in range(2):
    ((w * 2 - 10) ** 2).backward()
# twice the gradient, since nothing cleared it
# → tensor(-32.)
w.grad

with torch.no_grad():
    y = w * 2
# → False
y.requires_grad
```

## Modules

A module is a function with parameters. Create the layers in `__init__`, use them in `forward`, and call `model(x)`, not `model.forward(x)`.

```python
class MLP(nn.Module):
    def __init__(self, d_in, d_hidden, d_out):
        super().__init__()
        self.up = nn.Linear(d_in, d_hidden)
        self.down = nn.Linear(d_hidden, d_out)

    def forward(self, x):
        # (..., d_in) → (..., d_hidden) → (..., d_out)
        return self.down(F.relu(self.up(x)))

model = MLP(10, 32, 3)
# weights plus biases: (10 * 32 + 32) + (32 * 3 + 3)
# → 451
sum(p.numel() for p in model.parameters())

# Linear works on the last axis and leaves the rest alone
# → torch.Size([8, 5, 3])
model(torch.zeros(8, 5, 10)).shape
```

| Layer | Input → output |
| --- | --- |
| `nn.Linear(a, b)` | `(..., a)` → `(..., b)` |
| `nn.Embedding(V, d)` | int `(...)` → `(..., d)`: a table lookup |
| `nn.LayerNorm(d)` | `(..., d)` → same |
| `nn.Conv2d(c, k, 3, padding=1)` | `(B, c, H, W)` → `(B, k, H, W)` |
| `nn.Dropout(p)` | same shape, active only in training mode |

- Layers kept in a plain Python list are invisible to `parameters()` and never train. Use `nn.ModuleList`.
- `model.train()` and `model.eval()` switch dropout and batch norm. `eval()` does **not** turn off gradients.
- `nn.Linear(a, b).weight` has shape `(b, a)`.

## Cross-Entropy

The usual loss for picking one of $C$ classes, which includes picking the next token. It has two traps:

- It wants raw scores (**logits**), not probabilities. It applies the softmax itself, and doing it twice trains badly without an error.
- The class axis is **axis 1**, so `(B, T, V)` logits must be flattened first.

```python
B, T, V = 2, 5, 100
logits = torch.randn(B, T, V)
targets = torch.randint(V, (B, T))
# (B * T, V) against (B * T,)
loss = F.cross_entropy(logits.view(-1, V), targets.view(-1))
# → torch.Size([])
loss.shape
```

## Reading Shape Errors

| Message | Usual cause |
| --- | --- |
| `mat1 and mat2 shapes cannot be multiplied (8x20 and 10x32)` | the last axis (20) isn't the layer's input size (10) |
| `The size of tensor a (3) must match the size of tensor b (2) at non-singleton dimension 1` | broadcasting failed, often a missing `unsqueeze` |
| `view size is not compatible with input tensor's size and stride` | `view` after `transpose`: use `reshape` |
| `Expected all tensors to be on the same device` | a tensor created inside `forward`: use `device=x.device` |
| `expected target dtype to be Long or Byte, but got Float` | labels need `.long()` |

The bugs without a message are worse. Guard the places where shapes meet: `assert x.shape == (B, T, C), x.shape`.

## Speed

- **`torch.compile(model)`** fuses operations. The first call is slow.
- **Mixed precision**: `with torch.autocast("cuda", dtype=torch.bfloat16):` around the forward pass and the loss.
- **Data loading**: `DataLoader(ds, batch_size=64, shuffle=True, num_workers=4, pin_memory=True)`. If GPU use is low, this is the first suspect.
- **Out of memory**: smaller batch with gradient accumulation, then mixed precision, then `torch.utils.checkpoint`, which recomputes activations instead of storing them.
