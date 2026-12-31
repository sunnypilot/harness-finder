# Harness Finder

Figure out which comma harness fits your Hyundai, Kia, or Genesis lane-keep camera connector.

**Live site:** [harness-finder.sunnypilot.ai](https://harness-finder.sunnypilot.ai)

## What it does

The openpilot wiki has ~18 harness photos and expects you to eyeball which one matches. This tool walks you through it step by step instead:

1. Remove the camera cover near the rearview mirror
2. Find the plug on the silver camera box, using photos from nine cars
3. Match the connector color
4. Match the notch pattern
5. Match the wiring layout
6. Confirm your HDA level, when the answer changes the harness

The notch, wiring and result steps show 3D plugs you can drag to turn, with fixed images when WebGL isn't available and 2D diagrams one tap away. Plugs that are often mistaken for the camera plug (mirror, rain sensor, defog sensor) are shown next to the real choices and lead back to the camera.

At the end you get a harness recommendation and a link to buy it, with a list of cars from openDBC that use the same harness and a search to check yours. If you're not sure about HDA, the result compares both layouts instead.

## Development

```bash
npm install
npm run dev       # localhost:4321
npm run build     # output in dist/
npm test          # harness resolution and vehicle data tests
npm run refresh:vehicles   # update the saved openDBC vehicle list
```

The browser test walks the whole questionnaire in Chromium. Run `npx playwright install --only-shell chromium` once, then:

```bash
npm run test:guide                # build, then test with WebGL
HF_STATIC=1 npm run test:guide    # repeat with WebGL disabled
```

## Stack

- [Astro](https://astro.build) with React islands
- [Three.js](https://threejs.org) for the 3D plugs, loaded on demand
- Tailwind CSS
- GitHub Pages

## Related

- [Which harness do I need?](https://community.sunnypilot.ai/t/which-harness-do-i-need-for-my-hyundai-kia-or-genesis-vehicle/1088) — community guide this tool is based on
- [How to flip CAN bus pairs](https://community.sunnypilot.ai/t/how-to-flip-can-bus-pairs-on-hyundai-kia-genesis-camera-harness/2276) — for harnesses that need pin swaps
- [openpilot HKG wiki](https://github.com/commaai/openpilot/wiki/Hyundai-Kia-Genesis) — full connector reference
- [Plug models](https://github.com/alanbixby/harness-finder-plugs) — Blender source for the 3D plugs and the parts they're based on

## License

MIT
