"""The network that reads one line of writing, and its export: python words.py <checkpoint> <file.onnx>"""
import os
import sys
import numpy as np
import torch
from torch import nn
from wordart import CHARS, HEIGHT


class Mix(nn.Module):
    def __init__(self, c, k, d=1):
        super().__init__()
        k = (k, k) if isinstance(k, int) else k
        self.f = nn.Sequential(nn.Conv2d(c, c, k, padding=(k[0] // 2, k[1] // 2 * d), dilation=(1, d), groups=c, bias=False), nn.BatchNorm2d(c),
                               nn.Conv2d(c, c * 2, 1), nn.ReLU(inplace=True), nn.Conv2d(c * 2, c, 1, bias=False), nn.BatchNorm2d(c))

    def forward(self, x):
        return x + self.f(x)


def step(a, b, stride):
    return nn.Sequential(nn.Conv2d(a, b, 3, stride, 1, bias=False), nn.BatchNorm2d(b), nn.ReLU(inplace=True))


class Words(nn.Module):
    def __init__(self, c=(24, 48, 96, 144, 192)):
        super().__init__()
        self.f = nn.Sequential(step(1, c[0], 1), step(c[0], c[1], 2), Mix(c[1], 3), step(c[1], c[2], 2), Mix(c[2], 3), Mix(c[2], 3),
                               step(c[2], c[3], (2, 1)), Mix(c[3], 3), Mix(c[3], 3), nn.Conv2d(c[3], c[4], (5, 1), bias=False), nn.BatchNorm2d(c[4]), nn.ReLU(inplace=True),
                               Mix(c[4], (1, 7)), Mix(c[4], (1, 7), 2), Mix(c[4], (1, 7), 4), Mix(c[4], (1, 5)))
        self.out = nn.Conv2d(c[4], len(CHARS) + 1, 1)

    def forward(self, x):
        """Batch × 1 × 40 × width, 0 is paper and 1 is ink. Returns batch × width/4 × letters; letter 0 is the space between."""
        return self.out(self.f(x))[:, :, 0].transpose(1, 2)


def read(out):
    best = out.argmax(2).cpu().numpy()
    return [''.join(CHARS[c - 1] for i, c in enumerate(row) if c and (i == 0 or c != row[i - 1])) for row in best]


def export():
    from export import fold_norms, halve
    import onnx
    ck, out = sys.argv[1:3]
    net = Words().eval()
    net.load_state_dict(torch.load(ck, map_location='cpu')['ema'])
    x = torch.rand(2, 1, HEIGHT, 160)
    with torch.no_grad():
        want = net(x)
        fold_norms(net)
        torch.onnx.export(net, x, out, dynamo=False, opset_version=17, input_names=['line'], output_names=['letters'], dynamic_axes=dict(line={0: 'n', 3: 'w'}, letters={0: 'n', 1: 't'}))
    m = halve(onnx.load(out))
    onnx.save(m, out)
    import onnxruntime as ort
    got = ort.InferenceSession(out, providers=['CPUExecutionProvider']).run(None, {'line': x.numpy()})[0]
    print(out, round(os.path.getsize(out) / 1e6, 2), 'MB, largest difference', float(np.abs(got - want.numpy()).max()))
    print('letters:', CHARS)


if __name__ == '__main__':
    export()
