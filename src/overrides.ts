import type { MediaType } from "./types.js";

export interface TitleOverride {
  imdbId: string;
  type: MediaType;
  name: string;
  year?: string;
}

/** Verified IMDb IDs for BuilderTaste titles that search APIs rank poorly. */
export const BUILDER_OVERRIDES: Record<string, TitleOverride> = {
  Rise: { imdbId: "tt11242162", type: "movie", name: "Rise", year: "2022" },
  Connections: { imdbId: "tt0078588", type: "series", name: "Connections", year: "1978" },
  Stick: { imdbId: "tt31710249", type: "series", name: "Stick", year: "2025" },
  "Monarch: Legacy of Monsters": {
    imdbId: "tt17220216",
    type: "series",
    name: "Monarch: Legacy of Monsters",
    year: "2023",
  },
  "War of the Worlds": { imdbId: "tt9686194", type: "series", name: "War of the Worlds", year: "2019" },
  "Deadly Games": { imdbId: "tt0096741", type: "movie", name: "Deadly Games", year: "1989" },
  "The Office": { imdbId: "tt0386676", type: "series", name: "The Office", year: "2005" },
  "The Office (UK)": { imdbId: "tt0290978", type: "series", name: "The Office", year: "2001" },
  Dune: { imdbId: "tt1160419", type: "movie", name: "Dune", year: "2021" },
  "Dune: Part Two": { imdbId: "tt15239678", type: "movie", name: "Dune: Part Two", year: "2024" },
  F1: { imdbId: "tt16311594", type: "movie", name: "F1: The Movie", year: "2025" },
  "Formula 1: Drive to Survive": {
    imdbId: "tt8289930",
    type: "series",
    name: "Formula 1: Drive to Survive",
    year: "2019",
  },
  "Break Point": { imdbId: "tt17048442", type: "series", name: "Break Point", year: "2023" },
  Yellowstone: { imdbId: "tt4236770", type: "series", name: "Yellowstone", year: "2018" },
  "Sentimental Value": { imdbId: "tt27714581", type: "movie", name: "Sentimental Value", year: "2025" },
  "Teenage Mutant Ninja Turtles: Mutant Mayhem": {
    imdbId: "tt8589698",
    type: "movie",
    name: "Teenage Mutant Ninja Turtles: Mutant Mayhem",
    year: "2023",
  },
  "Ask the StoryBots": { imdbId: "tt5846856", type: "series", name: "Ask the StoryBots", year: "2016" },
  "Old Enough!": { imdbId: "tt1289730", type: "series", name: "Old Enough!", year: "1990" },
  "Women in Blue": { imdbId: "tt20516590", type: "series", name: "Women in Blue", year: "2024" },
  "Story of Yanxi Palace": {
    imdbId: "tt8865016",
    type: "series",
    name: "Story of Yanxi Palace",
    year: "2018",
  },
  "The American Revolution": {
    imdbId: "tt35328184",
    type: "series",
    name: "The American Revolution",
    year: "2025",
  },
  "The Vietnam War": { imdbId: "tt1877514", type: "series", name: "The Vietnam War", year: "2017" },
  "Will & Harper": { imdbId: "tt30321133", type: "movie", name: "Will & Harper", year: "2024" },
  "I'll Push You": { imdbId: "tt6093162", type: "movie", name: "I'll Push You", year: "2017" },
  "100 Foot Wave": { imdbId: "tt14126234", type: "series", name: "100 Foot Wave", year: "2021" },
  "The Last Dance": { imdbId: "tt8420184", type: "series", name: "The Last Dance", year: "2020" },
  "Full Swing": { imdbId: "tt17050700", type: "series", name: "Full Swing", year: "2023" },
  Shōgun: { imdbId: "tt2788316", type: "series", name: "Shōgun", year: "2024" },
  "X-Men '97": { imdbId: "tt16026746", type: "series", name: "X-Men '97", year: "2024" },
  "Bo Burnham: Inside": { imdbId: "tt14544192", type: "movie", name: "Bo Burnham: Inside", year: "2021" },
  Mo: { imdbId: "tt15875168", type: "series", name: "Mo", year: "2022" },
  "Roald Dahl's Matilda the Musical": {
    imdbId: "tt3447590",
    type: "movie",
    name: "Matilda: The Musical",
    year: "2022",
  },
  "Star Wars": { imdbId: "tt0076759", type: "movie", name: "Star Wars: Episode IV - A New Hope", year: "1977" },
  "The Wandering Earth 2": {
    imdbId: "tt13539646",
    type: "movie",
    name: "The Wandering Earth II",
    year: "2023",
  },
};
