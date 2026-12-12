import { useEffect, useRef } from 'react'

interface LiveWaveformCanvasProps {
  getAnalyser: () => AnalyserNode | null
  accentColor?: string
  isActive?: boolean
  height?: number
  label?: string
}

export function LiveWaveformCanvas({
  getAnalyser,
  accentColor = '#C86428',
  isActive = true,
  height = 76,
  label = 'Live Audio Waveform',
}: LiveWaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    const timeData = new Float32Array(256)
    const freqData = new Uint8Array(128)
    let phase = 0

    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas.getBoundingClientRect()
      const w = Math.max(240, Math.floor(rect.width))
      const h = height
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr
        canvas.height = h * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const analyser = getAnalyser()
      let rms = 0
      if (analyser && isActive) {
        analyser.getFloatTimeDomainData(timeData)
        analyser.getByteFrequencyData(freqData)
        let sum = 0
        for (let i = 0; i < timeData.length; i++) {
          sum += timeData[i] * timeData[i]
        }
        rms = Math.sqrt(sum / timeData.length)
      }

      // Subtle center baseline
      ctx.strokeStyle = 'rgba(140, 130, 118, 0.2)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, h / 2)
      ctx.lineTo(w, h / 2)
      ctx.stroke()

      // Soft harmonic spectrum bars behind the waveform
      const barCount = 48
      const barW = w / barCount
      for (let i = 0; i < barCount; i++) {
        const val = analyser && isActive ? freqData[Math.floor((i / barCount) * 64)] / 255 : 0.04
        const barH = Math.max(2, val * (h * 0.72))
        ctx.fillStyle = accentColor
        ctx.globalAlpha = 0.08 + val * 0.22
        ctx.fillRect(i * barW + 1, (h - barH) / 2, Math.max(1.5, barW - 2), barH)
      }
      ctx.globalAlpha = 1

      // Primary Time-Domain Waveform
      ctx.beginPath()
      const hasSignal = rms > 0.0015
      phase += 0.05

      for (let i = 0; i < timeData.length; i++) {
        const x = (i / (timeData.length - 1)) * w
        const sample = hasSignal
          ? Math.max(-0.95, Math.min(0.95, timeData[i] * 2.8))
          : Math.sin(i * 0.08 + phase) * 0.035
        const y = h / 2 + sample * (h * 0.42)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }

      ctx.strokeStyle = accentColor
      ctx.lineWidth = hasSignal ? 2.4 : 1.4
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.shadowColor = accentColor
      ctx.shadowBlur = hasSignal ? 10 : 0
      ctx.stroke()
      ctx.shadowBlur = 0

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(rafId)
  }, [getAnalyser, accentColor, isActive, height])

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/60 px-3 py-2">
      <div className="flex items-center justify-between text-[10px] font-mono-tech text-[var(--ink-muted)] mb-1">
        <span>{label}</span>
        <span>60fps Spectrum + Time-Domain</span>
      </div>
      <canvas ref={canvasRef} style={{ height: `${height}px` }} className="w-full block" />
    </div>
  )
}
