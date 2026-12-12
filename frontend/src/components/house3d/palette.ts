// The site's dusk palette, as used by the 3D house viewer. Walls stay light so the sun and shade read,
// but a step down from white so the model doesn't glare on the dark page.
export const COLORS = {
  wall: "#d9d3c4",
  roof: "#b9bcb0",
  ground: "#22302b",
  glass: "#4d7398",
  dark: "#121a20", // overhang, parapet, door, window frames
  insulation: "#dcb862",
  sun: "#e2b45a",
  compass: "#8796a0",
  floor: "#6e776d",
  path: "#4a5650",
  panel: "#1d3557", // solar panel glass
  panelFrame: "#8796a0",
} as const;
