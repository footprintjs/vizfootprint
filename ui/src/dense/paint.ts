import { channels, type Painter } from './ink.js';
import type { DensePlot } from './plot.js';

/** Keep subpaths identical across SVG, Canvas and WebGL. Never connect across a gap. */
export function forRuns(plot: DensePlot, draw: (start: number, length: number, dots: boolean) => void) {
  plot.starts.forEach((start, i) => {
    const length = (plot.starts[i + 1] ?? plot.points.length) - start;
    draw(start, length, plot.kind === 'scatter' || length === 1);
  });
}

export function canvasPainter(canvas: HTMLCanvasElement, plot: DensePlot): Painter | undefined {
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof Path2D === 'undefined') return;
  const dots = new Path2D(), lines = new Path2D();
  forRuns(plot, (start, length, round) => {
    for (let i = start; i < start + length; i++) {
      const { x, y } = plot.points[i]!;
      if (round) {
        dots.moveTo(x + 2, y);
        dots.arc(x, y, 2, 0, 2 * Math.PI);
      } else if (i === start) lines.moveTo(x, y);
      else lines.lineTo(x, y);
    }
  });
  return {
    paint(color) {
      ctx.clearRect(0, 0, plot.width, plot.height);
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.stroke(lines);
      ctx.fill(dots);
      return true;
    },
  };
}

const vertex = `
  attribute vec2 center;
  void main() {
    gl_Position = vec4(center, 0.0, 1.0);
    gl_PointSize = 4.0;
  }`;
const fragment = `
  precision mediump float;
  uniform bool dots;
  uniform vec4 ink;
  void main() {
    if (dots && distance(gl_PointCoord, vec2(0.5)) > 0.5) discard;
    gl_FragColor = vec4(ink.rgb * ink.a, ink.a);
  }`;

/** Each mounted plot owns one program and vertex buffer. Only the ink uniform
 * changes on a theme switch. A failed draw needs a fresh fallback surface. */
export function webglPainter(canvas: HTMLCanvasElement, plot: DensePlot): Painter | undefined {
  const gl = canvas.getContext('webgl');
  if (!gl) return;
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const dispose = () => {
    gl.useProgram(null);
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
  };
  let ready = false;
  try {
    if (!program || !buffer) return;
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    const vertices = new Float32Array(plot.points.length * 2);
    plot.points.forEach(({ x, y }, i) => {
      vertices[2 * i] = 2 * x / plot.width - 1;
      vertices[2 * i + 1] = 1 - 2 * y / plot.height;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    const center = gl.getAttribLocation(program, 'center');
    gl.vertexAttribPointer(center, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(center);
    const dots = gl.getUniformLocation(program, 'dots');
    const ink = gl.getUniformLocation(program, 'ink');
    gl.viewport(0, 0, plot.width, plot.height);
    ready = true;
    return {
      paint(color) {
        const rgba = channels(canvas.ownerDocument, color);
        if (!rgba) return false;
        gl.uniform4fv(ink, rgba);
        gl.clear(gl.COLOR_BUFFER_BIT);
        forRuns(plot, (start, length, round) => {
          gl.uniform1i(dots, Number(round));
          gl.drawArrays(round ? gl.POINTS : gl.LINE_STRIP, start, length);
        });
        return gl.getError() === gl.NO_ERROR;
      },
      dispose,
    };
  } finally {
    if (!ready) dispose();
  }
}
