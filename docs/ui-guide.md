# Pallanguzhi UI and Content Guide

## Art direction
- Warm Tamil village veranda: comic characters around a rich, realistic wooden board.
- All art must be original or licensed for use.
- **Colours**:
  - Dark wood, outlines: `#3B2216`
  - Board wood: `#8A5230`
  - Brass, highlights: `#D9A441`
  - Terracotta, main buttons (cream text): `#9C3D24`
  - Cream panels, light text: `#FFF3DC`
  - Banana leaf green: `#2F6B3A`
  - Evening sky: `#1E2A4A`
- **Fonts**: Baloo Thambi 2 (headings), Noto Sans Tamil (body). Text >= 16px; turn banner 24px.
- **Light**: Top-left directional light; evening lamps add warm glow.
- **Panels**: Cream `#FFF3DC`, 12px corners, thin brass border.

## Build order
1. Board, seeds, hand and one full turn with sound.
2. Match screen layout and all pit states.
3. Home and other screens.
4. Veranda scene and characters.
5. Story, tutorial improvements and extras.

## Step 1 Timings (Normal speed; Fast ~half; Skip instant)
- Hover: 150 ms (soft tick)
- Pickup: 450 ms (seeds rustling)
- Each drop: 280 ms (arc, small bounce, settle; wooden click varied)
- Relay: 350 ms (rustle)
- Pasu: 700 ms (golden kolam ring, small bell)
- Capture: 900 ms (both pits glow, rising chime)
- Turn change: 300 ms (soft tap)
