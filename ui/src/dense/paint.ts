import { slateLight } from '../theme/presets.js';
import type { DensePlot } from './plot.js';

// One preset across backends. WebGL needs numeric channels in the shader.
export const ink = slateLight.colors.groupBlue;
const channels = [1, 3, 5].map(i => Number.parseInt(ink.slice(i, i + 2), 16) + '.0');

/** Keep subpaths identical across SVG, Canvas and WebGL. Never connect across a gap. */
export function forRuns(plot: DensePlot, draw: (start: number, length: number, dots: boolean) => void) {
  plot.starts.forEach((start, i) => {
    const length = (plot.starts[i + 1] ?? plot.points.length) - start;
    draw(start, length, plot.kind === 'scatter' || length === 1);
  });
}

export function drawCanvas(canvas: HTMLCanvasElement, plot: DensePlot): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, plot.width, plot.height);
  ctx.strokeStyle = ctx.fillStyle = ink;
  forRuns(plot, (start, length, dots) => {
    ctx.beginPath();
    for (let i = start; i < start + length; i++) {
      const { x, y } = plot.points[i]!;
      if (dots) {
        ctx.moveTo(x + 2, y);
        ctx.arc(x, y, 2, 0, 2 * Math.PI);
      } else if (i === start) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    if (dots) ctx.fill();
    else ctx.stroke();
  });
  return true;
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
  void main() {
    if (dots && distance(gl_PointCoord, vec2(0.5)) > 0.5) discard;
    gl_FragColor = vec4(${channels.join(',')}, 255.0) / 255.0;
  }`;

/** Clear stale pixels, check link and draw results, and release temporary GPU objects.
 * A false return requests a fresh surface, since a canvas cannot change context type. */
export function drawWebGL(canvas: HTMLCanvasElement, plot: DensePlot): boolean {
  const gl = canvas.getContext('webgl');
  if (!gl) return false;
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  try {
    if (!program || !buffer) return false;
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (!shader) return false;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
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
    gl.viewport(0, 0, plot.width, plot.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    forRuns(plot, (start, length, round) => {
      gl.uniform1i(dots, Number(round));
      gl.drawArrays(round ? gl.POINTS : gl.LINE_STRIP, start, length);
    });
    return gl.getError() === gl.NO_ERROR;
  } finally {
    gl.useProgram(null);
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
  }
}
