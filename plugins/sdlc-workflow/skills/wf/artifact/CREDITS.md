# Credits

## Fonts

The faces in `fonts/` are the latin subsets that Google Fonts serves, byte for byte. Each family is under the SIL Open Font License 1.1, and its licence file stands beside it. Who copies a font file out of the plugin, or into an export, copies the licence with it.

| Family | Copyright | Licence |
|---|---|---|
| Libre Franklin | Copyright 2020 The Libre Franklin Project Authors (https://github.com/googlefonts/Libre-Franklin) | [libre-franklin.OFL.txt](fonts/libre-franklin.OFL.txt) |
| Literata | Copyright 2017 The Literata Project Authors (https://github.com/googlefonts/literata) | [literata.OFL.txt](fonts/literata.OFL.txt) |
| Schibsted Grotesk | Copyright 2023 The Schibsted-Grotesk Project Authors (https://github.com/schibsted/schibsted-grotesk) | [schibsted-grotesk.OFL.txt](fonts/schibsted-grotesk.OFL.txt) |
| Newsreader | Copyright 2020 The Newsreader Project Authors (http://github.com/productiontype/Newsreader) | [newsreader.OFL.txt](fonts/newsreader.OFL.txt) |
| Aleo | Copyright 2018 The Aleo Project Authors (https://github.com/AlessioLaiso/aleo) | [aleo.OFL.txt](fonts/aleo.OFL.txt) |
| Public Sans | Copyright 2015 The Public Sans Project Authors (https://github.com/uswds/public-sans) | [public-sans.OFL.txt](fonts/public-sans.OFL.txt) |
| Overpass | Copyright 2021 The Overpass Project Authors (https://github.com/RedHatOfficial/Overpass) | [overpass.OFL.txt](fonts/overpass.OFL.txt) |
| B612 | Copyright 2012 The B612 Project Authors (https://github.com/polarsys/b612) | [b612.OFL.txt](fonts/b612.OFL.txt) |
| Alegreya Sans | Copyright 2013 The Alegreya Sans Project Authors (https://github.com/huertatipografica/Alegreya-Sans) | [alegreya-sans.OFL.txt](fonts/alegreya-sans.OFL.txt) |
| Roboto Serif | Copyright 2020 The Roboto Serif Project Authors (https://github.com/googlefonts/RobotoSerif) | [roboto-serif.OFL.txt](fonts/roboto-serif.OFL.txt) |
| Big Shoulders Display | Copyright 2019 The Big Shoulders Project Authors (https://github.com/xotypeco/big_shoulders) | [big-shoulders-display.OFL.txt](fonts/big-shoulders-display.OFL.txt) |
| Archivo | Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo) | [archivo.OFL.txt](fonts/archivo.OFL.txt) |
| Red Hat Display | Copyright 2024 The Red Hat Project Authors (https://github.com/RedHatOfficial/RedHatFont) | [red-hat-display.OFL.txt](fonts/red-hat-display.OFL.txt) |
| Red Hat Text | Copyright 2024 The Red Hat Project Authors (https://github.com/RedHatOfficial/RedHatFont) | [red-hat-text.OFL.txt](fonts/red-hat-text.OFL.txt) |
| EB Garamond | Copyright 2017 The EB Garamond Project Authors (https://github.com/octaviopardo/EBGaramond12) | [eb-garamond.OFL.txt](fonts/eb-garamond.OFL.txt) |
| Hanken Grotesk | Copyright 2021 The Hanken Grotesk Project Authors (https://github.com/marcologous/hanken-grotesk) | [hanken-grotesk.OFL.txt](fonts/hanken-grotesk.OFL.txt) |
| Shantell Sans | Copyright 2022 The Shantell Sans Project Authors (https://github.com/arrowtype/shantell-sans) | [shantell-sans.OFL.txt](fonts/shantell-sans.OFL.txt) |
| Familjen Grotesk | Copyright 2021 The Familjen Grotesk Project Authors (https://github.com/Familjen-Sthlm/Familjen-Grotesk) | [familjen-grotesk.OFL.txt](fonts/familjen-grotesk.OFL.txt) |
| Fredoka | Copyright 2016 The Fredoka Project Authors (https://github.com/hafontia/Fredoka-One) | [fredoka.OFL.txt](fonts/fredoka.OFL.txt) |
| Nunito Sans | Copyright 2016 The Nunito Sans Project Authors (https://github.com/Fonthausen/NunitoSans) | [nunito-sans.OFL.txt](fonts/nunito-sans.OFL.txt) |

No family here has a Reserved Font Name. Check that, in the licence and inside the file, before you add one.

## Colour

The colour-blind view in `lib/artifact-styles/colour.mjs` uses the matrices of Machado, Oliveira and Fernandes, "A Physiologically-based Model for Simulation of Color Vision Deficiency" (2009). The OKLab conversion is that of Björn Ottosson.

## Charts and diagrams

The code of `lib/charts/` was written for this plugin and holds no code of another project. The checks in `lib/charts/colour.mjs` use the same published matrices (Machado, Oliveira and Fernandes, 2009) and the same OKLab conversion (Björn Ottosson). The order of the nodes in a layer follows the barycentre method of Sugiyama, Tagawa and Toda (1981).

## Films

The code of `lib/film/` was written for this plugin. These parts follow the design of two open projects, both under the Apache License 2.0; no file of them is copied.

- HyperFrames (https://github.com/heygen-com/hyperframes): random numbers that start again on each seek, animations that are paused and then set to a time, and the limits for reading time, still stretches and text size.
- Open Artifacts (https://github.com/openartifactsai/open-artifacts): scenes with their own length, the four transitions, the window sum of the flash check, and one palette for a whole GIF.

The flash check follows WCAG 2.2, success criterion 2.3.1. The random numbers are mulberry32 (Tommy Ettinger, public domain).
