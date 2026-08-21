const canvas = document.querySelector("#texture-canvas");
const status = document.querySelector("#status");

const vertexSource = `#version 300 es
in vec2 a_position;
in vec2 a_texCoord;
out vec2 v_texCoord;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}`;

const fragmentSource = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
in vec2 v_texCoord;
out vec4 outColor;

void main() {
  outColor = texture(u_texture, v_texCoord);
}`;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "Unknown shader compilation error.";
    gl.deleteShader(shader);
    throw new Error(info);
  }

  return shader;
}

function createProgram(gl) {
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || "Unknown program link error.";
    gl.deleteProgram(program);
    throw new Error(info);
  }

  return program;
}

function createQuad(gl, program) {
  // A triangle strip covering the viewport. Texture coordinates are flipped
  // vertically so the first ETC2 block appears at the top of the canvas.
  const vertices = new Float32Array([
    -1, -1, 0, 1,
     1, -1, 1, 1,
    -1,  1, 0, 0,
     1,  1, 1, 0,
  ]);
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

  const positionLocation = gl.getAttribLocation(program, "a_position");
  const texCoordLocation = gl.getAttribLocation(program, "a_texCoord");
  gl.enableVertexAttribArray(positionLocation);
  gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(texCoordLocation);
  gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 16, 8);
  gl.bindVertexArray(null);

  return { vao, buffer };
}

async function loadEtc2Texture(gl, ext, url, width, height) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Texture request failed (${response.status} ${response.statusText}).`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  const blockWidth = Math.max(1, Math.ceil(width / 4));
  const blockHeight = Math.max(1, Math.ceil(height / 4));
  const expectedBytes = blockWidth * blockHeight * 8;
  if (bytes.byteLength !== expectedBytes) {
    throw new Error(`Invalid ETC2 asset size: expected ${expectedBytes} bytes, got ${bytes.byteLength}.`);
  }

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.compressedTexImage2D(
    gl.TEXTURE_2D,
    0,
    ext.COMPRESSED_RGB8_ETC2,
    width,
    height,
    0,
    bytes,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);

  const error = gl.getError();
  if (error !== gl.NO_ERROR) {
    gl.deleteTexture(texture);
    throw new Error(`ETC2 texture upload failed with WebGL error 0x${error.toString(16)}.`);
  }

  return texture;
}

function resizeCanvas(gl) {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const displayWidth = Math.floor(canvas.clientWidth * pixelRatio);
  const displayHeight = Math.floor(canvas.clientHeight * pixelRatio);
  if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
    canvas.width = displayWidth;
    canvas.height = displayHeight;
  }
  gl.viewport(0, 0, canvas.width, canvas.height);
}

async function start() {
  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) {
    setStatus("WebGL2 is unavailable. Try a current browser with hardware acceleration enabled.", true);
    return;
  }
  const ext = gl.getExtension('WEBGL_compressed_texture_etc');

  if (ext) {
    console.log('ETC2/EAC compressed textures supported');
    console.log(ext.COMPRESSED_RGB8_ETC2);
    console.log(ext.COMPRESSED_RGBA8_ETC2_EAC);
    console.log(ext.COMPRESSED_SRGB8_ETC2);
    // ...etc, see full list below
  } else {
    console.log('ETC2 not supported (or extension not exposed) on this context');
  }

  if (typeof ext.COMPRESSED_RGB8_ETC2 !== "number") {
    setStatus("This WebGL2 implementation does not expose the ETC2 RGB8 format.", true);
    return;
  }

  try {
    const program = createProgram(gl);
    const quad = createQuad(gl, program);
    const texture = await loadEtc2Texture(gl, ext, "./assets/checkerboard.etc2", 8, 8);
    const textureLocation = gl.getUniformLocation(program, "u_texture");

    function render() {
      resizeCanvas(gl);
      gl.clearColor(0.03, 0.04, 0.06, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(quad.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(textureLocation, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    }

    window.addEventListener("resize", render);
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      setStatus("WebGL context lost. Reload the page to restart the demo.", true);
    });
    render();
    setStatus("Loaded 8×8 ETC2 RGB8 texture (32 compressed bytes) and rendered it successfully.");
  } catch (error) {
    console.error(error);
    setStatus(`Unable to load the ETC2 demo: ${error.message}`, true);
  }
}

start();
