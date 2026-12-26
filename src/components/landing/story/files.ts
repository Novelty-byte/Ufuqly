import type { Lamps, StoryFiles } from "./stage";
import lamps from "./files/lamps.json";

/** Everything the film fetches. Each address changes with its file, so a browser may keep them for good. */
export const files: StoryFiles = {
  him: new URL("./files/him.bin.gz", import.meta.url).href,
  room: new URL("./files/room.bin.gz", import.meta.url).href,
  hall: new URL("./files/hall.bin.gz", import.meta.url).href,
  apron: new URL("./files/apron.bin.gz", import.meta.url).href,
  clouds: new URL("./files/clouds.bin.gz", import.meta.url).href,
  plane: new URL("./files/plane.bin.gz", import.meta.url).href,
  paint: new URL("./files/plane.webp", import.meta.url).href,
  "room-lamp": new URL("./files/room-lamp.webp", import.meta.url).href,
  "room-morning": new URL("./files/room-morning.webp", import.meta.url).href,
  "room-night": new URL("./files/room-night.webp", import.meta.url).href,
  "room-screen": new URL("./files/room-screen.webp", import.meta.url).href,
  "room-sun": new URL("./files/room-sun.webp", import.meta.url).href,
  "hall-sky": new URL("./files/hall-sky.webp", import.meta.url).href,
  "hall-sun": new URL("./files/hall-sun.webp", import.meta.url).href,
  "apron-sky": new URL("./files/apron-sky.webp", import.meta.url).href,
  "apron-sun": new URL("./files/apron-sun.webp", import.meta.url).href,
  "clouds-sky": new URL("./files/clouds-sky.webp", import.meta.url).href,
  "clouds-sun": new URL("./files/clouds-sun.webp", import.meta.url).href,
};
export const STORY_LAMPS = lamps as unknown as Lamps;
