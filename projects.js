// The Projects section of the website is drawn from this file.
// Add, remove or reorder entries here; the page adjusts by itself.
//
// project:  name, text, and optionally
//           repo  - GitHub address
//           demo  - address of a live version
//           art   - "terrain", "basemap", or leave out for generated contour lines
//           note  - short status, e.g. "Beta"
// module:   name, id (as in modules.registry.yaml), text, and optionally
//           repo  - add this once the repository is public
//           note  - short status shown while there is no repo link
window.EARTHIQ_PROJECTS = {
  main: {
    name: "EarthIQ",
    text: "The platform itself. A web app, an API and spatial storage that run together on your own servers, with a setup tool that adds or removes modules as you need them.",
    repo: "https://github.com/EarthIQ/core",
  },

  projects: [
    {
      name: "3D Earth Valley and Terrain Builder",
      text: "Pick any spot on Earth and get a true-to-scale 3D scene from elevation, satellite and map data, then fly over it or walk through. It runs entirely in your browser.",
      repo: "https://github.com/EarthIQ/world3d",
      demo: "https://world3d.earthiq.org/",
      art: "terrain",
    },
    {
      name: "AI basemap designer",
      text: "Describe the map you want in plain English and an agent restyles a live MapLibre map for you. Works with a local Ollama model or any OpenAI-compatible endpoint.",
      repo: "https://github.com/EarthIQ/basemap-design",
      art: "basemap",
    },
  ],

  modules: [
    { name: "Agentic AI", id: "ai-module", note: "Not public yet" },
    { name: "Hydrology", id: "hydrology-module", note: "Not public yet" },
    { name: "Resources", id: "resources-module", note: "Not public yet" },
    { name: "Urban planning", id: "urban-planning-module", note: "Not public yet" },
  ],
};
