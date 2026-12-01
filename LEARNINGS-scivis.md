# Learnings: cryo-EM, fusion, earth and cosmos pages from one X3D renderer (30 November to 1 December 2026)

DRAFT for loom, not submitted. Grades: C Confirmed (run here), L Likely, S Suspected.

| # | Rule | Evidence | Grade |
|---|---|---|---|
| 1 | Test any map of a sphere against an unrelated one at every rotation, and report the rank | S40RTS read without the Condon-Shortley phase was turned 180 degrees and still looked right (slow rock "under Africa", which was the Pacific). Continents: correlation 0.60 at 180 against 0.20 at 0. Fixed: rank 1 of 72; deep earthquakes +0.99 %, rank 1 of 72 | C |
| 2 | Integrate geodetic grids on the ellipsoid | polar ice on a sphere came out 0.9 % low; found because two grids with different projections disagreed | C |
| 3 | Near sources, read div B by step convergence, not by one number | 1.5e-5, 9.2e-7 at 2 cm and 1 cm: ratio 16.2 is the difference scheme, not the field | C |
| 4 | Compare energy drift at equal time and by rms, not peak swing | peak swing gave a false FAR; rms gave 0.012, 0.051, 0.202 for dt 1, 2, 4 | C |
| 5 | Measure a lattice start by displacement divergence, not by counting in cells | 1.007 against 1.197 near k = 1 | C |
| 6 | A control must be able to fail: D = a cannot be told from LCDM at a = 0.4, only today | 0.997 at 0.4; 0.668 at 1 | C |
| 7 | A map calculated from atoms cannot validate them; a diffraction map carries its own resolution | EMD-3001 Fourier cutoff 1.411 A against 1.4 A | C |
| 8 | Say how many runs a chosen run came from | folding: best of 8 seeds, 5 within 3 A | C |
| 9 | X_ITE 16.6: ShadedVolumeStyle needs lighting='true'; GaussianSplats hangs under an artifact CSP because its sort worker is on the CDN, and loads with the policy off | run both ways | C |
| 10 | Stochastic transparency plus accumulation replaces sorting for nested shells | Lux, 15 scenes | C |
| 11 | After a camera jump, drop the history or the old view ghosts in | mantle scene | C |

Not checked: Safari, Firefox, real phones, published copies, the Folding scene's replay in another browser.
