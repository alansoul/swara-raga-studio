---
title: SWARA Real AI Raga Backend
emoji: 🎵
colorFrom: yellow
colorTo: red
sdk: docker
app_port: 7860
pinned: false
license: mit
---

# SWARA Real AI Raga & Audio Intelligence Space

Runs **FFmpeg universal audio/video decoding**, **HPSS + Persistent Tanpura Drone Tonic (`Sa`)**, **YIN pitch contour**, and **`m-a-p/MERT-v1-95M` (~378 MB) + `ChitrankDixit/indian-raga-intelligence`** (MIT license) deep-learning Hindustani Raga classification on free 16 GB RAM Hugging Face Spaces.

To enable full MERT-v1-95M deep learning in your Space Settings:
- Add Space Variable `SWARA_ENABLE_MERT = true` (and Docker build arg `ENABLE_MERT=true` or use `requirements-hf.txt`).
- Optional Secret: `AUDD_API_TOKEN` for live automatic Shazam-style song recognition.
