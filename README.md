# WebGL2 ETC2 texture demo

This small, dependency-free demo loads `assets/checkerboard.etc2` and uploads it with WebGL2's `compressedTexImage2D` API using `COMPRESSED_RGB8_ETC2`. The asset is an 8×8 ETC2 RGB texture made from four 4×4 blocks, so the source payload is only 32 bytes.

## Run it

A web server is required because browsers block `fetch()` for local files. With Python 3 installed:

```sh
npm start
# open http://localhost:8080
```

You can also run `python3 -m http.server 8080` directly from this directory.

ETC2 RGB8 is required by WebGL2, but the page still checks for WebGL2 and the ETC2 format and displays a readable error when the browser or GPU cannot provide them. It also reports texture-fetch, shader, upload, and WebGL context-loss failures in the status panel.
