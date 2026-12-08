#!/bin/bash
# 用法：one.sh "id|種類(s/t/d/c)|說明"   c＝施工中版本（用完成版當參考）
W=/tmp/claude-0/-home-user-untag-survivors/91688212-c129-588d-a9ec-6e4e447687c2/scratchpad/lobby/city
CX=/tmp/claude-0/-home-user/91688212-c129-588d-a9ec-6e4e447687c2/scratchpad/codex/node_modules/.bin/codex
source <(sed -n '/^ST=/p;/^TX=/p' $W/gen.sh); source <(sed -n '/^DC=/p' $W/gen2.sh)
IFS='|' read -r id kind desc <<< "$1"
[ -s $W/$id.png ] && exit 0; cd $W
EX=""
case $kind in t) B="$TX";; d) B="$DC";; c) B="$ST"; base=${id#c_}; EX="-i $W/$base.png"; desc="UNDER-CONSTRUCTION version of the EXACT building in the LAST reference image (same footprint, same size, same camera angle and same style): it is HALF-BUILT — the lower part and frame are there, but the upper part is bare concrete/steel frame with SCAFFOLDING, green safety netting, a tarp, a small crane arm or ladder, stacks of materials, traffic cones and a yellow-black barrier with a sign showing a hard-hat pictogram. Looks like it will be finished soon. $desc";; *) B="$ST";; esac
printf '%s\n' "Use your image generation tool to create ONE image and save it as $id.png in the current directory. Do not write code to draw it; generate it with the image tool." "Object: $desc" "$B" "After saving, print the file path." > p_$id.txt
timeout 590 $CX exec --skip-git-repo-check --sandbox workspace-write -i $W/ref_chars.png -i $W/ref_props.jpg -i $W/ref_game.png $EX - < p_$id.txt > log_$id.txt 2>&1
[ -s $W/$id.png ] && echo "完成 $id" || echo "失敗 $id"
