# scivis: cryo-EM and fusion pages
`node build.mjs` writes dist/cryo.html and dist/fusion.html; `--serve 8895` serves them under an artifact-like CSP.
src/lux.js is the renderer (reads X3D, WebGL2, accumulates frames); *-core.js is the science with no drawing; mkdata.py rebuilds src/cryo-data.js from the user's atlas page (sha256 156fc90b957beac63ff1afb3f146f4342c881ca6a0a994bb73784d372519cedf).
wgpu/ (not committed) holds x3d_web.js and x3d_web_bg.wasm built from x3d.wgpu branch nbody-splats; without it the cosmos page builds without the wgpu engine buttons working.
