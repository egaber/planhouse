"""Write the trained network for the browser: python export.py <checkpoint> <file.onnx>

Weights are stored as half floats and turned back into floats when the model is loaded, so the file is half as large.
"""
import sys
import numpy as np
import onnx
import torch
from onnx import TensorProto, helper, numpy_helper
from model import Reader


def halve(m):
    """Half-float initialisers with a Cast in front of every use."""
    g, casts = m.graph, []
    for w in g.initializer:
        if w.data_type != TensorProto.FLOAT or np.prod(w.dims) < 64:
            continue
        a = numpy_helper.to_array(w).astype(np.float16)
        name = w.name
        w.CopyFrom(numpy_helper.from_array(a, name + '_h'))
        casts.append(helper.make_node('Cast', [name + '_h'], [name], to=TensorProto.FLOAT))
    nodes = casts + list(g.node)
    del g.node[:]
    g.node.extend(nodes)
    return m


def fold_norms(net):
    """Join every convolution with the normalisation behind it."""
    for m in net.modules():
        if isinstance(m, torch.nn.Sequential):
            for i in range(len(m) - 1):
                if isinstance(m[i], torch.nn.Conv2d) and isinstance(m[i + 1], torch.nn.BatchNorm2d):
                    m[i], m[i + 1] = torch.nn.utils.fuse_conv_bn_eval(m[i], m[i + 1]), torch.nn.Identity()
    return net


if __name__ == '__main__':
    ck, out = sys.argv[1:3]
    net = Reader().eval()
    net.load_state_dict(torch.load(ck, map_location='cpu')['ema'])
    x = torch.rand(1, 3, 320, 416)
    with torch.no_grad():
        want = net(x)
        fold_norms(net)
        torch.onnx.export(net, x, out, dynamo=False, opset_version=17, do_constant_folding=True, input_names=['sheet'], output_names=['fine', 'coarse', 'scale'],
                          dynamic_axes=dict(sheet={2: 'h', 3: 'w'}, fine={2: 'h', 3: 'w'}, coarse={2: 'h2', 3: 'w2'}, scale={2: 'h32', 3: 'w32'}))
    m = halve(onnx.load(out))
    onnx.checker.check_model(m)
    onnx.save(m, out)
    import onnxruntime as ort
    got = ort.InferenceSession(out, providers=['CPUExecutionProvider']).run(None, {'sheet': x.numpy()})
    import os
    print(out, round(os.path.getsize(out) / 1e6, 2), 'MB', 'largest difference', [round(float(np.abs(a - b.numpy()).max()), 3) for a, b in zip(got, want)])
