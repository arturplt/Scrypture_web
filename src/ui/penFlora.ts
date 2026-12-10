/** The whole-plant pictures of the flora pack (public/assets/flora/standalone), scattered about the meadow of the pen: each is one picture standing on the ground of one grass strip, like a bird. Sizes are the pictures' own. */
export const PEN_FLORA = [
  ['reedmace', 72, 76], ['yellow_flag_iris', 57, 61], ['white_water_lily', 56, 42], ['soft_rush', 41, 44],
  ['harts_tongue', 48, 46], ['male_fern', 68, 63], ['bluebell', 42, 46], ['wood_sorrel', 34, 31],
  ['oxeye_daisy', 38, 43], ['red_clover', 35, 37], ['ribwort', 38, 40], ['meadow_buttercup', 39, 44],
  ['heather', 47, 38], ['bilberry', 46, 43], ['cotton_grass', 50, 51], ['bracken', 76, 74],
] as const;
export const floraUrl = (name: string) => `/assets/flora/standalone/${name}.png`;
