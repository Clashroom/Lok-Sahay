"""Private stdin/stdout worker. Keep attention tensors on CUDA across decoder steps."""
import contextlib
import json
import os
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort


def load_session(path):
    options = ort.SessionOptions()
    options.log_severity_level = 3
    # Extended fusions can corrupt the FP16 encoder for this export.
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    options.intra_op_num_threads = 1
    session = ort.InferenceSession(str(path), options, providers=[
        ("CUDAExecutionProvider", {"arena_extend_strategy": "kSameAsRequested",
                                   "cudnn_conv_algo_search": "HEURISTIC"}),
    ])
    if session.get_providers()[0] != "CUDAExecutionProvider":
        raise RuntimeError("ONNX Runtime could not activate CUDA")
    session.disable_fallback()
    return session


def encode(session, samples):
    binding = session.io_binding()
    binding.bind_cpu_input("audio", samples.reshape(1, -1))
    for name in ("cross_k", "cross_v"):
        binding.bind_output(name, "cuda")
    session.run_with_iobinding(binding)
    return binding.get_outputs()


# Each step appends S rows to a (past length, layers, heads, head size) cache.
# The past and new slices are disjoint. Only the final logits return to the CPU.
ROW = (24, 8, 128)
ROW_BYTES = 24 * 8 * 128 * 4
CAPACITY = 512 + 10


def step(session, cross, cache, ids, position, scores):
    if position < 0 or position + len(ids) > CAPACITY:
        raise ValueError("Invalid decoder position")
    binding = session.io_binding()
    binding.bind_cpu_input("input_ids", np.asarray([ids], dtype=np.int64))
    binding.bind_output("logits", "cpu")
    for key, value, storage in zip(("k", "v"), cross, cache):
        binding.bind_ortvalue_input("cross_" + key, value)
        binding.bind_input("past_" + key, "cuda", 0, np.float32,
                           (position, *ROW), storage.data_ptr())
        binding.bind_output("new_" + key, "cuda", 0, np.float32,
                            (len(ids), *ROW), storage.data_ptr() + position * ROW_BYTES)
    session.run_with_iobinding(binding)
    logits = binding.get_outputs()[0].numpy().reshape(-1)
    return {"token": int(logits.argmax()), "scores": [float(logits[i]) for i in scores]}


def serve(folder, output):
    def reply(result):
        print(json.dumps(result, allow_nan=False), file=output, flush=True)

    if sys.platform == "win32":
        # cuDNN loads convolution engines and NVRTC lazily via the DLL search path.
        bins = list((Path(sys.prefix) / "Lib/site-packages/nvidia").glob("*/bin"))
        os.environ["PATH"] = os.pathsep.join([*map(str, bins), os.environ["PATH"]])
    ort.preload_dlls(directory="")
    encoder = load_session(folder / "encoder.fp16.onnx")
    decoder = load_session(folder / "decoder.fp16.onnx")
    cache = [ort.OrtValue.ortvalue_from_shape_and_type((CAPACITY, *ROW), np.float32, "cuda", 0)
             for _ in range(2)]
    cross = None
    pipe = sys.stdin.buffer
    while line := pipe.readline():
        request = json.loads(line)
        if "samples" in request:
            count = request["samples"]
            if not 0 < count <= 30 * 16000:
                raise ValueError("Invalid audio length")
            cross = encode(encoder, np.frombuffer(pipe.read(count * 4), dtype="<f4", count=count))
            reply({"encoded": True})
        elif cross is not None:
            reply(step(decoder, cross, cache, **request))
        else:
            raise ValueError("Expected audio before decoder input")


if __name__ == "__main__":
    # ORT dependency diagnostics must never mix with the response protocol.
    with contextlib.redirect_stdout(sys.stderr):
        serve(Path(sys.argv[1]), sys.__stdout__)
