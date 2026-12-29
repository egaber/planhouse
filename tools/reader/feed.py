"""Random sheets in batches, made in other processes. Runs without torch, which would cost a gigabyte in each of them."""
import multiprocessing
import time
import numpy as np


def sheets(seed, batch=20, count=10):
    import cv2
    from plans import compose
    from wear import bend, tiles, turn
    cv2.setNumThreads(1)
    r = np.random.default_rng((seed, int(time.time())))
    some = []
    while True:
        try:
            s = compose(r)
            turn(s, r)
            bend(s, r)
            some += tiles(s, r, count)
        except Exception as e:
            print('skipped a sheet:', repr(e)[:200], flush=True)
        while len(some) >= batch * 4:
            # Tiles of several sheets in every batch.
            order = r.permutation(len(some))
            part, some = [some[i] for i in order[:batch]], [some[i] for i in order[batch:]]
            im, masks, obj, dots, scale = zip(*part)
            yield np.stack(im), np.stack(masks), np.stack(obj), (np.stack(dots) * 255).astype(np.uint8), np.array(scale, np.float32)


def _run(make, seed, q):
    for item in make(seed):
        q.put(item)


class Feed:
    def __init__(self, make, workers, depth):
        c = multiprocessing.get_context('spawn')
        self.q = c.Queue(depth)
        self.all = [c.Process(target=_run, args=(make, int(time.time()) % 100000 * 100 + i, self.q), daemon=True) for i in range(workers)]
        for p in self.all:
            p.start()

    def __iter__(self):
        while True:
            yield self.q.get()
