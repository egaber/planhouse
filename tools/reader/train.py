"""Train one of the two networks on pictures drawn on the fly.

    python train.py plan|words <work folder> [steps] [--resume [--restart]]

--restart begins a new round from the smoothed weights. RATE (learning rate) and WORKERS can be set in the environment.
"""
import math
import os
import sys
import time

if __name__ != '__mp_main__':
    import numpy as np
    import torch
    import torch.nn.functional as F
    from feed import Feed, sheets
    from model import FINE, Reader
    from pen import MASKS, OBJECTS, POINTS
    from wordart import CHARS, batches
    from words import Words, read


def masked(logit, target, weight):
    """Cross entropy that pays attention to thin things, plus overlap."""
    bce = F.binary_cross_entropy_with_logits(logit, target, reduction='none')
    w = 1 + target * weight.view(1, -1, 1, 1)
    p = torch.sigmoid(logit)
    hit = (p * target).sum((0, 2, 3)) * 2 + 1
    dice = 1 - hit / (p.sum((0, 2, 3)) + target.sum((0, 2, 3)) + 1)
    return (bce * w).mean((0, 2, 3)).sum() + dice.sum() * .5


def losses(out, batch):
    fine, coarse, scale = out
    masks, obj, dots, log_scale = batch
    masks = masks.float()
    n, k = len(MASKS), len(POINTS)
    a = masked(fine.float(), masks[:, :FINE], torch.tensor([2., 5., 6.], device=fine.device))
    half = F.avg_pool2d(masks, 2)
    c = coarse.float()
    b = masked(c[:, :n], half, torch.tensor([1., 3., 4., 2., 2., .2, 6., 6.], device=c.device))
    d = F.avg_pool2d(dots, 2)
    p = torch.sigmoid(c[:, n:n + k])
    heat = (((p - d) ** 2) * (1 + 60 * d)).mean((0, 2, 3)).sum() * 6
    w = torch.ones(len(OBJECTS), device=c.device) * 2.5
    w[0] = 1
    e = F.cross_entropy(c[:, n + k:], obj[:, ::2, ::2].long(), weight=w)
    here = (F.max_pool2d(torch.maximum(masks[:, 5:6], masks[:, :1]), 32) > 0).float()
    g = ((scale.float()[:, 0] - log_scale.view(-1, 1, 1)).abs() * here[:, 0]).sum() / (here.sum() + 1)
    return a + b + heat + e + g * .4, dict(fine=a, masks=b, points=heat, objects=e, scale=g)


def smooth(ema, net, k):
    with torch.no_grad():
        for a, b in zip(ema.state_dict().values(), net.state_dict().values()):
            if a.dtype.is_floating_point:
                a.lerp_(b, 1 - k)
            else:
                a.copy_(b)


def plan_step(net, _, batch):
    im, masks, obj, dots, scale = (torch.from_numpy(q).cuda(non_blocking=True) for q in batch)
    # Channels first: the separable convolutions are five times as fast that way.
    x = (im.permute(0, 3, 1, 2).float() / 255).contiguous()
    rest = [masks, obj, dots.float() / 255, scale]
    # The same picture works in every orientation.
    f = np.random.randint(8)
    if f & 1:
        x, rest = x.flip(3), [q.flip(-1) if q.dim() > 1 else q for q in rest]
    if f & 2:
        x, rest = x.flip(2), [q.flip(-2) if q.dim() > 1 else q for q in rest]
    if f & 4:
        x, rest = x.transpose(2, 3), [q.transpose(-1, -2) if q.dim() > 1 else q for q in rest]
    with torch.autocast('cuda', torch.float16):
        out = net(x)
    return losses(out, rest)


def words_step(net, ema, batch, seen=[0]):
    x, target, length = (torch.from_numpy(q) for q in batch)
    x = 1 - x.cuda(non_blocking=True)[:, None].float() / 255
    with torch.autocast('cuda', torch.float16):
        out = net(x)
    p = out.float().log_softmax(2).transpose(0, 1)
    loss = F.ctc_loss(p, target.cuda(), torch.full((x.shape[0],), p.shape[0]), length, zero_infinity=True)
    seen[0] += 1
    if seen[0] % 200 == 0:
        with torch.no_grad():
            got, at, want = read(ema(x)), 0, []
        for n in length.tolist():
            want.append(''.join(CHARS[c - 1] for c in target[at:at + n].tolist()))
            at += n
        print('whole lines right', round(float(np.mean([a == b for a, b in zip(got, want)])), 3), [(a, b) for a, b in zip(want, got) if a != b][:3], flush=True)
    return loss, dict(loss=loss)


def main():
    kind, work = sys.argv[1:3]
    steps = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3].isdigit() else 16000
    os.makedirs(work, exist_ok=True)
    make, one, build, peak = dict(plan=(sheets, plan_step, Reader, 2.5e-3), words=(batches, words_step, Words, 2e-3))[kind]
    peak = float(os.environ.get('RATE', peak))
    net, ema = build().cuda(), build().cuda().eval()
    opt = torch.optim.AdamW(net.parameters(), peak, weight_decay=.02 if kind == 'plan' else .01)
    start, file = 0, os.path.join(work, 'reader.pt' if kind == 'plan' else 'words.pt')
    if '--resume' in sys.argv and os.path.exists(file):
        d, again = torch.load(file, map_location='cuda'), '--restart' in sys.argv
        net.load_state_dict(d['ema' if again else 'net'])
        ema.load_state_dict(d['ema'])
        start = 0 if again else d['step']
    else:
        ema.load_state_dict(net.state_dict())
    rate = lambda i: min(1, (i + 1) / 500) * (.02 + .98 * .5 * (1 + math.cos(math.pi * min(1, i / steps))))
    scaler = torch.amp.GradScaler()
    t, mean = time.time(), {}
    for i, batch in enumerate(Feed(make, int(os.environ.get('WORKERS', 10)), 12), start):
        if i >= steps:
            break
        for g in opt.param_groups:
            g['lr'] = peak * rate(i)
        loss, parts = one(net, ema, batch)
        opt.zero_grad(set_to_none=True)
        scaler.scale(loss).backward()
        scaler.unscale_(opt)
        torch.nn.utils.clip_grad_norm_(net.parameters(), 2.)
        scaler.step(opt)
        scaler.update()
        smooth(ema, net, min(.999, (i + 1) / (i + 20)))
        if i % 20 == 0:
            for q, v in parts.items():
                mean[q] = mean.get(q, v.item()) * .9 + v.item() * .1
        if i % 200 == 0:
            print(i, f'{(time.time() - t) / 200:.3f}s', ' '.join(f'{q} {v:.3f}' for q, v in mean.items()), flush=True)
            t = time.time()
        if i % 1000 == 999 or i == steps - 1:
            torch.save(dict(net=net.state_dict(), ema=ema.state_dict(), step=i + 1), file + '.tmp')
            os.replace(file + '.tmp', file)
    print('done', flush=True)
    os._exit(0)


if __name__ == '__main__':
    main()
