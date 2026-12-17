# Block grid house

A two-bedroom, one-bath house in standard US 8×8×16 concrete block, drawn on the 8-inch block grid and off it. The page compares cut blocks, waste, rebar, grout, crew time and cost.

Live page: https://morganjlopes.github.io/block-grid/

This is a layout study, not a structural design.

## Files

- `sim.js`: lays every block in every wall and places the rebar.
- `test.js`: checks the grid house needs no cuts, then simulates 1,000 off-grid houses and writes `results.json`.
- `template.html`: the page. `build.js` combines it with the simulation and results into `index.html`.

## Rebuild

```bash
node test.js   # takes a few minutes
node build.js
```
