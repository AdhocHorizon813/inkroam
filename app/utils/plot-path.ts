type Point = { x: number; y: number }

// The independent variable here is the sample index, including fractional
// indices for refinement. Both Cartesian and parametric plots use this viewport.
export const plotWidth = 480

export function plotPath(pointAt: (index: number) => Point, height: number) {
  const path: string[] = []
  let connected = false
  let budget = plotWidth * 3

  function segment(a: Point, b: Point, index: number, step: number, depth: number) {
    const dx = b.x - a.x
    const dy = b.y - a.y
    if (!Number.isFinite(dx) || !Number.isFinite(dy)
      || Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > plotWidth
      || Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > height) {
      connected = false
      return
    }

    // A steep line may cross the entire viewport between two samples.
    // Subdivide bends and jumps, and break the path at unresolved poles.
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
      if (budget <= 0) { connected = false; return }
      budget--
      const half = step / 2
      const mid = pointAt(index + half)
      const error = Math.max(Math.abs(mid.x - a.x - dx / 2), Math.abs(mid.y - a.y - dy / 2))
      if (!Number.isFinite(error)) { connected = false; return }
      if (error > .75) {
        if (depth >= 6) { connected = false; return }
        segment(a, mid, index, half, depth + 1)
        segment(mid, b, index + half, half, depth + 1)
        return
      }
    }

    // Clip the line parametrically so off-screen samples don't stretch the SVG.
    let start = 0
    let end = 1
    if (dx !== 0) {
      start = Math.max(start, ((dx > 0 ? 0 : plotWidth) - a.x) / dx)
      end = Math.min(end, ((dx > 0 ? plotWidth : 0) - a.x) / dx)
    }
    if (dy !== 0) {
      start = Math.max(start, ((dy > 0 ? 0 : height) - a.y) / dy)
      end = Math.min(end, ((dy > 0 ? height : 0) - a.y) / dy)
    }
    if (start >= end) { connected = false; return }
    if (!connected || start > 0) {
      path.push('M' + (a.x + start * dx).toFixed(2) + ' ' + (a.y + start * dy).toFixed(2))
    }
    path.push('L' + (a.x + end * dx).toFixed(2) + ' ' + (a.y + end * dy).toFixed(2))
    connected = end === 1
  }

  let previous = pointAt(0)
  for (let i = 1; i <= plotWidth; i++) {
    const next = pointAt(i)
    segment(previous, next, i - 1, 1, 0)
    previous = next
  }
  return path.join('')
}
