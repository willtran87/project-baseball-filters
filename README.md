# Minor League Major Filtration

A pixel-art management simulation where you play as the Filtration Manager of a minor-league baseball stadium. Monitor air quality, water systems, HVAC, and drainage to keep fans happy, pass inspections, and grow Ridgemont Stadium into a championship venue.

**Play in your browser:** [https://willtran87.github.io/project-baseball-filters/](https://willtran87.github.io/project-baseball-filters/)

![Minor League Major Filtration title screen with Casey "Pipes" Peralta mission briefing and Ridgemont Stadium backdrop](docs/screenshots/title.png)

| Stadium Overview | Concourse Zone |
| :---: | :---: |
| ![Minor League Major Filtration Field Overview showing the full pixel-art stadium cross-section, scoreboard, weather forecast, and HUD](docs/screenshots/stadium.png) | ![Minor League Major Filtration Concourse zone showing concessions, fans, restrooms, and filtration vent slots](docs/screenshots/concourse.png) |
| *Field Overview: full stadium cross-section, weather forecast, and system health* | *Concourse zone: fan walkways, concessions, and filtration vent slots* |

## Gameplay

- **4 Filtration Domains**: Air, Water, HVAC, and Drainage — each with independent health systems (plus stadium Electrical Grid and Pest Control monitoring)
- **6 Stadium Zones**: Raptors Field, The Concourse, Mechanical Room, The Tunnels, Luxury Suites, and The Press Box
- **Staff Management**: Hire, assign, and specialize crew members across domains
- **Sponsor Contracts**: Reputation-gated deals with quality requirements and breach penalties
- **Story Progression**: 6-chapter narrative with rival stadiums, media coverage, and milestone unlocks
- **Dynamic Events**: Weather, inspections, equipment failures, and crowd surges test your preparedness

## Tech Stack

- Vanilla JavaScript (ES modules)
- HTML5 Canvas (pixel-art rendering)
- No build step required

## Getting Started

Play online at [https://willtran87.github.io/project-baseball-filters/](https://willtran87.github.io/project-baseball-filters/), or run locally:

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

## Controls

| Key | Action |
|-----|--------|
| **S** | Shop |
| **F** | Crew |
| **J** | Journal |
| **N** | News |
| **C** | Deals |
| **G** | Systems |
| **Tab** | Switch Zone |
| **Space** | Pause |
| **1-3** | Game Speed |
| **M** | Mute |
| **Esc** | Menu |

## Project Structure

```
src/
├── engine/       # Game loop, state management, event bus, save/load
├── systems/      # Filtration, economy, events, progression, staff, story
├── rendering/    # Canvas renderer, sprites, tilemap, zones, particles
├── ui/           # HUD, panels, shop, tooltips, input handling
├── assets/       # Sprite definitions, portraits, palette, sounds
└── data/         # Game config, NPC dialogue, story data, tech tree
```

## Documentation

- [Game Design Document](docs/GAME_DESIGN_DOCUMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [UI Spec](docs/UI_SPEC.md)

## License

MIT
