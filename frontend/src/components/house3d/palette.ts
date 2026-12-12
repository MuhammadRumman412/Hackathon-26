// The site's dusk palette, as used by the 3D house viewer. Walls stay light so the sun and shade read,
// but a step down from white so the model doesn't glare on the dark page.
export const COLORS = {
  wall: "#d9d3c4",
  roof: "#b9bcb0",
  ground: "#22302b",
  glass: "#4d7398",
  dark: "#121a20", // window and door frames, tank stand
  trim: "#ece6d8", // cornice, sills, sunshades, coping: a shade lighter than the walls
  plinth: "#8f8a7c", // stone skirting and steps
  door: "#6e4b33", // wooden doors
  tank: "#2c3338", // rooftop water tank
  roofTile: "#c9bfae", // light terrace tiles laid over roof insulation
  insulation: "#dcb862",
  sun: "#e2b45a",
  compass: "#8796a0",
  floor: "#6e776d",
  path: "#4a5650",
  panel: "#1d3557", // solar panel glass
  panelFrame: "#8796a0",
} as const;
