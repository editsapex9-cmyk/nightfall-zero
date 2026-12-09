[./assets/readme-banner.svg]

# NIGHTFALL // ZERO

**Tactical Bodycam First-Person Shooter** built with Three.js — featuring AXON-TAC4 bodycam optics, stealth detection AI, a live 3D Armory buy menu, 2-Player Online Co-op over WebRTC, and automatic hardware scaling.

> **▶ [PLAY LIVE IN BROWSER](https://editsapex9-cmyk.github.io/nightfall-zero/)**  
> No installation required — runs directly in desktop browsers (Chrome, Edge, Safari, Firefox) via WebGL.

## Operation Briefing // Story

**DATE:** 02:14 LOCAL // **SECTOR:** BLACKSITE-09 CONTAINMENT FACILITY  
**UNIT:** AXON-TAC4 RECON ELEMENT

Following an unscheduled blackout at **Blacksite-09**, an underground research complex, all automated containment locks failed and rogue PMC units seized the perimeter. Your bodycam feed (`CAM-04`) is the only live telemetry link back to command. Infiltrate three hostile sectors—solo or with a Co-op partner—neutralize hostiles before they radio reinforcements, manage your budget in the 3D Armory, and survive extraction.

## Key Features

- **Tactical Bodycam Optics**: Fisheye lens warp, dynamic sensor grain, flashlight & realistic recoil/ADS physics.
- **Stealth & Detection AI**: Gradual awareness meters, investigation states, corpse discovery, and a `0.85s` radio callout interrupt window.
- **Live 3D Armory (`[B]`)**: Inspect real 3D weapon models, compare ballistics, and spend kill bounties (`$150/kill`, `$1,500` starting cash) on weapons, armor plates, ammo, and grenades.
- **2-Player Online Co-op**: Peer-to-peer WebRTC co-op using a 6-digit room code.
- **Auto-Tuner & Quality Presets**: Switch between `LOW`, `MEDIUM`, and `HIGH` presets for smooth FPS on any system.

## Sectors

| Sector | Environment | Tactical Profile |
| :--- | :--- | :--- |
| **SUB-LEVEL 09 // STEALTH** | Tight underground corridors | Close-quarters clearing, suppressed infiltration |
| **OUTER YARD // BLACKOUT** | Nighttime facility exterior | Mid-range flanking, cover-to-cover movement |
| **OUTER YARD // DAWN** | Early morning compound | High-visibility long-range engagements |

## Arsenal

| Weapon | Caliber | Damage (HS) | Fire Rate | Magazine | Reload |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **GLOCK 17 GEN5** | `9x19mm Parabellum` | `44` (`2.8x`) | `480 RPM` | `17` | `1.75s` |
| **MK18 MOD-1 SUPPRESSED** | `5.56x45mm Sub-Sonic` | `42` (`3.0x`) | `750 RPM` | `30` | `2.15s` |
| **AKM 7.62 TACTICAL** | `7.62x39mm M43` | `58` (`2.6x`) | `620 RPM` | `30` | `2.30s` |

## Controls

- `W A S D`: Move | `Shift`: Sprint | `C` / `Ctrl`: Crouch | `Space`: Jump
- `Left Click`: Fire | `Right Click`: ADS | `R`: Reload | `1 / 2 / 3`: Switch Weapons
- `F`: Flashlight | `L`: Tactical Laser | `N`: Night Vision | `G`: Flashbang | `X`: Smoke | `B`: 3D Armory | `Esc`: Pause

## How to Play

### 1. Play Online
1. Open **https://editsapex9-cmyk.github.io/nightfall-zero/**
2. Select a **Sector** and **Quality Preset** (`LOW`, `MEDIUM`, or `HIGH`).
3. Click **DEPLOY** to start, and press **`B`** anytime to open the **3D Armory**.

### 2. Play 2-Player Online Co-op
1. Open the **CO-OP LOBBY** on the main menu.
2. **Host**: Click **CREATE ROOM** to get a 6-digit code and share it.
3. **Teammate**: Enter the 6-digit code and click **JOIN ROOM**, then **DEPLOY**.

### 3. Run Locally
Serve the root folder over HTTP (do not open `index.html` via `file://`):

    git clone https://github.com/editsapex9-cmyk/nightfall-zero.git
    cd nightfall-zero
    python3 -m http.server 8090

Then open `http://localhost:8090` in your browser.
