# Harness Finder

Figure out which comma harness fits your Hyundai, Kia, or Genesis lane-keep camera connector.

**Live site:** [harness-finder.sunnypilot.ai](https://harness-finder.sunnypilot.ai)

## What it does

The openpilot wiki has ~18 harness photos and expects you to eyeball which one matches. This tool walks you through it step by step instead:

1. Remove the camera cover near the rearview mirror
2. Unplug the connector
3. Match the connector color
4. Match the notch pattern
5. Match the wiring layout
6. Confirm your HDA level

At the end you get a harness recommendation and a link to buy it.

## Development

```bash
npm install
npm run dev       # localhost:4321
npm run build     # output in dist/
npm test          # harness resolution tests
```

## Stack

- [Astro](https://astro.build) with React islands
- Tailwind CSS
- GitHub Pages

## Related

- [Which harness do I need?](https://community.sunnypilot.ai/t/which-harness-do-i-need-for-my-hyundai-kia-or-genesis-vehicle/1088) — community guide this tool is based on
- [How to flip CAN bus pairs](https://community.sunnypilot.ai/t/how-to-flip-can-bus-pairs-on-hyundai-kia-genesis-camera-harness/2276) — for harnesses that need pin swaps
- [openpilot HKG wiki](https://github.com/commaai/openpilot/wiki/Hyundai-Kia-Genesis) — full connector reference

## License

MIT
