# Training Loop

Training is one idea repeated: **measure how wrong the model is, find which way each weight should move to be less wrong, move it a little**. Everything from a line fit to a large language model runs the same loop.

```mermaid
flowchart LR
  B[batch] --> F[forward: predict]
  F --> L[loss: how wrong?]
  L --> G[backward: gradients]
  G --> S[optimizer: nudge weights]
  S --> B
```

## By Hand

Fit $\hat{y} = wx + b$ with the squared error $L = \frac{1}{n}\sum (\hat{y} - y)^2$. The chain rule gives

$$
\frac{\partial L}{\partial w} = \frac{2}{n} \sum (\hat{y} - y)\, x, \qquad \frac{\partial L}{\partial b} = \frac{2}{n} \sum (\hat{y} - y).
$$

A gradient points uphill, so step against it:

```python
import numpy as np

rng = np.random.default_rng(0)
x = rng.uniform(-1, 1, 200)
y = 3 * x + 1 + rng.normal(0, 0.1, 200)

w, b, lr = 0.0, 0.0, 0.1
for _ in range(500):
    err = w * x + b - y
    w -= lr * 2 * (err * x).mean()
    b -= lr * 2 * err.mean()
# → [3.0, 1.0]
[round(float(w), 1), round(float(b), 1)]
```

**Backpropagation** is that same chain rule for many layers. It goes from the loss backwards, so each layer reuses the result of the one after it, and all gradients together cost only a few forward passes. [Autograd](../python/pytorch.md#autograd) does it for you.

## The Loop

```python
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)
# points in a square, labelled by whether they fall inside a circle
X = torch.rand(2000, 2) * 2 - 1
Y = (X.pow(2).sum(1) < 0.6).long()
X_train, Y_train, X_val, Y_val = X[:1600], Y[:1600], X[1600:], Y[1600:]

model = nn.Sequential(nn.Linear(2, 32), nn.ReLU(), nn.Linear(32, 2))
opt = torch.optim.AdamW(model.parameters(), lr=1e-2, weight_decay=0.01)

for epoch in range(20):
    model.train()
    for idx in torch.randperm(len(X_train)).split(64):
        loss = F.cross_entropy(model(X_train[idx]), Y_train[idx])
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()

    model.eval()
    with torch.no_grad():
        val_acc = (model(X_val).argmax(1) == Y_val).float().mean().item()

# → True
val_acc > 0.95
```

- **Batch**: a small random sample. The gradient is noisy but cheap, and many rough steps beat a few exact ones. One pass over the data is an **epoch**.
- **`clip_grad_norm_`**: shrinks an unusually large gradient, so one bad batch can't wreck the weights.
- **Validation set**: data the model never trains on, and the only number that says whether it learned or memorized. Tune on validation and touch the **test** set once, at the end.

## Loss

| Task | Loss |
| --- | --- |
| Predict a number | mean squared error, or L1 / Huber when there are outliers |
| Pick one of $C$ classes, next token | cross-entropy |
| Several yes/no labels at once | binary cross-entropy per label |
| Make similar things close | contrastive: pull matching pairs together, push the rest apart |

**Cross-entropy** is $-\log p(\text{correct class})$: 0 when the model is sure and right, and growing without limit when it is sure and wrong.

A model that knows nothing gives every class $1/C$, so the **first loss should be about $\ln C$**. For 50,000 tokens that is 10.8. Much higher means the initialization or the labels are broken.

```python
C = 50_000
# → 10.82
round(F.cross_entropy(torch.zeros(1, C), torch.tensor([7])).item(), 2)
```

## Optimizer

- **SGD**: $w \leftarrow w - \eta\, g$, usually with momentum, a running average of past gradients.
- **Adam**: also tracks each weight's typical gradient *size* and divides by it, so every weight gets a step of a sensible scale.
- **AdamW**: Adam with weight decay done properly, pulling weights slightly toward 0. The default choice.

The **learning rate** $\eta$ matters more than anything else here. Too high and the loss jumps or turns `nan`. Too low and it crawls. Common starting points for AdamW are `1e-3` for small networks, `3e-4` for transformers from scratch and `1e-5` to `5e-5` for fine-tuning a pretrained one.

**Schedule**: warm up from near 0 over the first steps, since Adam's averages are unreliable then, and decay along a cosine to the end.

## Reading the Curves

| You see | Meaning | Try |
| --- | --- | --- |
| Train and val loss both high | underfitting | bigger model, longer training, higher learning rate |
| Train falls, val rises | overfitting | more data, augmentation, weight decay, dropout, stop earlier |
| Loss is `nan` or spikes | step too large | lower learning rate, clipping, warmup |
| Loss stuck near $\ln C$ | nothing is learned | check labels, `zero_grad`, whether parameters reach the optimizer |
| Val better than train | dropout is on in training only, or val data leaked into train | check for duplicates |

> [!TIP]
>
> Before any real run, **overfit one batch**. Train on the same 8 examples until the loss is near 0. If it can't, there is a bug, and more data won't fix it.

```python
net = nn.Sequential(nn.Linear(2, 32), nn.ReLU(), nn.Linear(32, 2))
o = torch.optim.AdamW(net.parameters(), lr=1e-2)
for _ in range(1000):
    loss = F.cross_entropy(net(X[:8]), Y[:8])
    o.zero_grad()
    loss.backward()
    o.step()
# → True
loss.item() < 0.01
```

## When It Doesn't Fit

- **Gradient accumulation**: call `backward()` on $k$ small batches, dividing each loss by $k$, then step once. Same gradient as one big batch, at a fraction of the memory.
- **Mixed precision**: compute in 16-bit, keep the weights in 32-bit. Prefer `bfloat16`, which has the range of `float32`. Plain `float16` needs loss scaling.
- **Activation checkpointing**: store fewer intermediate values and recompute them on the way back. Slower, much less memory.
- **Several GPUs**: *data parallel* gives each GPU a full copy and a different batch, then averages gradients (DDP). When the model itself doesn't fit, split the weights too (FSDP, tensor or pipeline parallel).

Training needs far more memory than running the model. For each parameter, AdamW in 32-bit holds the weight, the gradient and two averages: 16 bytes. A 7B model takes 112 GB before any activations.
