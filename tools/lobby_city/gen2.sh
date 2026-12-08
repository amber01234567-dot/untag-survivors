#!/bin/bash
W=/tmp/claude-0/-home-user-untag-survivors/91688212-c129-588d-a9ec-6e4e447687c2/scratchpad/lobby/city
CX=/tmp/claude-0/-home-user/91688212-c129-588d-a9ec-6e4e447687c2/scratchpad/codex/node_modules/.bin/codex
source <(sed -n '/^ST=/p;/^TX=/p' $W/gen.sh)
DC="A FLAT GROUND DECAL for the same game, seen straight from above (lying flat on the ground, no height, no shadow), same flat muted cel-shaded look as reference 2, fully TRANSPARENT background around it, centered. PNG 1024x1024 with alpha."
go() { id=$1; kind=$2; shift 2; [ -s $W/$id.png ] && return; cd $W; case $kind in t) B="$TX";; d) B="$DC";; *) B="$ST";; esac
 printf '%s\n' "Use your image generation tool to create ONE image and save it as $id.png in the current directory. Do not write code to draw it; generate it with the image tool." "Object: $*" "$B" "After saving, print the file path." > p_$id.txt
 timeout 590 $CX exec --skip-git-repo-check --sandbox workspace-write -i $W/ref_chars.png -i $W/ref_props.jpg -i $W/ref_game.png - < p_$id.txt > log_$id.txt 2>&1 & }
case $1 in
1) go pave2 t "a pedestrian plaza of rectangular CONCRETE PAVERS in mixed warm tones (light warm grey, beige, a few slightly darker and pinkish pavers randomly mixed), running-bond pattern, each paver about 1/14 of the texture width, worn edges, faint stains, a few tiny weeds in joints. Lively but calm, not a uniform grid."
   go sidewalk t "a city SIDEWALK of large square light-grey concrete slabs, each slab 1/6 of the texture width, slightly worn, subtle cracks and stains."
   go manhole d "a round cast-iron MANHOLE COVER about 0.8 m wide with a grid pattern and a small UNTAG logo."
   go chalk d "colourful CHILDREN'S CHALK DRAWINGS on pavement: a hopscotch grid, a smiling sun, a cat doodle and stars, about 3 m across, faded pastel chalk."
   go leaves d "a small scattered cluster of fallen green and yellow LEAVES and a few petals, about 1.5 m across."
   go crack d "a pavement CRACK with small weeds and a tiny flower growing out of it, about 1.5 m long." ;;
2) go puddle d "a small irregular shallow rain PUDDLE about 1.5 m wide reflecting blue sky, with a light highlight."
   go tagdecal d "a TORN white paper BARCODE TAG lying crumpled on the ground with a footprint on it, about 30 cm long (small)."
   go cafe s "an OUTDOOR CAFE SEATING set: one small round metal table with a big pink-and-white striped parasol, two chairs, a coffee cup and a small plant on the table."
   go bikes s "a black metal BIKE RACK with two parked city bicycles (one teal, one white) and a small sticker-covered helmet hanging on a handlebar."
   go crates s "a cosy cluster of PLANTER POTS and stacked wooden CRATES with green plants, a watering can and a hand-painted sign with a heart pictogram."
   go grate d "a rectangular steel STORM DRAIN GRATE about 1 m long set in a concrete curb edge." ;;
esac
wait
