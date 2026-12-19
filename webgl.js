// Both renderers receive the same pixel coordinates. Upload the active prefix only.
export function createField(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
  if (!gl) throw new Error('WebGL 2 unavailable')
  const program = gl.createProgram()
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, `#version 300 es
    layout(location=0) in vec2 point;
    uniform vec2 dimensions;
    uniform float size;
    uniform float intensity;
    out vec3 color;
    void main() {
      vec3 palette[4] = vec3[](vec3(96,245,220),vec3(118,150,255),vec3(255,171,118),vec3(184,135,255));
      vec2 uv = (floor(point) + size * 0.5) / dimensions;
      gl_Position = vec4(uv * vec2(2.,-2.) + vec2(-1.,1.),0.,1.);
      gl_PointSize = size;
      color = palette[gl_VertexID % 4] * intensity / 255.;
    }`)
  attach(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec3 color;
    out vec4 pixel;
    void main() { pixel = vec4(color,1.); }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.uniform2f(gl.getUniformLocation(program, 'dimensions'), canvas.width, canvas.height)
  const sizeLocation = gl.getUniformLocation(program, 'size')
  const intensityLocation = gl.getUniformLocation(program, 'intensity')
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, 100000 * 8, gl.STREAM_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.clearColor(6 / 255, 9 / 255, 22 / 255, 1)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  return (xy, count, size, intensity) => {
    if (gl.isContextLost()) throw new Error('WebGL context lost. Select Canvas 2D to continue.')
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform1f(sizeLocation, size)
    gl.uniform1f(intensityLocation, intensity)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, xy, 0, count * 2)
    gl.drawArrays(gl.POINTS, 0, count)
  }
}
