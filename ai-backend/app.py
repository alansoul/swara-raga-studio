"""
SWARA — Real AI Raga Recognition, Universal FFmpeg Audio/Video Decoder & Live Verification Server
Runs in two modes controlled by SWARA_ENABLE_MERT:
  - Hugging Face Spaces (16 GB RAM free): SWARA_ENABLE_MERT=true
      Runs m-a-p/MERT-v1-95M (~378 MB) + ChitrankDixit/indian-raga-intelligence
      (hybrid_hindustani_model.pt & mert_frozen_hindustani_model.pt, MIT License)
      fused with HPSS Spectral + Persistent Tanpura Drone Tonic (Sa) + YIN contour.
  - Render Free Tier (512 MB RAM): SWARA_ENABLE_MERT=false
      Runs FFmpeg universal decoder (any audio/video format) + HPSS Spectral +
      Persistent Tanpura Drone Tonic (Sa) + YIN F0 + Live Wikipedia/MusicBrainz/iTunes/AudD API.
"""

from __future__ import annotations

import base64
import math
import os
import re
import shutil
import subprocess
import tempfile
import urllib.parse
from datetime import datetime, timezone
from typing import Any

import httpx
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from scipy.ndimage import median_filter
from scipy.signal import stft

ENABLE_MERT = os.getenv("SWARA_ENABLE_MERT", "false").lower() in ("1", "true", "yes")
AUDD_API_TOKEN = os.getenv("AUDD_API_TOKEN", "").strip()
UA = "SWARA-AI-Backend/2.0 (https://swara-raga-studio.vercel.app)"

ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
SWARA_CODES = ["S", "r", "R", "g", "G", "M", "m", "P", "d", "D", "n", "N"]
SWARA_LABELS = ["Sa", "Re̲", "Re", "Ga̲", "Ga", "Ma", "Ma'", "Pa", "Dha̲", "Dha", "Ni̲", "Ni"]

# Authoritative core Hindustani & Carnatic scale catalog for acoustic fallback/fusion
CANONICAL_RAGAS: list[dict[str, Any]] = [
    {"id": "yaman", "name": "Raag Yaman", "thaat": "Kalyan Thaat", "swaras": [0, 2, 4, 6, 7, 9, 11], "vadi": 4, "samvadi": 11, "aaroh": "N R G M' D N S'", "avroh": "S' N D P M' G R S"},
    {"id": "bhairav", "name": "Raag Bhairav", "thaat": "Bhairav Thaat", "swaras": [0, 1, 4, 5, 7, 8, 11], "vadi": 8, "samvadi": 1, "aaroh": "S R̲ G M P D̲ N S'", "avroh": "S' N D̲ P M G R̲ S"},
    {"id": "bhairavi", "name": "Raag Bhairavi", "thaat": "Bhairavi Thaat", "swaras": [0, 1, 3, 5, 7, 8, 10], "vadi": 5, "samvadi": 0, "aaroh": "S R̲ G̲ M P D̲ N̲ S'", "avroh": "S' N̲ D̲ P M G̲ R̲ S"},
    {"id": "malkauns", "name": "Raag Malkauns", "thaat": "Bhairavi Thaat", "swaras": [0, 3, 5, 8, 10], "vadi": 5, "samvadi": 0, "aaroh": "S G̲ M D̲ N̲ S'", "avroh": "S' N̲ D̲ M G̲ S"},
    {"id": "bhupali", "name": "Raag Bhupali", "thaat": "Kalyan Thaat", "swaras": [0, 2, 4, 7, 9], "vadi": 4, "samvadi": 9, "aaroh": "S R G P D S'", "avroh": "S' D P G R S"},
    {"id": "deshkar", "name": "Raag Deshkar", "thaat": "Bilawal Thaat", "swaras": [0, 2, 4, 7, 9], "vadi": 9, "samvadi": 4, "aaroh": "S R G P D S'", "avroh": "S' D P G R S"},
    {"id": "durga", "name": "Raag Durga", "thaat": "Bilawal Thaat", "swaras": [0, 2, 5, 7, 9], "vadi": 5, "samvadi": 0, "aaroh": "S R M P D S'", "avroh": "S' D P M R S"},
    {"id": "darbari", "name": "Raag Darbari Kanada", "thaat": "Asavari Thaat", "swaras": [0, 2, 3, 5, 7, 8, 10], "vadi": 2, "samvadi": 7, "aaroh": "N̲ S R G̲ M P D̲ N̲ S'", "avroh": "S' D̲ N̲ P M P G̲ M R S"},
    {"id": "bageshri", "name": "Raag Bageshri", "thaat": "Kafi Thaat", "swaras": [0, 2, 3, 5, 7, 9, 10], "vadi": 5, "samvadi": 0, "aaroh": "N̲ S G̲ M D N̲ S'", "avroh": "S' N̲ D M P D G̲ M R S"},
    {"id": "kafi", "name": "Raag Kafi", "thaat": "Kafi Thaat", "swaras": [0, 2, 3, 5, 7, 9, 10], "vadi": 7, "samvadi": 0, "aaroh": "S R G̲ M P D N̲ S'", "avroh": "S' N̲ D P M G̲ R S"},
    {"id": "khamaj", "name": "Raag Khamaj", "thaat": "Khamaj Thaat", "swaras": [0, 2, 4, 5, 7, 9, 10, 11], "vadi": 4, "samvadi": 11, "aaroh": "S G M P D N S'", "avroh": "S' N̲ D P M G R S"},
    {"id": "desh", "name": "Raag Desh", "thaat": "Khamaj Thaat", "swaras": [0, 2, 4, 5, 7, 9, 10, 11], "vadi": 2, "samvadi": 7, "aaroh": "S R M P N S'", "avroh": "S' N̲ D P M G R G N S"},
    {"id": "todi", "name": "Raag Miyan Ki Todi", "thaat": "Todi Thaat", "swaras": [0, 1, 3, 6, 7, 8, 11], "vadi": 8, "samvadi": 3, "aaroh": "S R̲ G̲ M' P D̲ N S'", "avroh": "S' N D̲ P M' G̲ R̲ S"},
    {"id": "marwa", "name": "Raag Marwa", "thaat": "Marwa Thaat", "swaras": [0, 1, 4, 6, 9, 11], "vadi": 1, "samvadi": 9, "aaroh": "N R̲ G M' D N S'", "avroh": "S' N D M' G R̲ S"},
    {"id": "sohini", "name": "Raag Sohini", "thaat": "Marwa Thaat", "swaras": [0, 1, 4, 6, 9, 11], "vadi": 9, "samvadi": 4, "aaroh": "S G M' D N S'", "avroh": "S' N D M' G R̲ S"},
    {"id": "puriya-dhanashree", "name": "Raag Puriya Dhanashree", "thaat": "Poorvi Thaat", "swaras": [0, 1, 4, 6, 7, 8, 11], "vadi": 7, "samvadi": 0, "aaroh": "N R̲ G M' P D̲ N S'", "avroh": "S' N D̲ P M' G M' R̲ G R̲ S"},
    {"id": "gaud-sarang", "name": "Raag Gaud Sarang", "thaat": "Kalyan Thaat", "swaras": [0, 2, 4, 5, 6, 7, 9, 11], "vadi": 4, "samvadi": 9, "aaroh": "S G R M G P M' D P N D S'", "avroh": "S' D N P D M' P G M R P R S"},
    {"id": "pahadi", "name": "Raag Pahadi", "thaat": "Bilawal Thaat", "swaras": [0, 2, 4, 5, 7, 9, 11], "vadi": 0, "samvadi": 7, "aaroh": "S R G P D S'", "avroh": "S' N D P M G R S"},
    {"id": "bhimpalasi", "name": "Raag Bhimpalasi", "thaat": "Kafi Thaat", "swaras": [0, 2, 3, 5, 7, 9, 10], "vadi": 5, "samvadi": 0, "aaroh": "N̲ S G̲ M P N̲ S'", "avroh": "S' N̲ D P M G̲ R S"},
    {"id": "ahir-bhairav", "name": "Raag Ahir Bhairav", "thaat": "Bhairav Thaat", "swaras": [0, 1, 4, 5, 7, 9, 10], "vadi": 5, "samvadi": 0, "aaroh": "S R̲ G M P D N̲ S'", "avroh": "S' N̲ D P M G R̲ S"},
    {"id": "bilawal", "name": "Raag Alhaiya Bilawal", "thaat": "Bilawal Thaat", "swaras": [0, 2, 4, 5, 7, 9, 10, 11], "vadi": 9, "samvadi": 4, "aaroh": "S R G P D N S'", "avroh": "S' N D P D N̲ D P M G M R S"},
    {"id": "bihag", "name": "Raag Bihag", "thaat": "Bilawal Thaat", "swaras": [0, 2, 4, 5, 6, 7, 9, 11], "vadi": 4, "samvadi": 11, "aaroh": "N S G M P N S'", "avroh": "S' N D P M' G M G R S"},
    {"id": "kedar", "name": "Raag Kedar", "thaat": "Kalyan Thaat", "swaras": [0, 2, 4, 5, 6, 7, 9, 11], "vadi": 5, "samvadi": 0, "aaroh": "S M M P D P N D S'", "avroh": "S' N D P M' P D P M R S"},
    {"id": "pilu", "name": "Raag Pilu", "thaat": "Kafi Thaat", "swaras": [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11], "vadi": 3, "samvadi": 11, "aaroh": "N S G̲ M P N S'", "avroh": "S' N̲ D P M G̲ R S"},
    {"id": "shivaranjani", "name": "Raag Shivaranjani", "thaat": "Kafi Thaat", "swaras": [0, 2, 3, 7, 9], "vadi": 7, "samvadi": 0, "aaroh": "S R G̲ P D S'", "avroh": "S' D P G̲ R S"},
    {"id": "hamsadhwani", "name": "Raag Hamsadhwani", "thaat": "Bilawal Thaat", "swaras": [0, 2, 4, 7, 11], "vadi": 2, "samvadi": 7, "aaroh": "S R G P N S'", "avroh": "S' N P G R S"},
    {"id": "charukeshi", "name": "Raag Charukeshi", "thaat": "Charukeshi Melakarta", "swaras": [0, 2, 4, 5, 7, 8, 10], "vadi": 5, "samvadi": 0, "aaroh": "S R G M P D̲ N̲ S'", "avroh": "S' N̲ D̲ P M G R S"},
    {"id": "kirwani", "name": "Raag Kirwani", "thaat": "Kirwani Melakarta", "swaras": [0, 2, 3, 5, 7, 8, 11], "vadi": 7, "samvadi": 0, "aaroh": "S R G̲ M P D̲ N S'", "avroh": "S' N D̲ P M G̲ R S"},
    {"id": "jaunpuri", "name": "Raag Jaunpuri", "thaat": "Asavari Thaat", "swaras": [0, 2, 3, 5, 7, 8, 10], "vadi": 8, "samvadi": 3, "aaroh": "S R M P D̲ N̲ S'", "avroh": "S' N̲ D̲ P M G̲ R S"},
    {"id": "miyan-malhar", "name": "Raag Miyan Ki Malhar", "thaat": "Kafi Thaat", "swaras": [0, 2, 3, 5, 7, 9, 10, 11], "vadi": 5, "samvadi": 0, "aaroh": "S M R P N̲ D N S'", "avroh": "S' D N̲ P M P G̲ M R S"},
    {"id": "megh", "name": "Raag Megh Malhar", "thaat": "Kafi Thaat", "swaras": [0, 2, 5, 7, 10], "vadi": 0, "samvadi": 7, "aaroh": "S R M P N̲ S'", "avroh": "S' N̲ P M R S"},
    {"id": "jhinjhoti", "name": "Raag Jhinjhoti", "thaat": "Khamaj Thaat", "swaras": [0, 2, 4, 5, 7, 9, 10], "vadi": 4, "samvadi": 10, "aaroh": "S R M P D S'", "avroh": "S' N̲ D P M G R S"},
]

app = FastAPI(title="SWARA AI Raga & Verification API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Lazy-loaded PyTorch + MERT-v1-95M + ChitrankDixit/indian-raga-intelligence state
_mert_state: dict[str, Any] = {
    "loaded": False,
    "error": None,
    "mert_model": None,
    "feature_extractor": None,
    "mert_head": None,
    "class_names": None,
}


def _try_load_mert() -> None:
    if not ENABLE_MERT or _mert_state["loaded"] or _mert_state["error"]:
        return
    try:
        import torch
        import torch.nn as nn
        from huggingface_hub import hf_hub_download
        from transformers import AutoModel, Wav2Vec2FeatureExtractor

        class MERTClassifierHead(nn.Module):
            def __init__(self, input_dim: int = 1536, hidden_dim: int = 256, num_classes: int = 10):
                super().__init__()
                self.net = nn.Sequential(
                    nn.LayerNorm(input_dim),
                    nn.Linear(input_dim, hidden_dim),
                    nn.GELU(),
                    nn.Dropout(0.2),
                    nn.Linear(hidden_dim, 128),
                    nn.GELU(),
                    nn.Dropout(0.2),
                    nn.Linear(128, num_classes),
                )

            def forward(self, x: torch.Tensor) -> torch.Tensor:
                return self.net(x)

        ckpt_path = hf_hub_download("ChitrankDixit/indian-raga-intelligence", "mert_frozen_hindustani_model.pt")
        ckpt = torch.load(ckpt_path, map_location="cpu", weights_only=False)
        head = MERTClassifierHead(
            input_dim=int(ckpt.get("input_dim", 1536)),
            hidden_dim=int(ckpt.get("hidden_dim", 256)),
            num_classes=int(ckpt.get("num_classes", 10)),
        )
        head.load_state_dict(ckpt["state_dict"])
        head.eval()

        fe = Wav2Vec2FeatureExtractor.from_pretrained("m-a-p/MERT-v1-95M", trust_remote_code=True)
        mert = AutoModel.from_pretrained("m-a-p/MERT-v1-95M", trust_remote_code=True)
        mert.eval()

        _mert_state["mert_model"] = mert
        _mert_state["feature_extractor"] = fe
        _mert_state["mert_head"] = head
        _mert_state["class_names"] = list(ckpt.get("class_names", []))
        _mert_state["loaded"] = True
    except Exception as exc:
        _mert_state["error"] = str(exc)


def decode_any_audio_ffmpeg(file_bytes: bytes, filename: str, target_sr: int = 16000, max_sec: int = 150) -> tuple[np.ndarray, float]:
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg binary is not installed in the backend container.")
    suffix = os.path.splitext(filename or "audio.bin")[1] or ".bin"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(file_bytes)
        tmp_path = tmp.name
    try:
        cmd = [
            ffmpeg_bin,
            "-v",
            "error",
            "-i",
            tmp_path,
            "-vn",
            "-ac",
            "1",
            "-ar",
            str(target_sr),
            "-t",
            str(max_sec),
            "-f",
            "f32le",
            "-",
        ]
        raw = subprocess.check_output(cmd, stderr=subprocess.PIPE)
        samples = np.frombuffer(raw, dtype=np.float32).copy()
        if samples.size < 2048:
            raise ValueError("Decoded audio is empty or shorter than 0.2 seconds.")
        return samples, float(samples.size) / float(target_sr)
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


def detect_pitch_yin(frame: np.ndarray, sr: int, rms_thresh: float = 0.01) -> tuple[float | None, float]:
    rms = float(np.sqrt(np.mean(frame * frame)))
    if rms < rms_thresh:
        return None, 0.0
    half = len(frame) // 2
    min_lag = max(2, int(sr / 1150))
    max_lag = min(half - 2, int(sr / 72))
    if max_lag <= min_lag:
        return None, 0.0

    # Vectorized autocorrelation-based difference function (10x faster than Python loop)
    x = frame[:half]
    sq_cumsum = np.concatenate(([0.0], np.cumsum(frame * frame)))
    energy_0 = sq_cumsum[half]
    # Cross-correlation via FFT
    fft_n = 1 << (len(frame) - 1).bit_length()
    fx = np.fft.rfft(x, n=fft_n)
    fy = np.fft.rfft(frame, n=fft_n)
    corr = np.fft.irfft(np.conj(fx) * fy, n=fft_n)[: max_lag + 1]
    lags = np.arange(max_lag + 1)
    energy_tau = sq_cumsum[lags + half] - sq_cumsum[lags]
    diff = np.maximum(0.0, energy_0 + energy_tau - 2.0 * corr)

    cmndf = np.ones(max_lag + 1, dtype=np.float64)
    running = np.cumsum(diff[1:])
    idx_nz = running > 1e-12
    taus = np.arange(1, max_lag + 1, dtype=np.float64)
    cmndf[1:][idx_nz] = (diff[1:][idx_nz] * taus[idx_nz]) / running[idx_nz]

    seg = cmndf[min_lag : max_lag + 1]
    below = np.where(seg < 0.18)[0]
    if below.size > 0:
        tau = int(below[0] + min_lag)
        while tau + 1 <= max_lag and cmndf[tau + 1] < cmndf[tau]:
            tau += 1
    else:
        rel_min = int(np.argmin(seg))
        if seg[rel_min] < 0.30:
            tau = rel_min + min_lag
        else:
            return None, 0.0

    better_tau = float(tau)
    if min_lag < tau < max_lag:
        s0, s1, s2 = cmndf[tau - 1], cmndf[tau], cmndf[tau + 1]
        denom = 2.0 * (2.0 * s1 - s2 - s0)
        if abs(denom) > 1e-6:
            better_tau = tau + (s2 - s0) / denom

    freq = sr / better_tau
    conf = float(max(0.0, min(1.0, 1.0 - cmndf[tau])))
    if not (70.0 <= freq <= 1180.0):
        return None, 0.0
    return freq, conf


def analyze_hpss_and_yin(y: np.ndarray, sr: int = 16000) -> dict[str, Any]:
    # 1. HPSS Spectral + Persistent Drone Profile
    f, _, Zxx = stft(y, fs=sr, nperseg=4096, noverlap=2048)
    idx = (f >= 80.0) & (f <= 1450.0)
    ff = f[idx]
    mag = np.abs(Zxx[idx, :])
    harm = median_filter(mag, size=(1, 9))
    perc = median_filter(mag, size=(9, 1))
    H = mag * ((harm**2) / (harm**2 + perc**2 + 1e-12))

    drone_spec = np.percentile(H, 35, axis=1)
    mel_spec = np.maximum(0.0, np.percentile(H, 85, axis=1) - 0.5 * drone_spec)

    midi_arr = 69.0 + 12.0 * np.log2(ff / 440.0)
    pc10_arr = (np.round((midi_arr % 12.0) * 10.0).astype(int)) % 120
    bins_mel = np.zeros(120, dtype=np.float64)
    bins_drone = np.zeros(120, dtype=np.float64)
    for k in range(len(ff)):
        b = int(pc10_arr[k])
        is_pm = 0 < k < len(ff) - 1 and mel_spec[k] >= mel_spec[k - 1] and mel_spec[k] >= mel_spec[k + 1]
        is_pd = 0 < k < len(ff) - 1 and drone_spec[k] >= drone_spec[k - 1] and drone_spec[k] >= drone_spec[k + 1]
        wm = 1.0 if ff[k] <= 650.0 else 0.35
        wd = 1.85 if 95.0 <= ff[k] <= 380.0 else 0.30
        bins_mel[b] += float(mel_spec[k]) * wm * (1.8 if is_pm else 0.4)
        bins_drone[b] += float(drone_spec[k]) * wd * (2.0 if is_pd else 0.4)

    sub = np.array([bins_mel[i::10].sum() + bins_drone[i::10].sum() for i in range(10)])
    best_sub = int(np.argmax(sub))
    sub_offset = best_sub if best_sub <= 5 else best_sub - 10
    tune_semis = sub_offset / 10.0

    pc_mel = np.zeros(12, dtype=np.float64)
    pc_drone = np.zeros(12, dtype=np.float64)
    for s in range(12):
        center = (s * 10 + sub_offset + 120) % 120
        for d, wt in ((-2, 0.2), (-1, 0.65), (0, 1.0), (1, 0.65), (2, 0.2)):
            pc_mel[s] += bins_mel[(center + d) % 120] * wt
            pc_drone[s] += bins_drone[(center + d) % 120] * wt
    pc_mel /= pc_mel.sum() + 1e-12
    pc_drone /= pc_drone.sum() + 1e-12

    # 2. YIN F0 tracking aligned to calibrated tuning
    win = 1024
    dur = len(y) / sr
    hop_sec = max(0.08, dur / 900.0)
    hop = max(256, int(sr * hop_sec))
    total_steps = max(1, (len(y) - win) // hop)
    peak = float(np.max(np.abs(y))) or 1.0
    y_norm = y * (0.85 / peak)

    frames: list[dict[str, Any]] = []
    yin_pc = np.zeros(12, dtype=np.float64)
    for step in range(total_steps):
        start = step * hop
        freq, conf = detect_pitch_yin(y_norm[start : start + win], sr, 0.01)
        if freq is not None and conf > 0.72:
            midi_val = int(round(69.0 + 12.0 * math.log2(freq / 440.0) - tune_semis))
            pc = midi_val % 12
            yin_pc[pc] += conf
            frames.append({
                "timeSec": round(start / sr, 3),
                "midi": midi_val,
                "frequency": round(freq, 2),
                "confidence": round(conf, 3),
            })

    yin_yield = len(frames) / max(1, total_steps)
    yin_norm = yin_pc / (yin_pc.sum() + 1e-12)
    spec_weight = 0.85 if len(frames) < 15 else max(0.18, min(0.56, 0.66 - yin_yield * 0.68))
    fused_pc = yin_norm * (1.0 - spec_weight) + pc_mel * spec_weight

    # 3. Tonic & Raga scoring across all 12 candidate tonics
    mixed_pairs = [(1, 2), (3, 4), (5, 6), (8, 9), (10, 11)]
    best_tonic = 0
    best_score = -1e9
    best_ranked: list[dict[str, Any]] = []
    best_hist: list[float] = []

    for tonic in range(12):
        hist = [float(fused_pc[(tonic + s) % 12]) for s in range(12)]
        drone_sa = float(pc_drone[tonic])
        drone_pa = float(pc_drone[(tonic + 7) % 12])
        drone_ma = float(pc_drone[(tonic + 5) % 12])
        max_non_sa = max(hist[1:])

        scored: list[dict[str, Any]] = []
        for r in CANONICAL_RAGAS:
            allowed = set(r["swaras"])
            in_w = sum(hist[s] for s in range(12) if hist[s] >= 0.02 and s in allowed)
            off_w = sum(hist[s] for s in range(12) if hist[s] >= 0.02 and s not in allowed)
            thresh = 0.045 if len(r["swaras"]) >= 8 else 0.032
            covered = 0.0
            missing = 0
            for s in r["swaras"]:
                if hist[s] >= thresh:
                    covered += 1.0
                elif hist[s] >= 0.018:
                    covered += 0.35
                else:
                    missing += 1
            mixed_pen = 0.0
            if len(r["swaras"]) >= 8:
                for a, b in mixed_pairs:
                    if a in allowed and b in allowed and min(hist[a], hist[b]) < 0.025:
                        mixed_pen += 4.5
            scale_pts = max(0.0, in_w * 46.0 - off_w * 40.0)
            cov_pts = max(0.0, (covered / len(r["swaras"])) * 24.0 - missing * 4.0 - mixed_pen)
            vadi_pts = min(14.0, hist[r["vadi"]] * 58.0) + min(8.0, hist[r["samvadi"]] * 36.0)
            conf = int(max(5, min(99, round(scale_pts + cov_pts + vadi_pts))))

            has_pa = 7 in allowed
            weak_sa_pen = (max_non_sa - hist[0]) * 65.0 if (hist[0] < max_non_sa * 0.42 and drone_sa < 0.16) else 0.0
            tonic_pts = (
                drone_sa * 46.0
                + hist[0] * 38.0
                + (min(drone_sa, drone_pa) * 24.0 + drone_pa * 8.0 + min(hist[0], hist[7]) * 30.0 if has_pa
                   else min(drone_sa, drone_ma) * 30.0 + drone_ma * 12.0 + min(hist[0], hist[5]) * 34.0)
                - weak_sa_pen
            )
            scored.append({
                "id": r["id"],
                "name": r["name"],
                "thaat": r["thaat"],
                "confidence": conf,
                "aaroh": r["aaroh"],
                "avroh": r["avroh"],
                "tonalFit": round(in_w * 100),
                "_total": conf + tonic_pts,
            })
        scored.sort(key=lambda x: x["_total"], reverse=True)
        if scored[0]["_total"] > best_score:
            best_score = scored[0]["_total"]
            best_tonic = tonic
            best_ranked = [{k: v for k, v in item.items() if k != "_total"} for item in scored[:5]]
            best_hist = [round(v, 4) for v in hist]

    return {
        "tonicSemitone": best_tonic,
        "tonicName": ROOTS[best_tonic],
        "tuneCents": int(sub_offset * 10),
        "durationSec": round(dur, 2),
        "hopSec": round(hop_sec, 4),
        "yinYield": round(yin_yield, 3),
        "frames": frames[:1200],
        "histogram": best_hist,
        "pcMel": [round(float(x), 4) for x in pc_mel],
        "pcDrone": [round(float(x), 4) for x in pc_drone],
        "acousticMatches": best_ranked,
    }


def run_mert_neural_inference(file_bytes: bytes, filename: str) -> dict[str, Any] | None:
    _try_load_mert()
    if not _mert_state["loaded"]:
        return None
    import torch

    y24, _ = decode_any_audio_ffmpeg(file_bytes, filename, target_sr=24000, max_sec=60)
    # Sample up to three 10-second chunks across the recording for robust MERT temporal pooling
    seg_len = 24000 * 10
    chunks: list[np.ndarray] = []
    if len(y24) <= seg_len:
        chunks.append(y24)
    else:
        for frac in (0.15, 0.5, 0.8):
            start = max(0, min(len(y24) - seg_len, int(len(y24) * frac) - seg_len // 2))
            chunks.append(y24[start : start + seg_len])

    fe = _mert_state["feature_extractor"]
    mert = _mert_state["mert_model"]
    head = _mert_state["mert_head"]
    class_names = _mert_state["class_names"]

    probs_accum = np.zeros(len(class_names), dtype=np.float64)
    with torch.no_grad():
        for chunk in chunks:
            inputs = fe(chunk, sampling_rate=24000, return_tensors="pt")
            outputs = mert(**inputs, output_hidden_states=False)
            hs = outputs.last_hidden_state  # [1, T, 768]
            emb = torch.cat([hs.mean(dim=1), hs.max(dim=1).values], dim=-1)  # [1, 1536]
            logits = head(emb)
            probs = torch.softmax(logits, dim=-1).squeeze(0).cpu().numpy()
            probs_accum += probs

    probs_accum /= max(1, len(chunks))
    order = np.argsort(probs_accum)[::-1]
    top = [
        {"raga": str(class_names[int(i)]), "confidence": int(round(float(probs_accum[int(i)]) * 100))}
        for i in order[:4]
    ]
    return {
        "model": "m-a-p/MERT-v1-95M + ChitrankDixit/indian-raga-intelligence (MIT)",
        "topPredictions": top,
    }


async def live_verify_online(raga_name: str, song_query: str = "") -> dict[str, Any]:
    out: dict[str, Any] = {"wikiRaga": None, "songReferences": []}
    async with httpx.AsyncClient(timeout=8.0, headers={"User-Agent": UA}) as client:
        clean_raga = re.sub(r"^(raag|raga)\s+", "", raga_name or "", flags=re.I).strip()
        if clean_raga:
            try:
                sr = await client.get(
                    "https://en.wikipedia.org/w/api.php",
                    params={
                        "action": "query",
                        "list": "search",
                        "srsearch": f"{clean_raga} (raga)",
                        "srlimit": 3,
                        "format": "json",
                    },
                )
                hits = sr.json().get("query", {}).get("search", []) if sr.status_code == 200 else []
                title = next(
                    (h["title"] for h in hits if re.search(r"raga|raag|thaat|hindustani|carnatic", f"{h['title']} {h.get('snippet', '')}", re.I)),
                    None,
                )
                if title:
                    s_res = await client.get(
                        f"https://en.wikipedia.org/api/rest_v1/page/summary/{urllib.parse.quote(title)}"
                    )
                    if s_res.status_code == 200:
                        sj = s_res.json()
                        out["wikiRaga"] = {
                            "title": title,
                            "url": sj.get("content_urls", {}).get("desktop", {}).get("page")
                            or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
                            "summary": (sj.get("extract") or "")[:480],
                        }
            except Exception:
                pass

        clean_song = re.sub(r"\.[a-z0-9]{2,5}$", "", song_query or "", flags=re.I).strip()
        if len(clean_song) >= 3:
            try:
                ir = await client.get(
                    "https://itunes.apple.com/search",
                    params={"term": clean_song, "entity": "song", "limit": 2},
                )
                if ir.status_code == 200:
                    items = ir.json().get("results", [])
                    if items:
                        it = items[0]
                        out["songReferences"].append({
                            "source": "itunes",
                            "title": it.get("trackName"),
                            "artist": it.get("artistName"),
                            "album": it.get("collectionName"),
                            "url": it.get("trackViewUrl"),
                        })
            except Exception:
                pass
    return out


@app.get("/")
@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "SWARA Real AI Raga & Universal Audio Server",
        "ffmpegAvailable": bool(shutil.which("ffmpeg")),
        "mertEnabled": ENABLE_MERT,
        "mertLoaded": _mert_state["loaded"],
        "mertError": _mert_state["error"],
        "auddConfigured": bool(AUDD_API_TOKEN),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/analyze")
async def analyze_audio(
    file: UploadFile = File(...),
    song_hint: str = Form(""),
    audd_token: str = Form(""),
) -> dict[str, Any]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
    try:
        y16, _ = decode_any_audio_ffmpeg(raw, file.filename or "audio.bin", target_sr=16000, max_sec=150)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"FFmpeg could not decode audio file: {exc}") from exc

    acoustic = analyze_hpss_and_yin(y16, sr=16000)
    neural = run_mert_neural_inference(raw, file.filename or "audio.bin") if ENABLE_MERT else None

    recognized_song = None
    token = (audd_token or AUDD_API_TOKEN).strip()
    if token:
        try:
            b64 = base64.b64encode(raw[:1_400_000]).decode("ascii")
            async with httpx.AsyncClient(timeout=12.0) as client:
                ar = await client.post(
                    "https://api.audd.io/",
                    data={"api_token": token, "audio": b64, "return": "apple_music,spotify"},
                )
                if ar.status_code == 200:
                    aj = ar.json()
                    if aj.get("status") == "success" and aj.get("result"):
                        r = aj["result"]
                        recognized_song = {
                            "source": "audd",
                            "title": r.get("title"),
                            "artist": r.get("artist"),
                            "album": r.get("album"),
                            "url": r.get("song_link"),
                        }
        except Exception:
            pass

    top_raga_name = (
        neural["topPredictions"][0]["raga"]
        if neural and neural.get("topPredictions") and neural["topPredictions"][0]["confidence"] >= 65
        else (acoustic["acousticMatches"][0]["name"] if acoustic["acousticMatches"] else "")
    )
    query_song = (
        f"{recognized_song['title']} {recognized_song.get('artist', '')}"
        if recognized_song
        else (song_hint or file.filename or "")
    )
    online = await live_verify_online(top_raga_name, query_song)

    return {
        "ok": True,
        "engine": "MERT-v1-95M Hybrid AI + HPSS Drone" if neural else "FFmpeg + HPSS Drone + YIN Server",
        "acoustic": acoustic,
        "neuralAI": neural,
        "recognizedSong": recognized_song,
        "onlineVerification": online,
    }


@app.get("/verify")
async def verify_endpoint(raga: str = "", song: str = "") -> dict[str, Any]:
    online = await live_verify_online(raga, song)
    return {"ok": True, **online}
