// jugaadu: which data files load when. Boot = awaited before the first frame; eager = fetched right after it;
// lazy = fetched when a panel needs them.
export const BOOT_DATA = ["world", "cities", "nation", "lenses", "sources", "resources", "states", "hi"];
export const EAGER_DATA = ["infrastructure", "wonders"]; // the India build has no military or trade layer
export const LAZY_DATA = ["counties", "superpowers", "city_facts"];
