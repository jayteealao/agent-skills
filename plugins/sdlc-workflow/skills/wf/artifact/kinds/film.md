# Film

A film shows a change, a sequence or a cause that a still page cannot. Say one thing in it. 15 to 40 seconds is enough. Its picture depends only on the time, so it plays, seeks and exports the same each time.

## Before the markup

Write the scenes as a list first: for each one the sentence that the viewer must keep, the seconds, and what moves. Cut each scene that has no sentence. One idea stands on the screen at a time, and what moves is the thing that the sentence is about.

```html
<title>From 41 minutes to 4</title>
<main data-film="1920x1080" data-fps="30" data-poster="now@2">
 <section data-scene="ask" data-title="The question" data-dur="5" data-say="Why is the build so slow?">
  <h1 data-in="rise@-.3/.8" data-split="word" data-stagger=".08" data-out="fade@end-.4/.4">Why is it slow?</h1>
  <p data-in="fade@1/.6">One step reads each file twice.</p>
 </section>
 <section data-scene="now" data-title="The answer" data-dur="4" data-enter="wipe/.7">
  <b data-count="41@.2/1.4">4</b><p data-in="fade@.8/.5">minutes, since the cache</p>
 </section>
</main>
```

## Scenes

- `data-dur` is in seconds. `data-title` names the scene on the line of the player.
- With no layout of your own, a scene has a margin of 7%, and its parts stand under each other, centred in height, on the left. A bare `<b>` is a very large number. A `svg` or `canvas` directly in the scene fills the frame; put a small one in a `<figure>`.
- The stage is 1920x1080 px: write an svg in those units. For a phone film use `1080x1920`. Text under 32 px cannot be read on a phone.
- `data-enter`: `fade`, `push`, `wipe`, `iris`, with `/seconds`. Use one kind through the film, and a second one only at the turn of the story.

## Cues

`move@start/seconds`, in the time of the scene. `end-.4` counts from the end. A start below 0 is already under way when the scene begins: use it for the first thing of a scene, so that no scene opens empty.

- `data-in`, `data-out`: `fade rise fall left right pop blur wipe grow draw`. `data-split="word"` or `line`, with `data-stagger`.
- `data-count="41@.2/1.4"` counts from 41 to the text of the element. `data-draw=".4/2"` draws a path. `data-follow="#path"` moves along it.
- `data-sfx="whoosh@0 chime@1.6"`: `tick pop whoosh thud chime riser`. `data-music="pad"` or `pulse` on `<main>`. Sound only where something happens, and never more than one on a cue.
- `data-say` is the text of the captions: what a viewer without sound must know. `| @2.5/2 …` starts a second line.

For a drawing of your own: `film.at('ask', (t, { p, el }) => { … })` draws the scene at the second `t`. Read nothing but `t`: no timer, no `requestAnimationFrame`, no random number, no video.

## What the person can change

`<script type="application/json" data-knobs>[{"id":"glow","label":"Glow","type":"range","min":0,"max":1,"step":0.1,"value":0.5}]</script>` gives a control in the player. Types: `range`, `switch`, `choice`, `colour`. Use it as `var(--knob-glow)`. One to three, each for a choice that a person really has.

`<script type="application/json" data-cuts>[{"id":"short","title":"Short","scenes":["ask/3","now"]}]</script>` gives a shorter film from the same scenes.

## Rhythm

- Hold each sentence for at least one second plus a third of a second for each word, after it is complete.
- Something moves in each scene, and then it rests. `data-hold` on a scene says that it stands still on purpose.
- Let the last picture stand for two seconds. It holds the answer, and it is the poster.

## Look at it

The check finds text that goes by too fast, overlaps, empty scenes, a jump, and flashes. It does not see a drawing over a label. Make the `sheet` and look at every picture of it before you give the link. A film that flashes is not exported.
