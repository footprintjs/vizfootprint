# Line-end caption browser checks

Run the gallery test in this folder with Vitest. Its fixture mounts two stock line layers and captures the selection each layer receives. The tests compare clicks and drags at identical coordinates with captions on and off, then check the full names and physical bounds in both writing directions.

The tight mixed-direction names exercise both orders of a letter and an emoji. The test switches an ancestor’s direction and reads the caption in the same browser task, then mounts fresh to compare the actual ink and accessible description.
