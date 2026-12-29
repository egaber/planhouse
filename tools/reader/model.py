"""The plan reader: a small U-shaped network of separable convolutions.

In: a sheet at roughly 56 pixels to the metre, RGB 0..1, any size divisible by 32.
Out: `fine` (wall, window, door) at full size, `coarse` (all masks, points, objects) at half size,
and `scale`, the network's own guess of log2(pixels per metre / 56), at 1/32.
"""
import torch
from torch import nn
import torch.nn.functional as F
from pen import MASKS, OBJECTS, POINTS

FINE = 3
COARSE = len(MASKS) + len(POINTS) + len(OBJECTS)


class Block(nn.Module):
    def __init__(self, c, k=5, dilation=1, grow=2):
        super().__init__()
        self.body = nn.Sequential(
            nn.Conv2d(c, c, k, padding=k // 2 * dilation, dilation=dilation, groups=c, bias=False), nn.BatchNorm2d(c),
            nn.Conv2d(c, c * grow, 1), nn.ReLU(inplace=True), nn.Conv2d(c * grow, c, 1, bias=False), nn.BatchNorm2d(c))

    def forward(self, x):
        return x + self.body(x)


class Down(nn.Sequential):
    def __init__(self, a, b):
        super().__init__(nn.Conv2d(a, a, 4, 2, 1, groups=a, bias=False), nn.BatchNorm2d(a), nn.Conv2d(a, b, 1), nn.ReLU(inplace=True))


class Context(nn.Module):
    """Tells every place what kind of drawing the whole tile is."""

    def __init__(self, c):
        super().__init__()
        self.a, self.b = nn.Conv2d(c, c // 4, 1), nn.Conv2d(c // 4, c, 1)

    def forward(self, x):
        return x * torch.sigmoid(self.b(F.relu(self.a(x.mean((2, 3), keepdim=True)))))


class Reader(nn.Module):
    def __init__(self, widths=(24, 48, 96, 160, 224), depths=(1, 2, 3, 4, 3)):
        super().__init__()
        c = widths
        self.stem = nn.Sequential(nn.Conv2d(3, c[0], 5, 2, 2, bias=False), nn.BatchNorm2d(c[0]), nn.ReLU(inplace=True))
        self.enc, self.down = nn.ModuleList(), nn.ModuleList()
        for i, d in enumerate(depths):
            self.enc.append(nn.Sequential(*[Block(c[i], 5, 1 + (i >= 3 and j % 2)) for j in range(d)]))
            if i < len(depths) - 1:
                self.down.append(Down(c[i], c[i + 1]))
        self.context = Context(c[-1])
        self.side, self.dec = nn.ModuleList(), nn.ModuleList()
        for i in range(len(c) - 2, -1, -1):
            self.side.append(nn.Conv2d(c[i + 1], c[i], 1))
            self.dec.append(Block(c[i], 5))
        self.coarse = nn.Conv2d(c[0], COARSE, 1)
        self.fine = nn.Sequential(nn.Conv2d(c[0], 32, 3, padding=1), nn.ReLU(inplace=True), nn.Conv2d(32, FINE * 4, 1), nn.PixelShuffle(2))
        self.scale = nn.Conv2d(c[-1], 1, 1)

    def forward(self, x):
        x = self.stem(x * 2 - 1)
        keep = []
        for i, enc in enumerate(self.enc):
            x = enc(x)
            keep.append(x)
            if i < len(self.down):
                x = self.down[i](x)
        x = self.context(x)
        scale = self.scale(x)
        for i, (side, dec) in enumerate(zip(self.side, self.dec)):
            x = dec(F.interpolate(side(x), scale_factor=2, mode='nearest') + keep[-2 - i])
        return self.fine(x), self.coarse(x), scale


if __name__ == '__main__':
    m = Reader()
    print('parameters', sum(p.numel() for p in m.parameters()))
    for t in m(torch.zeros(1, 3, 512, 512)):
        print(tuple(t.shape))
