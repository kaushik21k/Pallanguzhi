# Public reference review: pallanguzhi.com

Review date: 2026-11-29

## Scope and confidence

This is a review of publicly available pages and browser-delivered assets. The homepage and its public guides were fetched successfully, and public JavaScript/CSS assets and the linked GitHub repository were discoverable. The in-app browser could not initialize, so I did not operate the live game, test its controls, inspect runtime network behavior, or measure it at mobile viewport sizes. Public page copy is observed; details not available in that copy are identified as unverified. This is not a copy of its source, artwork, or branding.

## Product and navigation observed

The homepage presents Pallanguzhi as a Tamil seed game with an Ammachi character, an interactive tutorial, and three advertised moods: Chellam, Konjam serious, and Ammachi mode. It offers Manjadi, Puli kottai (tamarind), and Sozhi (cowrie) seed choices. The navigation links Rules, How to play, Strategy, History, and a Tamil guide. Public page copy says multiplayer is “Coming soon”; a visible multiplayer panel nevertheless describes friend invites through WhatsApp, random matchmaking, and joining by code. I could not verify these multiplayer controls operate on the reference site.

The page names Sheila Ammachi as its AI opponent and describes three difficulty/mood levels. The strategy guide claims the first handful's landing location can be previewed by hovering. These are public descriptions, not independently tested behavior.

## Rules and cultural content

The English and Tamil guides describe a two-player, 14-pit board, with five seeds in each pit (70 total); anticlockwise sowing; relay sowing by picking up the next pit; capture from the pit beyond an empty pit; and pasu collection whenever a pit reaches four seeds, awarded immediately to that row's owner. The rules guide says the online version uses a single round, while its “common variations” section describes traditional multi-round refill and burnt pits. The guide's basic round scoring awards remaining seeds to their row owners and gives victory to a player with more than 35 seeds.

The history page describes household play, wooden/brass boards, and Manjadi, tamarind, and cowrie seeds. Its Tamil page is a translated rules and cultural introduction, rather than merely a language toggle on the game UI.

**Project rule decision:** the existing Pallanguzhi Online project explicitly selects multi-round refill, closed unfilled pits, alternate starters, and ends a match when a player cannot refill a pit. Keep that project-specific interpretation. The reference's single-round live-game rule is not a requirement to replace it.

## Visual, motion, audio, and responsive behavior

Public HTML reveals a board, score areas, Ammachi/player rows, tutorial controls, and seed/mood selection. Public JS/CSS assets are served under `/js/` and `/css/`; public filenames include `engine.js`, `art.js`, `paati.js`, `audio.js`, `net.js`, `game.js`, and `style.css`. This confirms the site delivers client-side game, art, audio, networking, and styling code. I did not inspect its implementation as a source of reusable material, and did not verify specific animation timings, sound behavior, character reactions, asset licensing, or responsive breakpoints.

## Multiplayer status

The public HTML describes invite sharing, random player matching, and joining a code, but the homepage also labels multiplayer “Coming soon.” No end-to-end multiplayer play was verified. Treat multiplayer as advertised UI only, not proven live functionality.

## Public source and attribution

The website links to a public GitHub repository at [limegreen-studio/pallanguzhi.com](https://github.com/limegreen-studio/pallanguzhi.com) (also reachable through the site's public GitHub link). This project uses its own existing implementation and original project assets; no reference source code or art was copied.

## Pages reviewed

- [Homepage](https://www.pallanguzhi.com/)
- [How to play](https://www.pallanguzhi.com/how-to-play-pallanguzhi)
- [Strategy](https://www.pallanguzhi.com/pallanguzhi-strategy)
- [History](https://www.pallanguzhi.com/pallanguzhi-history)
- [Tamil guide](https://www.pallanguzhi.com/ta/pallanguzhi)
- [Public GitHub repository](https://github.com/limegreen-studio/pallanguzhi.com)
